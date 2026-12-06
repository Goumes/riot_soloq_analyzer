import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  analysisProvenanceCounters,
  cachedMetricValue,
  metricProvenance,
  metricSourceKey,
} from "../lib/domain/analysis-provenance.ts";
import { DEFAULT_EVOLUTION_FILTERS, evolutionModel } from "../lib/domain/evolution.ts";
import { prepareEvolutionScope } from "../lib/domain/evolution-scope.ts";
import { normalizeMatch, parseDocument, preserveMatchEvidence } from "../lib/domain/importer.ts";
import { normalizeRiotMatch } from "../lib/domain/riot-normalizer.ts";
import { metricValue, trainingMetric } from "../lib/domain/training-metrics.ts";
import { exportProfileBackup } from "../lib/server/backup.ts";
import { buildPlayerContext } from "../lib/server/coach-context.ts";
import {
  buildCoachSourceInventory,
  collectCoachSourceDrafts,
  resolveEvidenceReferences,
} from "../lib/server/coach-evidence.ts";
import { ChatRepository } from "../lib/server/chat-repository.ts";
import { Repository } from "../lib/server/repository.ts";
import { auditPlayer, seedCoachScenario } from "./helpers/coach-scenario.ts";
import { MemoryR2, SQLiteD1 } from "./helpers/storage.ts";

const fixture = JSON.parse(readFileSync(
  new URL("./fixtures/riot-parity.json", import.meta.url), "utf8",
));
const cs = trainingMetric("cs_per_min")!;
const deaths = trainingMetric("deaths_after_14")!;

test("analysis observations are reused by metric inputs and retry without storing failed results", async (t) => {
  const database = new SQLiteD1();
  t.after(() => database.close());
  const repo = new Repository(database.asD1(), new MemoryR2().asR2());
  const { matches: [seed] } = await seedCoachScenario(repo, 1);
  const old = {
    ...seed,
    extractor_version: "web-90001.0.0",
    metrics: { ...seed.metrics, cs_per_min: 7.042, deaths_after_14: 1 },
  };
  const withoutTimeline = {
    ...old,
    timeline_available: false,
    timeline_valid_for_events: false,
    metrics: { ...old.metrics, deaths_after_14: null },
  };
  const zero = { ...old, metrics: { ...old.metrics, deaths_after_14: 0 } };
  const counters = analysisProvenanceCounters();
  for (let i = 0; i < 2; i++) {
    assert.equal(metricValue(old, cs), 7.042);
    assert.equal(metricValue(old, deaths), 1);
  }
  assert.equal(metricValue(zero, cs), 7.042);
  assert.equal(metricValue(zero, deaths), 0);
  assert.equal(metricValue(withoutTimeline, deaths), null);
  const after = analysisProvenanceCounters();
  assert.equal(after.computed - counters.computed, 4);
  assert.equal(after.reused - counters.reused, 3);
  assert.equal(after.covered - counters.covered, 6);
  assert.equal(after.missing - counters.missing, 1);
  assert.equal(metricSourceKey(old, "cs_per_min"), metricSourceKey(zero, "cs_per_min"));
  assert.notEqual(metricSourceKey(old, "deaths_after_14"), metricSourceKey(zero, "deaths_after_14"));

  const retained = preserveMatchEvidence(seed, {
    ...seed,
    extractor_version: "web-90001.0.0",
    timeline: null,
  });
  assert.equal(metricSourceKey(retained, "deaths_after_14"), metricSourceKey(seed, "deaths_after_14"));

  const legacy = { ...old, normalization_provenance: undefined, timeline_provenance: undefined };
  assert.equal(metricProvenance(legacy, "cs_per_min").normalization, null);
  assert.equal(metricValue(legacy, cs), 7.042);

  const retry = { ...old, metrics: { ...old.metrics, cs_per_min: 7.431 } };
  const beforeRetry = analysisProvenanceCounters();
  assert.throws(() => cachedMetricValue(retry, "cs_per_min", () => { throw new Error("fixture"); }));
  assert.equal(metricValue(retry, cs), 7.431);
  const result = analysisProvenanceCounters();
  assert.equal(result.failed - beforeRetry.failed, 1);
  assert.equal(result.retries - beforeRetry.retries, 1);
  assert(Object.values(result).every((count) => Number.isSafeInteger(count) && count >= 0));
  assert.doesNotMatch(JSON.stringify(result), /EUW1_|player-1|ContextAudit/);
});

