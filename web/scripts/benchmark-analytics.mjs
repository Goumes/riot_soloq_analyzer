import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { availableParallelism, cpus } from "node:os";
import { performance } from "node:perf_hooks";
import { cohortStats } from "../lib/domain/analytics.ts";
import {
  defaultContext,
  normalizeMatch,
  summarizeMatch,
} from "../lib/domain/importer.ts";
import { normalizeRiotMatch } from "../lib/domain/riot-normalizer.ts";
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
const percentile = (sorted, p) => sorted[Math.ceil(sorted.length * p) - 1];
const round = (value) => Number(value.toFixed(3));

async function measure(operation, serialize = JSON.stringify) {
  for (let i = 0; i < warmups; i++) await operation();
  const times = [];
  const heapDeltas = [];
  let firstDigest;
  for (let i = 0; i < repetitions; i++) {
    const heapBefore = process.memoryUsage().heapUsed;
    const start = performance.now();
    const result = await operation();
    times.push(performance.now() - start);
    heapDeltas.push((process.memoryUsage().heapUsed - heapBefore) / 2 ** 20);
    const digest = createHash("sha256").update(serialize(result)).digest("hex");
    firstDigest ??= digest;
    assert.equal(
      digest,
      firstDigest,
      "El resultado cambió entre repeticiones.",
    );
  }
  times.sort((a, b) => a - b);
  heapDeltas.sort((a, b) => a - b);
  return {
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

const cases = [];
for (const size of [20, 200]) {
  const input = rawHistory(size);
  const details = await normalizeHistory(input);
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
