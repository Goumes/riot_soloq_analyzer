import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { availableParallelism, cpus } from "node:os";
import { performance } from "node:perf_hooks";
import { cohortStats } from "../lib/domain/analytics.ts";
import {
  defaultContext,
  normalizeMatch,
  parseDocument,
  summarizeMatch,
} from "../lib/domain/importer.ts";
import { normalizeRiotMatch } from "../lib/domain/riot-normalizer.ts";
import { exportProfileBackup } from "../lib/server/backup.ts";
import { buildBootstrap } from "../lib/server/bootstrap.ts";
import { ChatRepository } from "../lib/server/chat-repository.ts";
import { D1PayloadStore } from "../lib/server/payload-store.ts";
import { ProfilesRepository } from "../lib/server/profiles.ts";
import { Repository } from "../lib/server/repository.ts";
import { SQLiteD1 } from "../tests/helpers/storage.ts";
import { coachPacket } from "../lib/server/coach.ts";

const fixture = JSON.parse(
  readFileSync(new URL("../tests/fixtures/riot-parity.json", import.meta.url)),
);
const player = {
  riot_id: "Synthetic#TEST",
  puuid: fixture.puuid,
  platform: "euw1",
  regional_routing: "europe",
};
const warmups = 3;
const repetitions = 21;
const storageMode = process.argv.includes("--storage");
const percentile = (sorted, p) => sorted[Math.ceil(sorted.length * p) - 1];
const round = (value) => Number(value.toFixed(3));
const budgets = {
  20: { startupBytes: 175_000, backupBytes: 760_000, packetBytes: 190_000 },
  200: {
    startupBytes: 1_710_000,
    backupBytes: 7_600_000,
    packetBytes: 190_000,
  },
};

function checkBudgets(result) {
  const operations = storageMode
    ? { startupBytes: "arranque", backupBytes: "exportación de copia" }
    : { packetBytes: "paquete del coach" };
  for (const [field, operation] of Object.entries(operations)) {
    const observed = result[field];
    const maximum = budgets[result.size][field];
    assert.ok(
      Number.isFinite(observed) && observed <= maximum,
      `${operation} (${result.size} partidas): ${observed} bytes, presupuesto ${maximum} bytes`,
    );
  }
}

async function measure(operation, serialize = JSON.stringify) {
  const firstStarted = performance.now();
  const first = await operation();
  const firstMs = round(performance.now() - firstStarted);
  for (let i = 0; i < warmups; i++) await operation();
  const times = [];
  const heapDeltas = [];
  const firstDigest = createHash("sha256")
    .update(serialize(first))
    .digest("hex");
  for (let i = 0; i < repetitions; i++) {
    const heapBefore = process.memoryUsage().heapUsed;
    const start = performance.now();
    const result = await operation();
    times.push(performance.now() - start);
    heapDeltas.push((process.memoryUsage().heapUsed - heapBefore) / 2 ** 20);
    const digest = createHash("sha256").update(serialize(result)).digest("hex");
    assert.equal(
      digest,
      firstDigest,
      "El resultado cambió entre repeticiones.",
    );
  }
  times.sort((a, b) => a - b);
  heapDeltas.sort((a, b) => a - b);
  return {
    firstMs,
    medianMs: round(percentile(times, 0.5)),
    p95Ms: round(percentile(times, 0.95)),
    medianHeapDeltaMiB: round(percentile(heapDeltas, 0.5)),
    digest: firstDigest,
  };
}

function rawHistory(size) {
  return Array.from({ length: size }, (_, index) => {
    const match = structuredClone(fixture.raw_match);
    const timeline =
      index % 4 === 0 ? null : structuredClone(fixture.raw_timeline);
    match.metadata.matchId = `EUW1_${9000001 + index}`;
    if (timeline) timeline.metadata.matchId = match.metadata.matchId;
    for (const field of [
      "gameStartTimestamp",
      "gameCreation",
      "gameEndTimestamp",
    ]) {
      if (typeof match.info[field] === "number")
        match.info[field] -= index * 3_600_000;
    }
    return { match, timeline };
  });
}

