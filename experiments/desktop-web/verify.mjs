import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { arch, cpus, platform, release, totalmem } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "@playwright/test";

import {
  defaultContext,
  normalizeMatch,
  parseDocument,
} from "./lib/domain/importer.ts";
import { normalizeRiotMatch } from "./lib/domain/riot-normalizer.ts";

const base = "http://127.0.0.1:5186";
const expected = "Respuesta sintética del puente local.";
const concurrentMode = process.env.SOLOQ_DESKTOP_WEB_CONCURRENT;
const bridgeLogPath = new URL("../bridge.log", import.meta.url);
const acceptedPair = "Worker accepted two overlapping completion callbacks";
const heldTerminal = "Bridge held the terminal stream event";
const releasedTerminal = "Bridge released the terminal stream event";
const reconciliationRead = "Bridge reconciliation requested before release";
async function read(path, init) {
  const response = await fetch(base + path, init);
  const text = await response.text();
  assert(response.ok, `${path}: ${response.status} ${text}`);
  return JSON.parse(text);
}
function payload(body) {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}
// Same synthetic match and timeline as the browser test server.
const fixture = JSON.parse(
  await readFile(
    new URL("./tests/fixtures/riot-parity.json", import.meta.url),
    "utf8",
  ),
);
const player = {
  riot_id: "Synthetic#TEST",
  puuid: fixture.puuid,
  platform: "euw1",
  regional_routing: "europe",
};
const matches = await Promise.all(
  Array.from({ length: 5 }, async (_, index) => {
    const match = structuredClone(fixture.raw_match);
    const timeline = structuredClone(fixture.raw_timeline);
    match.metadata.matchId =
      timeline.metadata.matchId = `EUW1_${9000001 + index}`;
    for (const field of [
      "gameStartTimestamp",
      "gameCreation",
      "gameEndTimestamp",
    ]) {
      if (typeof match.info[field] === "number")
        match.info[field] -= index * 3_600_000;
    }
    return normalizeMatch(
      await normalizeRiotMatch(match, timeline, player),
      player,
    );
  }),
);
const document = {
  schema_version: 3,
  player,
  matches,
  coaching_context: defaultContext(player),
};
parseDocument(document);
await read("/api/import", payload(document));

const status = await read("/api/coach/status");
assert(status.connected && status.authenticated);
const thread = await read(
  "/api/coach/threads",
  payload({ title: "Ensayo local sintético", match_ids: ["EUW1_9000001"] }),
);
const ask = payload({
  content: "¿Qué detalle conviene revisar?",
  client_request_id: "synthetic-hybrid-turn-01",
});
const streamPath = `/api/coach/threads/${thread.id}/messages`;
const detailPath = `/api/coach/threads/${thread.id}`;
async function stream() {
  const response = await fetch(base + streamPath, ask);
  const text = (await response.text()).trim();
  assert(response.ok, text);
  return text.split("\n").map((line) => JSON.parse(line));
}
const initialStream = stream();
let beforeTerminal;
if (concurrentMode === "hold-terminal") {
  const deadline = Date.now() + 10_000;
  let log = await readFile(bridgeLogPath, "utf8");
  while (!(log.includes(acceptedPair) && log.includes(heldTerminal))) {
    assert(
      Date.now() < deadline,
      "Timed out waiting for the callback pair and stream gate",
    );
    await delay(50);
    log = await readFile(bridgeLogPath, "utf8");
  }
  assert(!log.includes(releasedTerminal));
  const persisted = await read(detailPath);
  assert.equal(persisted.thread.active_run_id, null);
  assert.equal(persisted.messages.length, 2);
  beforeTerminal = persisted.messages[1];
  assert.equal(beforeTerminal.status, "completed");
  assert.equal(beforeTerminal.content, expected);
  assert(beforeTerminal.context_snapshot_id);
  log = await readFile(bridgeLogPath, "utf8");
  assert(!log.includes(reconciliationRead));
  assert(!log.includes(releasedTerminal));
  await writeFile(
    new URL("../.runtime/release-terminal", import.meta.url),
    "\n",
    { flag: "wx" },
  );
}
const events = await initialStream;
assert.deepEqual(
  events.map((e) => e.type),
  ["start", "delta", "done"],
);
const retry = await stream();
assert.deepEqual(
  retry.map((e) => e.type),
  ["done"],
);
const detail = await read(detailPath);
assert.equal(detail.messages.length, 2);
assert.equal(detail.messages[1].id, events[0].message_id);
assert.equal(detail.messages[1].run_id, events[0].run_id);
assert.equal(retry[0].message.id, detail.messages[1].id);
assert.equal(detail.messages[1].content, expected);
assert.equal(detail.messages[1].status, "completed");
if (beforeTerminal) {
  assert.deepEqual(detail.messages[1], beforeTerminal);
  assert.deepEqual(events.at(-1).message, beforeTerminal);
  assert.deepEqual(retry[0].message, beforeTerminal);
}
const backup = await read("/api/export");
assert.equal(backup.matches.length, 5);
assert(JSON.stringify(backup).includes(expected));
const coach = {
  status: status.state,
  events: events.map((e) => e.type),
  retry: retry.map((e) => e.type),
  messages: detail.messages.length,
  backupMatches: backup.matches.length,
};

