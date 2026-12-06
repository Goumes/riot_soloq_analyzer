import assert from "node:assert/strict";
import { once } from "node:events";
import { createConnection } from "node:net";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { setTimeout as delay } from "node:timers/promises";
import { childProcess, terminate, waitForExit } from "../../scripts/processes.mjs";
import { syntheticDocument } from "../desktop-dashboard/worker.mjs";

const windows = process.platform === "win32";
const directory = await mkdtemp(join(tmpdir(), "soloq-launchers-"));
const profile = join(directory, "local");
const temp = join(directory, "tmp");
const id = "EUW1_9000001";
const fixture = await syntheticDocument([id]);
const logs = [];

async function api(url, path, body) {
  const response = await fetch(new URL("api/" + path, url), {
    ...(body && {
      method: "POST",
      headers: { Origin: url.origin, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const result = await response.text();
  assert.equal(response.status, 200, result.slice(0, 1000));
  return JSON.parse(result);
}

async function startUrl(child, output, done) {
  const reader = createInterface({ input: output, terminal: false });
  try {
    const ready = (async () => {
      for await (const line of reader) {
        logs.push(line);
        const match = /^SoloQ Lab · (http:\/\/127\.0\.0\.1:[1-9]\d{0,4}\/) · PID \d+$/.exec(line);
        if (match) return new URL(match[1]);
      }
    })();
    const result = await Promise.race([
      ready,
      done.then(({ code, signal }) => {
        throw new Error(`El lanzador terminó antes de publicar su URL (${code ?? signal}).`);
      }),
      delay(windows ? 720_000 : 120_000, undefined, { ref: false }),
    ]);
    assert(result, `El lanzador ${child.pid} no publicó una URL.`);
    return result;
  } finally {
    reader.close();
    output.resume();
  }
}

function closeLauncher(child) {
  if (!windows) {
    assert(child.kill("SIGTERM"));
    return;
  }
  execFileSync("pwsh", ["-NoProfile", "-NonInteractive", "-Command", `
    $deadline = [DateTime]::UtcNow.AddSeconds(15)
    do {
      $row = Get-CimInstance Win32_Process -Filter "ParentProcessId=${child.pid} AND Name='soloq-lab-desktop.exe'"
      if ($row) {
        $app = Get-Process -Id $row.ProcessId -ErrorAction SilentlyContinue
        if ($app.MainWindowHandle -ne [IntPtr]::Zero -and $app.CloseMainWindow()) { exit 0 }
      }
      Start-Sleep -Milliseconds 200
    } while ([DateTime]::UtcNow -lt $deadline)
    exit 1
  `], { timeout: 22_000 });
}

async function withLauncher(mode, visit) {
  logs.length = 0;
  const env = Object.fromEntries(Object.entries(process.env)
    .filter(([name]) => !/^(?:RIOT_|OPENAI_|SOLOQ_|WEBVIEW2_)/i.test(name)));
  const child = childProcess(process.execPath, [
    "desktop/run.mjs", mode, ...(windows ? [] : ["--browser"]),
  ], {
    env: { ...env, LOCALAPPDATA: profile, XDG_DATA_HOME: profile, TMP: temp, TEMP: temp, TMPDIR: temp },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stderr.setEncoding("utf8").on("data", (chunk) => logs.push(chunk));
  const done = waitForExit(child);
  void done.catch(() => undefined);
  try {
    const url = await startUrl(child, child.stdout, done);
    assert.deepEqual(await api(url, "health"), { service: "soloq-lab", protocol: 1 });
    const data = await api(url, "bootstrap");
    assert.equal(data.settings.riot_key_configured, false);
    await visit(url, data.matches.map(({ match_id }) => match_id));
    closeLauncher(child);
    assert.deepEqual(await Promise.race([done, delay(20_000, undefined, { ref: false })]), {
      code: windows ? 0 : 143, signal: null,
    });
    const socket = createConnection({ host: "127.0.0.1", port: Number(url.port) });
    try {
      await assert.rejects(once(socket, "connect", { signal: AbortSignal.timeout(3000) }), {
        code: "ECONNREFUSED",
      });
    } finally {
      socket.destroy();
    }
    const temporaryProfiles = (await readdir(temp)).filter((name) => name.startsWith("soloq-desktop-"));
    assert.deepEqual(temporaryProfiles, []);
  } catch (error) {
    console.error(logs.join("\n").slice(-5000));
    throw error;
  } finally {
    await terminate(child);
  }
}

try {
  await mkdir(temp);
  await withLauncher("dev", async (url, ids) => {
    assert.deepEqual(ids, []);
    await api(url, "import", fixture);
    assert.deepEqual((await api(url, "bootstrap")).matches.map(({ match_id }) => match_id), [id]);
  });
  await withLauncher("preview", async (url, ids) => {
    assert.deepEqual(ids, []);
    await api(url, "import", fixture);
    assert.equal((await api(url, "export")).matches[0].match_id, id);
  });
  await withLauncher("preview", async (_url, ids) => assert.deepEqual(ids, []));
  await withLauncher("dev", async (_url, ids) => assert.deepEqual(ids, [id]));
  console.log(JSON.stringify({
    sha: process.env.GITHUB_SHA ?? execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
    platform: process.platform, arch: process.arch, node: process.version,
    dev: "persisted", preview: "isolated", shutdown: "port closed and temporary profile removed",
  }));
} finally {
  await rm(directory, { force: true, recursive: true, maxRetries: 10, retryDelay: 100 });
}
