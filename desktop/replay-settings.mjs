import { execFile } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import {
  lstat,
  open,
  readFile,
  realpath,
  rename,
  unlink,
} from "node:fs/promises";
import { join, parse, relative, resolve } from "node:path";
import { promisify } from "node:util";

const hash = (value) => createHash("sha256").update(value).digest("hex");
const maximum = 1024 * 1024;
function requireSafe(condition) {
  if (!condition) throw new Error("unsafe");
}

// Work with a byte-preserving representation. Only insert ASCII, never
// transcode comments, BOM, line endings or settings outside General.
export function replaySetting(bytes) {
  requireSafe(
    bytes.length > 0 && bytes.length <= maximum && !bytes.includes(0),
  );
  const raw = bytes.toString("latin1");
  const prefix = raw.startsWith("\xef\xbb\xbf") ? raw.slice(0, 3) : "";
  const lines = raw.slice(prefix.length).split(/(?<=\n)/);
  let general = -1;
  let index = -1;
  let inside = false;
  let match;
  for (const [i, line] of lines.entries()) {
    const text = line.replace(/\r?\n$/, "");
    requireSafe(!text.includes("\r"));
    if (/^\s*\[/.test(text)) {
      requireSafe(/^\s*\[[^\]]+\]\s*$/.test(text));
      inside = /^\s*\[General\]\s*$/i.test(text);
      if (inside) {
        requireSafe(general < 0);
        general = i;
      }
    } else if (inside && /^\s*EnableReplayApi\b/i.test(text)) {
      match = /^(\s*EnableReplayApi\s*=\s*)([01])(\s*(?:[;#].*)?)$/i.exec(text);
      requireSafe(match && index < 0);
      index = i;
    }
  }
  requireSafe(general >= 0);
  const state = index < 0 ? "missing" : match[2] === "1" ? "on" : "off";
  function change(target) {
    const edited = lines.slice();
    if (index >= 0 && target === "missing") edited.splice(index, 1);
    else if (index >= 0) {
      const offset = match[1].length;
      edited[index] =
        lines[index].slice(0, offset) +
        (target === "on" ? "1" : "0") +
        lines[index].slice(offset + 1);
    } else {
      requireSafe(target === "on" && lines[general].endsWith("\n"));
      const newline = lines[general].endsWith("\r\n") ? "\r\n" : "\n";
      edited.splice(general + 1, 0, "EnableReplayApi=1" + newline);
    }
    const result = Buffer.from(prefix + edited.join(""), "latin1");
    requireSafe(result.length <= maximum);
    return result;
  }
  return {
    state,
    change,
    key: index < 0 ? null : hash(lines[index].trimEnd()),
  };
}

async function safeFile(file) {
  const root = parse(file).root;
  let path = root;
  for (const part of relative(root, file).split(
    process.platform === "win32" ? "\\" : "/",
  )) {
    path = join(path, part);
    const stat = await lstat(path);
    requireSafe(
      !stat.isSymbolicLink() &&
        (path === file
          ? stat.isFile() && stat.nlink === 1
          : stat.isDirectory()),
    );
  }
  requireSafe((await realpath(file)).toLowerCase() === file.toLowerCase());
}

export async function readLocalFile(path) {
  await safeFile(path);
  const file = await open(path, "r");
  try {
    const stat = await file.stat();
    requireSafe(stat.isFile() && stat.nlink === 1 && stat.size <= maximum);
    const bytes = await file.readFile();
    requireSafe(bytes.length === stat.size);
    return bytes;
  } finally {
    await file.close();
  }
}

async function writeNew(path, bytes) {
  const file = await open(path, "wx", 0o600);
  try {
    try {
      await file.writeFile(bytes);
      await file.sync();
    } finally {
      await file.close();
    }
  } catch (error) {
    await unlink(path).catch(() => {});
    throw error;
  }
}

async function identity(path) {
  const { dev, ino } = await lstat(path, { bigint: true });
  requireSafe(ino > 0n);
  return hash(dev + "-" + ino);
}

// File.Replace preserves the Windows ACL. Deny concurrent writers while
// checking the current bytes and replacing the file in the same directory.
async function commitWindows(path, temp, before, after) {
  const command = `
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.IO;
using System.Security.Cryptography;
public static class SoloQOption {
  static string Digest(Stream stream) {
    using(var sha = SHA256.Create()) return BitConverter.ToString(sha.ComputeHash(stream)).Replace("-", "");
  }
  public static void Commit(string path, string temp, string original, string replacement) {
    for (var dir = Directory.GetParent(path); dir != null; dir = dir.Parent)
      if ((dir.Attributes & FileAttributes.ReparsePoint) != 0) throw new IOException();
    if (((File.GetAttributes(path) | File.GetAttributes(temp)) & FileAttributes.ReparsePoint) != 0)
      throw new IOException();
    using(var current = File.Open(path, FileMode.Open, FileAccess.Read, FileShare.Read | FileShare.Delete)) {
      if (current.Length > 1048576 || Digest(current) != original) throw new IOException();
      using(var staged = File.OpenRead(temp))
        if (staged.Length > 1048576 || Digest(staged) != replacement) throw new IOException();
      if (System.Diagnostics.Process.GetProcessesByName("League of Legends").Length != 0) throw new IOException();
      // An editor may have renamed a different file over the open handle.
      using(var latest = File.Open(path, FileMode.Open, FileAccess.Read, FileShare.Read | FileShare.Delete)) {
        if (latest.Length > 1048576 || Digest(latest) != original) throw new IOException();
        File.Replace(temp, path, null);
      }
    }
  }
}
'@
[SoloQOption]::Commit($env:SOLOQ_CFG,$env:SOLOQ_STAGE,$env:SOLOQ_BEFORE,$env:SOLOQ_AFTER)
`;
  await promisify(execFile)(
    join(
      process.env.SystemRoot,
      "System32",
      "WindowsPowerShell",
      "v1.0",
      "powershell.exe",
    ),
    [
      "-NoProfile",
      "-NonInteractive",
      "-EncodedCommand",
      Buffer.from(command, "utf16le").toString("base64"),
    ],
    {
      env: {
        ...process.env,
        SOLOQ_CFG: path,
        SOLOQ_STAGE: temp,
        SOLOQ_BEFORE: hash(before).toUpperCase(),
        SOLOQ_AFTER: hash(after).toUpperCase(),
      },
      windowsHide: true,
      timeout: 6000,
      maxBuffer: 4096,
    },
  );
}

async function replace(path, before, after, prepare) {
  const temp = path + "." + randomUUID() + ".tmp";
  await writeNew(temp, after);
  try {
    if (prepare) await prepare(await identity(temp));
    requireSafe((await readLocalFile(path)).equals(before));
    if (process.platform === "win32")
      await commitWindows(path, temp, before, after);
    else await rename(temp, path); // Synthetic fixtures only. installation() requires Windows.
  } finally {
    await unlink(temp).catch(() => {});
  }
}

async function saveRecord(path, record) {
  const temp = path + "." + randomUUID() + ".tmp";
  await writeNew(temp, JSON.stringify(record));
  try {
    await rename(temp, path);
  } finally {
    await unlink(temp).catch(() => {});
  }
}

export async function installation() {
  const hint = new URL("../.tools/league-install.txt", import.meta.url);
  const path = await readFile(hint, "utf8").catch((error) => {
    if (error.code !== "ENOENT") throw error;
    return "C:\\Riot Games\\League of Legends";
  });
  const dir = path.trim();
  requireSafe(
    process.platform === "win32" &&
      /^[A-Za-z]:\\[^:\r\n]+$/.test(dir) &&
      resolve(dir) === dir,
  );
  return dir;
}

export async function checkWindows(root) {
  const shell = join(
    process.env.SystemRoot,
    "System32",
    "WindowsPowerShell",
    "v1.0",
    "powershell.exe",
  );
  const { stdout } = await promisify(execFile)(
    shell,
    [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      `
$ErrorActionPreference = 'Stop'
$user = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
if ($user.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { exit 1 }
if ([IO.DriveInfo]::new($env:SOLOQ_GAME_DRIVE).DriveType -ne 'Fixed') { exit 1 }
$game = @(Get-Process | Where-Object { $_.ProcessName -eq 'League of Legends' })
if ($game.Count) { [Console]::Write('running') } else { [Console]::Write('closed') }
`,
    ],
    {
      env: { ...process.env, SOLOQ_GAME_DRIVE: parse(root).root },
      windowsHide: true,
      timeout: 6000,
      maxBuffer: 4096,
    },
  );
  requireSafe(stdout === "running" || stdout === "closed");
  return stdout;
}

// Only the host chooses the installation and the recovery directory.
export function replaySettings(
  directory,
  locate = installation,
  game = checkWindows,
) {
  const journal = join(directory, "replay-option.json");
  let active;
  let timer;
  let closing = false;
  let queue = Promise.resolve();
  let generation = 0;
  const finished = new Set();
  function exclusive(work) {
    const result = queue.then(work).catch(() => "unavailable");
    queue = result.then(() => {});
    return result;
  }
  async function pending() {
    try {
      await safeFile(journal);
      const data = JSON.parse(await readFile(journal, "utf8"));
      requireSafe(
        ["missing", "off"].includes(data.original) &&
          /^[a-f0-9]{64}$/.test(data.key),
      );
      return data;
    } catch (error) {
      if (error.code === "ENOENT") return null;
      throw error;
    }
  }
  async function inspect() {
    const root = await locate();
    const status = await game(root);
    await safeFile(join(root, "Game", "League of Legends.exe"));
    const path = join(root, "Config", "game.cfg");
    const bytes = await readLocalFile(path);
    return { path, bytes, status, setting: replaySetting(bytes) };
  }
  async function restore() {
    clearTimeout(timer);
    try {
      const record = await pending();
      if (!record) return "unchanged";
      const { path, bytes, status, setting } = await inspect();
      if (record.install !== hash(path)) return "conflict";
      if (status === "running") throw new Error();
      if (setting.state === "on") {
        if (
          setting.key !== record.key ||
          (record.staging && record.staging !== (await identity(path)))
        )
          return "conflict";
        await replace(path, bytes, setting.change(record.original));
      } else if (setting.state !== record.original) return "conflict";
      await unlink(journal);
      return "restored";
    } catch {
      if (!closing) {
        timer = setTimeout(
          () => exclusive(() => (active ? "busy" : restore())),
          15000,
        );
        timer.unref();
      }
      return "pending";
    }
  }
  return {
    get prepared() {
      return Boolean(active);
    },
    get generation() {
      return generation;
    },
    execute({ profile, match }, { action, token }, signal, expected) {
      return exclusive(async () => {
        if (
          closing ||
          (action === "start" && signal.aborted) ||
          generation !== expected
        )
          return "unavailable";
        if (action === "finish") {
          // A finish can overtake a start that is still checking the match.
          finished.add(token);
          if (finished.size > 256)
            finished.delete(finished.values().next().value);
          if (
            !active ||
            active.token !== token ||
            active.profile !== profile ||
            active.match !== match
          )
            return "unavailable";
          active = undefined;
          return restore();
        }
        if (finished.has(token)) return "unavailable";
        if (action !== "start" || active) return "busy";
        const recovery = await restore();
        if (["pending", "conflict"].includes(recovery)) return recovery;
        const { path, bytes, status, setting } = await inspect();
        if (signal.aborted || generation !== expected || closing)
          return "unavailable";
        if (status === "running") return "running";
        if (setting.state !== "on") {
          const after = setting.change("on");
          const record = {
            install: hash(path),
            original: setting.state,
            key: replaySetting(after).key,
          };
          try {
            await replace(path, bytes, after, (staging) =>
              saveRecord(journal, { ...record, staging }),
            );
            await saveRecord(journal, record);
          } catch {
            // A failed guard must never undo a different writer's activation.
            const saved = await pending();
            if (saved?.staging && saved.staging !== (await identity(path)))
              await unlink(journal);
            else await restore();
            return "unavailable";
          }
        }
        if (signal.aborted || generation !== expected || closing) {
          await restore();
          return "unavailable";
        }
        active = { profile, match, token };
        return setting.state === "on" ? "already" : "enabled";
      });
    },
    reset() {
      generation++;
      return exclusive(async () => {
        active = undefined;
        return restore();
      });
    },
    close() {
      closing = true;
      return this.reset();
    },
  };
}
