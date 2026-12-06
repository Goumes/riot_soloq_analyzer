import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { cpus, release, tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { childProcess, terminate, waitForExit, waitForReady } from "../../scripts/processes.mjs";
import { measureWindowsIdle } from "../../web/scripts/windows-runtime-resources.mjs";
import { syntheticDocument } from "../desktop-dashboard/worker.mjs";
import { observeWriter } from "./write-observer.mjs";

const windows = process.platform === "win32";
const debuggerPort = Number(process.argv[2]);
assert(!windows || (process.arch === "x64" && debuggerPort > 0 && debuggerPort < 65536));
const debuggerUrl = `http://127.0.0.1:${debuggerPort}/`;
const executable = windows ? fileURLToPath(new URL(
  "../../desktop/target/x86_64-pc-windows-msvc/release/soloq-lab-desktop.exe",
  import.meta.url,
)) : undefined;
const session = fileURLToPath(new URL("./session.mjs", import.meta.url));
const require = createRequire(new URL("../../web/package.json", import.meta.url));
const { chromium, expect } = require("@playwright/test");
const ids = Array.from({ length: 32 }, (_, i) => `EUW1_${9000001 + i}`);
const fixture = await syntheticDocument(ids);
const fixtureBody = JSON.stringify(fixture);
const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const stableBackup = ({ generated_at, ...document }) => document;

async function request(connection, path, body) {
  const { entry, token } = connection;
  const url = new URL(path, entry);
  const response = await fetch(url, {
    headers: {
      "X-SoloQ-Desktop-Session": token,
      ...(body && { Origin: url.origin, "Content-Type": "application/json" }),
    },
    ...(body && { method: "POST", body }),
    redirect: "error",
    signal: AbortSignal.timeout(30_000),
  });
  const raw = await response.text();
  assert(response.ok, `${path}: ${response.status} ${raw.slice(0, 1000)}`);
  return JSON.parse(raw);
}

async function nativeReady(url, child) {
  if (!windows) return {};
  await waitForReady(new URL("json/version", debuggerUrl), { child });
  const browser = await chromium.connectOverCDP(debuggerUrl, { isLocal: true, timeout: 15_000 });
  const [context] = browser.contexts();
  const page = context.pages()[0] ?? await context.waitForEvent("page", { timeout: 15_000 });
  await page.waitForURL(url, { waitUntil: "domcontentloaded", timeout: 15_000 });
  await expect(page.getByRole("navigation").getByRole("button", {
    name: "Mis partidas", exact: true,
  })).toBeVisible({ timeout: 15_000 });
  await expect(page.locator("#main-content")).toHaveAttribute("aria-busy", "false", {
    timeout: 15_000,
  });
  assert.equal(await page.getByText("No pudimos cargar tus datos", { exact: true }).count(), 0);
  const result = { windowReadyMs: performance.now(), webview2: browser.version() };
  await browser.close();
  return result;
}

function readMessage(child, abort) {
  return once(child, "message", { signal: AbortSignal.any([abort, AbortSignal.timeout(45_000)]) })
    .then(([message]) => {
      if (message.error) throw new Error(message.error);
      return message;
    });
}

async function killTree(child, done) {
  if (windows) await terminate(child);
  else process.kill(-child.pid, "SIGKILL");
  await done;
}

async function withSession(runtime, directory, visit) {
  const token = randomBytes(32).toString("hex");
  const start = performance.now();
  const child = childProcess(process.execPath, ["--experimental-transform-types", session,
    runtime, directory, ...(executable ? [executable] : [])], {
    stdio: ["ignore", "inherit", "inherit", "ipc"],
    env: {
      ...Object.fromEntries(Object.entries(process.env).filter(([key]) =>
        !/^(?:WEBVIEW2_.*|NODE_OPTIONS|SOLOQ_.*|RIOT_.*|OPENAI_.*)$/i.test(key))),
      SOLOQ_DESKTOP_SESSION: token,
    },
  });
  const done = waitForExit(child);
  const controller = new AbortController();
  void done.then(() => controller.abort(new Error(`${runtime} terminó prematuramente`)),
    (error) => controller.abort(error));
  const command = (name) => {
    const message = readMessage(child, controller.signal);
    child.send(name);
    return message;
  };
  try {
    const { entry } = await readMessage(child, controller.signal);
    const serviceReadyMs = performance.now() - start;
    assert.equal(new URL(entry).hostname, "127.0.0.1");
    const connection = { entry, token };
    const [health, native] = await Promise.all([
      request(connection, "api/health"),
      nativeReady(entry, child),
    ]);
    assert.deepEqual(health, { service: "soloq-lab", protocol: 1 });
    const sample = {
      serviceReadyMs,
      ...(windows && { windowReadyMs: native.windowReadyMs - start, webview2: native.webview2 }),
    };
    return await visit({ connection, child, command, sample, interrupt: () => killTree(child, done) });
  } finally {
    try {
      if (child.connected) {
        child.disconnect();
        const result = await Promise.race([done, delay(15_000, undefined, { ref: false })]);
        assert.deepEqual(result, { code: 0, signal: null }, "Cierre normal del árbol");
      }
    } finally {
      await terminate(child);
    }
  }
}

async function exportBackup(connection) {
  const exported = await request(connection, "api/export");
  assert.equal(exported.schema_version, 3);
  assert.deepEqual(exported.matches.map(({ match_id }) => match_id).sort(), ids);
  return stableBackup(exported);
}

const root = await mkdtemp(join(tmpdir(), "soloq-runtimes-"));
const runtimes = ["d1", "sqlite"];
const measurements = Object.fromEntries(runtimes.map((runtime) => [runtime, { empty: [], hot: [], idle: [] }]));
const backups = {};
const restored = {};
try {
  // Alternate which runtime runs first to distribute warm OS file caches.
  for (let pair = 0; pair < (windows ? 3 : 1); pair++) {
    for (const runtime of pair % 2 ? [...runtimes].reverse() : runtimes) {
      const data = measurements[runtime];
      const directory = join(root, runtime + "-" + pair);
      await withSession(runtime, directory, async ({ connection, sample }) => {
        data.empty.push(sample);
        const unauthorized = await fetch(new URL("api/import", connection.entry), {
          method: "POST",
          headers: {
            Origin: new URL(connection.entry).origin,
            "Content-Type": "application/json",
            "X-SoloQ-Desktop-Session": "0".repeat(64),
          },
          body: fixtureBody,
          signal: AbortSignal.timeout(10_000),
        });
        assert.equal(unauthorized.status, 403);
        await unauthorized.body?.cancel();
        await request(connection, "api/import", fixtureBody);
        const backup = await exportBackup(connection);
        backups[runtime] ??= backup;
        assert.deepEqual(backup, backups[runtime]);
      });
      await withSession(runtime, directory, async ({ connection, child, command, sample }) => {
        data.hot.push(sample);
        assert.deepEqual(await exportBackup(connection), backups[runtime]);
        const unsigned = await fetch(new URL("api/export", connection.entry), {
          signal: AbortSignal.timeout(10_000),
        });
        assert.equal(unsigned.status, 403);
        await unsigned.body?.cancel();
        assert.deepEqual(await command("commit"), { durable: true });
        if (windows) data.idle.push(await measureWindowsIdle([child.pid], { idleMs: 15_000 }));
      });
    }
  }
  assert.deepEqual(backups.d1, backups.sqlite);
  for (const runtime of runtimes) {
    const directory = join(root, runtime + "-0");
    await withSession(runtime, directory, async ({ child, command, interrupt }) => {
      const messages = [];
      const record = (message) => messages.push(message);
      child.on("message", record);
      try {
        await observeWriter(directory, async () => {
          assert.deepEqual(await command("crash"), { probe: "started" });
        }, interrupt);
        assert.deepEqual(messages, [{ probe: "started" }], "La escritura terminó antes de interrumpirla.");
      } finally {
        child.off("message", record);
      }
    });
    await withSession(runtime, directory, async ({ connection, command }) => {
      assert.deepEqual(await command("verify"), { rows: [{ id: "durable" }] });
      assert.deepEqual(await exportBackup(connection), backups[runtime]);
    });
    const source = runtime === "d1" ? backups.sqlite : backups.d1;
    const restoreDirectory = join(root, runtime + "-restore");
    await withSession(runtime, restoreDirectory, async ({ connection }) => {
      await request(connection, "api/import", JSON.stringify(source));
      assert.deepEqual(await exportBackup(connection), source);
    });
    await withSession(runtime, restoreDirectory, async ({ connection }) => {
      assert.deepEqual(await exportBackup(connection), source);
    });
    restored[runtime] = { restart: true, crossRuntimeV3Restore: true, activeWriteLock: true, interruptedBatchRollback: true };
  }
  console.log(JSON.stringify({
    sha: process.env.GITHUB_SHA ?? execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
    platform: process.platform,
    arch: process.arch,
    os: release(),
    node: process.version,
    cpu: cpus()[0]?.model,
    fixture: { matches: ids.length, bytes: Buffer.byteLength(fixtureBody), sha256: sha256(fixtureBody) },
    portableBackupSha256: sha256(JSON.stringify(backups.d1)),
    ...(executable && { executableSha256: sha256(await readFile(executable)) }),
    measurements,
    restored,
  }, null, 2));
} finally {
  await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}
