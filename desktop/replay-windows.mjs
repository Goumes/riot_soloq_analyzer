import { execFile } from "node:child_process";
import { X509Certificate } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { ReplayError } from "./replay.mjs";

const inspect = String.raw`
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$user = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
if ($user.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { exit 1 }
$games = @(Get-Process -Name 'League of Legends')
if ($games.Count -ne 1) { exit 1 }
$game = $games[0]
$started = $game.StartTime
if ($started -isnot [datetime]) { exit 1 }
$port = [int]$env:SOLOQ_DIAGNOSTIC_PORT
if ($port) {
    $peers = @(Get-NetTCPConnection -LocalAddress '127.0.0.1' -LocalPort 2999 -RemoteAddress '127.0.0.1' -RemotePort $port -State Established)
} else {
    $peers = @(Get-NetTCPConnection -LocalAddress '127.0.0.1' -LocalPort 2999 -State Listen)
}
$game.Refresh()
if ($peers.Count -ne 1 -or $game.HasExited -ne $false -or $game.StartTime -ne $started) { exit 1 }
if ($peers[0].OwningProcess -ne $game.Id) {
    if (!$port -and $peers[0].OwningProcess -gt 0) { [Console]::Write('!other') }
    return
}
[Console]::Write(('{0}-{1}' -f $game.Id,$started.ToFileTimeUtc()))
`;

export async function inspectWindow(instance, signal, preview = false) {
  if (process.platform !== "win32" || process.arch !== "x64") return "unknown";
  const script = fileURLToPath(new URL("./replay-window.ps1", import.meta.url));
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
      "-File",
      script,
      ...(preview ? ["-Preview"] : []),
    ],
    {
      signal,
      timeout: preview ? 11000 : 6000,
      maxBuffer: preview ? 4 + 1920 * 1080 * 4 : 1024,
      encoding: preview ? "buffer" : "utf8",
      windowsHide: true,
      env: { ...process.env, SOLOQ_WINDOW_INSTANCE: instance },
    },
  );
  return stdout;
}

export async function owner(port, signal) {
  if (
    process.platform !== "win32" ||
    process.arch !== "x64" ||
    !Number.isInteger(port) ||
    port < 0 ||
    port > 65535
  )
    throw new Error();
  signal.throwIfAborted();
  const shell = join(
    process.env.SystemRoot,
    "System32",
    "WindowsPowerShell",
    "v1.0",
    "powershell.exe",
  );
  const { stdout } = await promisify(execFile)(
    shell,
    ["-NoProfile", "-NonInteractive", "-Command", inspect],
    {
      signal,
      timeout: 8000,
      maxBuffer: 4096,
      windowsHide: true,
      env: { ...process.env, SOLOQ_DIAGNOSTIC_PORT: String(port) },
    },
  );
  signal.throwIfAborted();
  return parseOwner(stdout, port);
}

export function parseOwner(stdout, port) {
  if (port === 0 && stdout === "!other") throw new ReplayError("otherListener");
  if (!/^[1-9]\d{0,9}-[1-9]\d{0,18}$/.test(stdout)) throw new Error();
  return stdout;
}

export async function riotRoot() {
  // Reuse the public DER bundled with the local candidate. Never execute its source.
  const source = await readFile(
    new URL("./check-replay-connection.ps1", import.meta.url),
    "utf8",
  );
  const der = source.match(/FromBase64String\('([A-Za-z0-9+/=]+)'\)/)?.[1];
  const root = new X509Certificate(Buffer.from(der, "base64"));
  if (
    root.fingerprint256.replaceAll(":", "") !==
    "CA8C9D325B4CDC464C6C94A585C85E91EC23D40BA5BF3AE2822B951A4A504EA3"
  )
    throw new Error();
  return root.toString();
}

// A PID plus process creation time binds an independent mode inspection to
// this TCP connection. Ownership alone must never serve as a mode check.
export async function sameOwner(instance, socket, signal, check = owner) {
  const port = socket.localPort;
  if (
    !socket.authorized ||
    socket.destroyed ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    socket.localAddress !== "127.0.0.1" ||
    socket.remoteAddress !== "127.0.0.1" ||
    socket.remotePort !== 2999
  )
    return false;
  const observed = await check(port, signal);
  return !signal.aborted && !socket.destroyed && observed === instance;
}
