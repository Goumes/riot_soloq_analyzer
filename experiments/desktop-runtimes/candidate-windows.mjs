import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { createConnection } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { childProcess, terminate, waitForExit, waitForReady } from "../../scripts/processes.mjs";
import { syntheticDocument } from "../desktop-dashboard/worker.mjs";
import { observeWriter } from "./write-observer.mjs";

assert.equal(process.platform, "win32");
const port = Number(process.argv[2]);
assert(Number.isInteger(port) && port > 0 && port <= 65535);
const debuggerUrl = new URL(`http://127.0.0.1:${port}/json/version`);
const desktop = fileURLToPath(new URL("../../desktop/run.mjs", import.meta.url));
const require = createRequire(new URL("../../web/package.json", import.meta.url));
const { chromium, expect } = require("@playwright/test");
const root = await mkdtemp(join(tmpdir(), "soloq-candidate-"));
const matchId = "EUW1_9000001";
const extraId = "EUW1_9123456";

function candidate(base, stdio = "inherit") {
  return childProcess(process.execPath, [desktop, "candidate"], {
    stdio,
    env: { ...process.env, LOCALAPPDATA: base },
  });
}

async function expectClosed(done) {
  const result = await Promise.race([done, delay(20_000, undefined, { ref: false })]);
  assert.deepEqual(result, { code: 0, signal: null });
}

async function waitForClose(url) {
  const deadline = Date.now() + 15_000;
  do {
    const refused = await new Promise((resolve, reject) => {
      const probe = createConnection({ host: url.hostname, port: Number(url.port) });
      probe.once("connect", () => {
        probe.destroy();
        resolve(false);
      });
      probe.once("error", (error) => {
        if (error.code === "ECONNREFUSED") resolve(true);
        else if (error.code === "ECONNRESET") resolve(false);
        else reject(error);
      });
      probe.setTimeout(1000, () => {
        probe.destroy();
        resolve(false);
      });
    });
    if (refused) return;
    await delay(100);
  } while (Date.now() < deadline);
  throw new Error(`El puerto ${url.port} siguió abierto tras cerrar el candidato.`);
}

function windowsProcesses() {
  const snapshot = execFileSync("pwsh", [
    "-NoProfile", "-NonInteractive", "-Command",
    "ConvertTo-Json -Compress -InputObject @(Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,CreationDate,Name,CommandLine)",
  ], { encoding: "utf8", timeout: 15_000 });
  return JSON.parse(snapshot);
}

function ownedProcesses(pid, profile) {
  const snapshot = windowsProcesses();
  const ids = new Set([pid]);
  for (const process of snapshot) {
    if (process.Name.toLowerCase() === "msedgewebview2.exe" &&
        process.CommandLine?.toLowerCase().includes(profile.toLowerCase())) {
      ids.add(process.ProcessId);
    }
  }
  for (let size = 0; size !== ids.size;) {
    size = ids.size;
    for (const process of snapshot) {
      if (ids.has(process.ParentProcessId)) ids.add(process.ProcessId);
    }
  }
  return snapshot.filter((process) => ids.has(process.ProcessId));
}

async function expectProcessesClosed(owned, profile) {
  const identities = new Set(owned.map(({ ProcessId, CreationDate }) => `${ProcessId}:${CreationDate}`));
  const deadline = Date.now() + 10_000;
  do {
    const alive = windowsProcesses().filter(({ ProcessId, CreationDate, Name, CommandLine }) =>
      identities.has(`${ProcessId}:${CreationDate}`) ||
      (Name.toLowerCase() === "msedgewebview2.exe" && CommandLine?.toLowerCase().includes(profile.toLowerCase())));
    if (!alive.length) return;
    if (Date.now() >= deadline) {
      throw new Error(`Procesos auxiliares todavía activos: ${alive.map(({ Name }) => Name).join(", ")}`);
    }
    await delay(250);
  } while (true);
}