const browser = await chromium.launch();
try {
  const dashboardTimes = [];
  for (let i = 0; i <= 30; i++) {
    const sampleContext = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
    });
    try {
      await sampleContext.route("**/*", (route) =>
        new URL(route.request().url()).origin === base
          ? route.continue()
          : route.abort(),
      );
      const samplePage = await sampleContext.newPage();
      await samplePage.addInitScript(() => {
        function markDashboard() {
          if (
            document
              .querySelector(".dashboard-view .dashboard-context-stats")
              ?.getBoundingClientRect().width
          ) {
            requestAnimationFrame(() =>
              performance.mark("dashboard-evaluated-ready"),
            );
          } else if (performance.now() < 5000) {
            requestAnimationFrame(markDashboard);
          }
        }
        requestAnimationFrame(markDashboard);
      });
      await samplePage.goto(base, { waitUntil: "domcontentloaded" });
      const value = await samplePage.waitForFunction(
        () =>
          performance.getEntriesByName("dashboard-evaluated-ready")[0]
            ?.startTime,
        null,
        { timeout: 8000 },
      );
      if (i > 0) dashboardTimes.push(await value.jsonValue());
    } finally {
      await sampleContext.close();
    }
  }
  const sorted = [...dashboardTimes].sort((a, b) => a - b);
  const dashboard = {
    viewport: { width: 1440, height: 1000 },
    samples: dashboardTimes,
    p50: Math.round(sorted[14]),
    p95: Math.round(sorted[28]),
    p99: Math.round(sorted[29]),
  };
  const context = await browser.newContext();
  await context.route("**/*", (route) =>
    new URL(route.request().url()).origin === base
      ? route.continue()
      : route.abort(),
  );
  const page = await context.newPage();
  await page.goto(base);
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Mis partidas" })
    .click();
  await page.locator(".history-panel .match-row").first().click();
  const detail = page.getByRole("dialog", { name: "Detalle de partida" });
  await detail.getByRole("tab", { name: "Revisión", exact: true }).click();
  const file = detail.locator('input[type="file"]');
  await file.waitFor({ state: "attached" });
  const bytes = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 64;
    const context = canvas.getContext("2d");
    const stream = canvas.captureStream(20);
    const recorder = new MediaRecorder(stream, {
      mimeType: "video/webm;codecs=vp8",
    });
    const chunks = [];
    recorder.ondataavailable = (e) => chunks.push(e.data);
    const stopped = new Promise((resolve) => {
      recorder.onstop = resolve;
    });
    recorder.start();
    for (let frame = 0; frame < 25; frame++) {
      context.fillStyle = frame % 2 ? "#111111" : "#aaaaaa";
      context.fillRect(0, 0, 64, 64);
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    recorder.stop();
    await stopped;
    stream.getTracks().forEach((track) => track.stop());
    return Array.from(new Uint8Array(await new Blob(chunks).arrayBuffer()));
  });
  assert(bytes.length > 200);
  await context.setOffline(true);
  await file.setInputFiles({
    name: "synthetic-vod.webm",
    mimeType: "video/webm",
    buffer: Buffer.from(bytes),
  });
  await page.waitForFunction(
    () => document.querySelector("video")?.readyState >= 2,
  );
  const video = detail.locator("video");
  const source = await video.getAttribute("src");
  assert(source.startsWith("blob:"));
  await video.evaluate(async (element) => {
    await element.play();
  });
  await page.waitForFunction(
    () => document.querySelector("video")?.currentTime > 0.1,
  );
  await video.evaluate((element) => {
    element.pause();
    element.currentTime = 0.7;
  });
  await page.waitForFunction(
    () => Math.abs(document.querySelector("video")?.currentTime - 0.7) < 0.1,
  );
  await file.setInputFiles([]);
  assert.equal(await video.getAttribute("src"), source);
  const bridgeLog = await readFile(bridgeLogPath, "utf8");
  const count = (line) =>
    bridgeLog.split(/\r?\n/).filter((value) => value === line).length;
  coach.providerInferenceCount = count("Synthetic provider inference");
  if (["1", "hold-terminal"].includes(concurrentMode)) {
    const overlappingPairs = count(acceptedPair);
    assert.equal(overlappingPairs, 1);
    coach.overlappingCompletionDeliveries = overlappingPairs * 2;
    coach.acceptedCompletionDeliveries = coach.overlappingCompletionDeliveries;
  } else {
    coach.acceptedCompletionDeliveries =
      count("Worker accepted completion callback") +
      count("Worker accepted repeated completion callback");
  }
  assert.equal(coach.providerInferenceCount, 1);
  assert.equal(coach.acceptedCompletionDeliveries, 2);
  if (beforeTerminal) {
    assert.equal(count(heldTerminal), 1);
    assert.equal(count(releasedTerminal), 1);
    assert.equal(count(reconciliationRead), 0);
    coach.persistedBeforeTerminalStream = true;
    coach.reconciliationRequestsBeforeTerminal = 0;
    coach.terminalSnapshotAndMessageUnchanged = true;
  }
  console.log(
    JSON.stringify(
      {
        schema: 1,
        commit: process.env.SOLOQ_DESKTOP_WEB_COMMIT,
        system: {
          platform: platform(),
          osRelease: release(),
          arch: arch(),
          cpu: cpus()[0]?.model,
          logicalCpus: cpus().length,
          totalMemory: totalmem(),
          node: process.version,
          python: process.env.SOLOQ_DESKTOP_WEB_PYTHON_VERSION,
          browser: browser.version(),
        },
        dashboard,
        coach,
        video: {
          syntheticVodBytes: bytes.length,
          playedOffline: true,
          seekSeconds: 0.7,
          emptySelectionRetainedVideo: true,
        },
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