test("a corrected death timestamp changes the timeline reference while the scoreboard and saved turn remain", async (t) => {
  const database = new SQLiteD1();
  t.after(() => database.close());
  const db = database.asD1(), bucket = new MemoryR2().asR2();
  const repo = new Repository(db, bucket);
  const chats = new ChatRepository(db, bucket);
  const seed = await seedCoachScenario(repo, 10);
  const last = seed.matches.at(-1)!;
  const snapshotId = crypto.randomUUID();
  const history = await repo.listMatches();
  const context = seed.context;
  context.active_goals[0].after_game_start_timestamp = seed.matches[4].game_start_timestamp;
  await repo.setMeta("context", context);
  const sources = [];
  for (const id of ["cs_per_min", "deaths_after_14"]) {
    const filters = { ...DEFAULT_EVOLUTION_FILTERS, metric: id };
    const goal = id === "deaths_after_14" ? context.active_goals[0].id : "general";
    const model = evolutionModel({ context, matches: history, annotations: [], sessions: [] }, filters, goal);
    assert.equal(model.selected.id, id);
    const scope = prepareEvolutionScope(model, filters);
    assert.ok(scope);
    const value = await buildPlayerContext(
      repo, { match_ids: scope.example_ids, goal_ids: scope.goal_id ? [scope.goal_id] : [] },
      "Compara los dos bloques.", [], [], { evolutionScope: scope },
    );
    sources.push(...collectCoachSourceDrafts(value, history));
  }
  const metrics = sources.filter(({ type, path }) =>
    type === "metric" && path.join(".") === "packet.evolution_comparison",
  );
  assert.equal(metrics.length, 2);
  const previousDefinition = metrics[0].metric_sources;
  assert.ok(previousDefinition);
  const oldKeys = Object.fromEntries(Object.entries(previousDefinition.keys).map(([id, key]) => [
    id, key?.replace("cs-per-minute-v1", "cs-per-minute-v0") ?? null,
  ]));
  const source_inventory = await buildCoachSourceInventory(snapshotId, [
    ...metrics,
    {
      ...metrics[0],
      label: "CS/min con definición anterior",
      metric_sources: { ...previousDefinition, keys: oldKeys },
    },
  ]);
  assert.equal(source_inventory.sources.length, 3);
  const stamp = "2026-10-30T00:00:00.000Z";
  const thread = await chats.createThread({
    id: crypto.randomUUID(), title: "Ensayo de procedencia", model: null, effort: null,
    match_ids: [last.match_id], goal_ids: [], created_at: stamp, updated_at: stamp,
  });
  const turn = await chats.beginTurn(
    thread, { content: "Compara los bloques", client_request_id: "provenance-correction", match_ids: [last.match_id], goal_ids: [] },
    { schema_version: 3, source_inventory }, undefined, snapshotId,
  );
  await chats.finish(turn.message, "completed");
  const ids = source_inventory.sources.slice(0, 2).map(({ id }) => id);
  const old = await resolveEvidenceReferences(repo, chats, [source_inventory.sources[2].id]);
  assert.equal(old[0].kind, "source");
  assert.equal(old[0].freshness, "changed");
  const previous = await resolveEvidenceReferences(repo, chats, ids);
  assert.deepEqual(previous.map((r) => r.kind === "source" && r.freshness), ["current", "current"]);

  const raw = structuredClone(fixture.raw_match);
  const correctedTimeline = structuredClone(fixture.raw_timeline);
  raw.metadata.matchId = correctedTimeline.metadata.matchId = last.match_id;
  type Event = { type: string; victimId: number; timestamp: number };
  const lateDeath = correctedTimeline.info.frames.flatMap((f: { events: Event[] }) => f.events)
    .find((event: Event) => event.type === "CHAMPION_KILL" && event.victimId === last.participant_id && event.timestamp > 840_000);
  assert.ok(lateDeath);
  lateDeath.timestamp = 830_000;
  const corrected = normalizeMatch(await normalizeRiotMatch(raw, correctedTimeline, auditPlayer), auditPlayer);
  corrected.game_start_timestamp = last.game_start_timestamp;
  assert.equal(corrected.timeline_valid_for_events, true);
  assert.equal(metricValue(last, deaths), 1);
  assert.equal(metricValue(corrected, deaths), 0);
  assert.equal(metricValue(corrected, cs), metricValue(last, cs));
  await repo.saveMatch(corrected);

  const before = analysisProvenanceCounters();
  const reloaded = await resolveEvidenceReferences(repo, chats, ids);
  assert.deepEqual(reloaded.map((r) => r.kind === "source" && r.freshness), ["current", "changed"]);
  assert.equal(analysisProvenanceCounters().invalidatedReferences - before.invalidatedReferences, 1);
  assert.equal(reloaded[1].kind, "source");
  assert.equal(reloaded[1].source.samples?.[1].value, 1);
  assert.deepEqual((await chats.snapshot(snapshotId))?.source_inventory, source_inventory);

  const backup = await exportProfileBackup(repo, chats);
  const restoredDatabase = new SQLiteD1();
  t.after(() => restoredDatabase.close());
  const restoredDb = restoredDatabase.asD1(), restoredBucket = new MemoryR2().asR2();
  const restoredRepo = new Repository(restoredDb, restoredBucket);
  const restoredChats = new ChatRepository(restoredDb, restoredBucket);
  await restoredRepo.importDocument(parseDocument(await backup.json()));
  const restored = await resolveEvidenceReferences(restoredRepo, restoredChats, ids);
  assert.deepEqual(restored, reloaded);
  await repo.saveMatch({ ...corrected, patch: "17.1" });
  const correctedCohort = await resolveEvidenceReferences(repo, chats, [ids[0]]);
  assert.equal(correctedCohort[0].kind, "source");
  assert.equal(correctedCohort[0].freshness, "changed");
  assert.equal(metricValue(corrected, cs), metricValue({ ...corrected, patch: "17.1" }, cs));
});