async function withCandidate(base, visit, { crash = false, verifyCoach = false } = {}) {
  const child = candidate(base);
  const done = waitForExit(child);
  void done.catch(() => undefined);
  try {
    await waitForReady(debuggerUrl, { child, timeoutMs: 30_000 });
    const browser = await chromium.connectOverCDP(debuggerUrl.origin, { isLocal: true, timeout: 15_000 });
    const [context] = browser.contexts();
    const page = context.pages()[0] ?? await context.waitForEvent("page", { timeout: 15_000 });
    await page.waitForURL(/^http:\/\/127\.0\.0\.1:\d+\/$/, {
      waitUntil: "domcontentloaded",
      timeout: 15_000,
    });
    await expect(page.locator("#main-content")).toHaveAttribute("aria-busy", "false", {
      timeout: 15_000,
    });
    assert.equal(await page.getByText("No pudimos cargar tus datos", { exact: true }).count(), 0);
    const origin = new URL(page.url());
    const rejected = await fetch(new URL("api/bootstrap", origin), {
      headers: { Origin: origin.origin },
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    assert.equal(rejected.status, 403);
    await rejected.body?.cancel();

    const profile = join(base, "SoloQ Lab", "candidate", "webview");
    let owned;
    if (verifyCoach) {
      const status = await api(page, { path: "/api/coach/status" });
      assert.equal(status.connected, true);
      assert.equal(status.state, "auth_required");
      assert.equal(status.authenticated, false);
      owned = ownedProcesses(child.pid, profile);
      const names = new Set(owned.map(({ Name }) => Name.toLowerCase()));
      for (const name of ["node.exe", "soloq-lab-desktop.exe", "msedgewebview2.exe", "python.exe", "codex.exe"]) {
        assert(names.has(name), `Falta ${name} en el árbol del candidato.`);
      }
    }
    const result = await visit(page, child);
    if (!crash) {
      // Close the normal window of this exact launcher tree. The child releases
      // SQLite after the launcher disconnects IPC.
      const close = `$service = Get-CimInstance Win32_Process -Filter "ParentProcessId=${child.pid}" |
        Where-Object Name -eq "node.exe";
        if (-not $service) { exit 1 }
        $hostProc = Get-CimInstance Win32_Process -Filter "ParentProcessId=$($service.ProcessId)" |
        Where-Object Name -eq "soloq-lab-desktop.exe";
        if (-not $hostProc -or -not (Get-Process -Id $hostProc.ProcessId).CloseMainWindow()) { exit 1 }`;
      execFileSync("pwsh", ["-NoProfile", "-NonInteractive", "-Command", close], { timeout: 15_000 });
      await expectClosed(done);
    } else {
      await done;
    }
    await browser.close();
    await Promise.all([waitForClose(new URL("api/health", origin)), waitForClose(debuggerUrl)]);
    if (owned) await expectProcessesClosed(owned, profile);
    return result;
  } finally {
    await terminate(child);
  }
}

async function api(page, request) {
  const result = await page.evaluate(async ({ path, body }) => {
    const response = await fetch(path, {
      ...(body && {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    });
    return { status: response.status, body: await response.json() };
  }, request);
  assert.equal(result.status, 200, JSON.stringify(result.body).slice(0, 1000));
  return result.body;
}

async function exportBackup(page) {
  const { generated_at, ...document } = await api(page, { path: "/api/export" });
  assert.equal(document.schema_version, 3);
  assert.deepEqual(document.matches.map(({ match_id }) => match_id), [matchId]);
  return document;
}

function mutateForTest(base, sql) {
  const db = new DatabaseSync(join(base, "SoloQ Lab", "candidate", "profile.sqlite"));
  try {
    db.exec(sql);
  } finally {
    db.close();
  }
}

try {
  const original = join(root, "original");
  const restored = join(root, "restored");
  const fixture = await syntheticDocument([matchId]);
  const backup = await withCandidate(original, async (page) => {
    await api(page, { path: "/api/import", body: fixture });
    const duplicate = candidate(original, ["ignore", "ignore", "pipe"]);
    const errors = [];
    duplicate.stderr.on("data", (chunk) => errors.push(chunk));
    try {
      assert.equal((await waitForExit(duplicate)).code, 1);
      assert.match(Buffer.concat(errors).toString(), /ya está abierto/);
    } finally {
      await terminate(duplicate);
    }
    return await exportBackup(page);
  }, { verifyCoach: true });
  await withCandidate(original, async (page) => {
    await page.getByRole("navigation").getByRole("button", { name: "Mis partidas", exact: true }).click();
    await expect(page.locator(".history-panel .match-row")).toHaveCount(1, { timeout: 15_000 });
    await page.locator(".history-panel .match-row").first().click();
    await page.getByRole("tab", { name: "Revisión", exact: true }).click();
    await page.getByRole("button", { name: "Cronología", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Eventos de la partida", exact: true })).toBeVisible();
    assert.deepEqual(await exportBackup(page), backup);
  });

  await withCandidate(original, async (page, launcher) => {
    assert.deepEqual(await exportBackup(page), backup);
    assert.equal(launcher.kill("SIGKILL"), true);
  }, { crash: true });

  mutateForTest(original, `CREATE TRIGGER interrupt_import BEFORE INSERT ON matches
    WHEN NEW.id = '${extraId}' BEGIN SELECT sum(n) FROM (
      WITH RECURSIVE seq(n) AS (SELECT 0 UNION ALL SELECT n + 1 FROM seq WHERE n < 1000000000)
      SELECT n FROM seq
    ); END;`);
  const update = await syntheticDocument([extraId]);
  await withCandidate(original, async (page, child) => {
    let settled = false;
    let pending;
    await observeWriter(join(original, "SoloQ Lab", "candidate"), () => {
      pending = api(page, { path: "/api/import", body: update })
        .then(() => { settled = true; }, () => { settled = true; });
    }, async () => {
      assert.equal(settled, false, "La importación terminó antes de interrumpirla.");
      await terminate(child);
    }, "matches");
    await pending;
  }, { crash: true });
  mutateForTest(original, "DROP TRIGGER interrupt_import");
  await withCandidate(original, async (page) => {
    assert.deepEqual(await exportBackup(page), backup);
  });
  await withCandidate(restored, async (page) => {
    await api(page, { path: "/api/import", body: backup });
    assert.deepEqual(await exportBackup(page), backup);
  });
  await withCandidate(restored, async (page) => {
    assert.deepEqual(await exportBackup(page), backup);
  });
  console.log(JSON.stringify({
    commit: process.env.GITHUB_SHA,
    storage: "SQLite",
    exportSha256: createHash("sha256").update(JSON.stringify(backup)).digest("hex"),
    profileBytes: (await readFile(join(original, "SoloQ Lab", "candidate", "profile.sqlite"))).length,
    restart: true,
    coachAndNativeProcessesClosed: true,
    duplicateRejected: true,
    launcherCrashRecovered: true,
    localClientRejected: true,
    interruptedImportRolledBack: true,
    v3Restore: true,
  }));
} finally {
  await rm(root, { force: true, recursive: true, maxRetries: 10, retryDelay: 100 });
}