async function normalizeHistory(history) {
  const details = [];
  for (const { match, timeline } of history) {
    details.push(
      normalizeMatch(await normalizeRiotMatch(match, timeline, player), player),
    );
  }
  return details;
}

const observedAt = "2026-01-01T00:00:00.000Z";

async function measureStorage(details) {
  const connection = new SQLiteD1();
  const db = connection.asD1();
  const store = new D1PayloadStore(db);
  const repo = new Repository(db, store);
  const profiles = new ProfilesRepository(db, store);
  const chats = new ChatRepository(db, store);
  const document = {
    schema_version: 3,
    player,
    matches: details,
    coaching_context: defaultContext(player),
    rank_history: [
      {
        observed_at: observedAt,
        queueType: "RANKED_SOLO_5x5",
        tier: "GOLD",
        rank: "I",
        leaguePoints: 0,
      },
    ],
  };
  try {
    await repo.importDocument(parseDocument(document));
    const startup = () => buildBootstrap(repo, profiles, false, undefined);
    const readBackup = async () =>
      (await exportProfileBackup(repo, chats)).text();
    const stableBackup = (body) => {
      const parsed = JSON.parse(body);
      parsed.generated_at = observedAt;
      return JSON.stringify(parsed);
    };
    const startupMeasurement = await measure(
      async () => JSON.stringify(await startup()),
      (body) => {
        const parsed = JSON.parse(body);
        parsed.updated_at = observedAt;
        parsed.profiles = parsed.profiles.map((profile) => ({
          ...profile,
          created_at: observedAt,
        }));
        return JSON.stringify(parsed);
      },
    );
    const backupMeasurement = await measure(readBackup, stableBackup);
    const reimport = await measure(() =>
      repo.importDocument(parseDocument(document)),
    );
    assert.equal((await repo.listMatches()).length, details.length);
    assert.equal(
      createHash("sha256")
        .update(stableBackup(await readBackup()))
        .digest("hex"),
      backupMeasurement.digest,
      "La reimportación alteró el contenido restaurable.",
    );
    return {
      startupBytes: Buffer.byteLength(JSON.stringify(await startup())),
      backupBytes: Buffer.byteLength(await readBackup()),
      startup: startupMeasurement,
      reimport,
      backup: backupMeasurement,
    };
  } finally {
    connection.close();
  }
}

const cases = [];
for (const size of [20, 200]) {
  const input = rawHistory(size);
  const details = await normalizeHistory(input);
  if (storageMode) {
    cases.push({ size, ...(await measureStorage(details)) });
    continue;
  }
  const summaries = details.map(summarizeMatch);
  const byId = new Map(details.map((match) => [match.match_id, match]));
  const context = defaultContext(player);
  const repo = {
    listMatches: async () => summaries,
    context: async () => context,
    match: async (id) => byId.get(id) ?? null,
    player: async () => player,
    listAnnotations: async () => [],
    listSessions: async () => [],
  };
  const selection = {
    match_ids: summaries.slice(0, 10).map((match) => match.match_id),
  };
  const stablePacket = (packet) => ({
    ...packet,
    generated_at: "2026-01-01T00:00:00.000Z",
  });
  const packet = stablePacket(await coachPacket(repo, selection));
  cases.push({
    size,
    packetBytes: Buffer.byteLength(JSON.stringify(packet)),
    normalize: await measure(() => normalizeHistory(input)),
    aggregate: await measure(() => cohortStats(summaries)),
    prepareCoachPacket: await measure(
      () => coachPacket(repo, selection),
      (result) => JSON.stringify(stablePacket(result)),
    ),
    serializeCoachPacket: await measure(() => JSON.stringify(packet), String),
  });
}

if (process.argv.includes("--check")) cases.forEach(checkBudgets);

console.log(
  JSON.stringify(
    {
      node: process.version,
      platform: process.platform,
      architecture: process.arch,
      cpu: cpus()[0]?.model,
      availableParallelism: availableParallelism(),
      warmups,
      repetitions,
      cases,
    },
    null,
    2,
  ),
);
