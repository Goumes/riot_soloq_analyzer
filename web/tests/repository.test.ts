import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  defaultContext,
  normalizeMatch,
  parseDocument,
  validateContext,
  type ImportDocument,
} from "../lib/domain/importer.ts";
import { normalizeRiotMatch } from "../lib/domain/riot-normalizer.ts";
import type { Annotation, MatchDetail, Player } from "../lib/domain/types.ts";
import { Repository, type StoredJob } from "../lib/server/repository.ts";
import { MemoryR2, SQLiteD1 } from "./helpers/storage.ts";

const fixture = JSON.parse(
  readFileSync(new URL("./fixtures/riot-parity.json", import.meta.url), "utf8"),
);
const player: Player = {
  riot_id: "Synthetic#TEST",
  puuid: "player-1",
  platform: "euw1",
  regional_routing: "europe",
};
let normalized: Promise<MatchDetail> | undefined;
async function match() {
  normalized ??= normalizeRiotMatch(
    structuredClone(fixture.raw_match),
    structuredClone(fixture.raw_timeline),
    player,
  ).then((raw) => normalizeMatch(raw, player));
  return structuredClone(await normalized);
}
async function document(): Promise<ImportDocument> {
  return parseDocument({
    schema_version: 3,
    player,
    matches: [await match()],
    rank_history: [{ observed_at: "2026-10-29T12:00:00Z", tier: "DIAMOND" }],
  });
}
function storage(t: { after(fn: () => void): void }) {
  const db = new SQLiteD1(),
    bucket = new MemoryR2();
  t.after(() => db.close());
  return { db, bucket, repository: new Repository(db.asD1(), bucket.asR2()) };
}
function review(detail: MatchDetail): Annotation {
  return {
    id: "note-1",
    match_id: detail.match_id,
    event_id: detail.timeline!.events[0].event_id,
    goal_id: null,
    timestamp_seconds: 600,
    kind: "review",
    body: "Revisé el riesgo y mi alternativa.",
    exercise_applied: true,
    vod_url: null,
    vod_offset_seconds: 0,
    created_at: "2026-10-29T12:00:00Z",
    updated_at: "2026-10-29T12:00:00Z",
  };
}
function job(id: string): StoredJob {
  return {
    id,
    status: "pending",
    total: 2,
    processed: 0,
    added: 0,
    skipped: 0,
    errors: [],
    remaining: 2,
    created_at: "2026-10-29T12:00:00Z",
    updated_at: "2026-10-29T12:00:00Z",
    ids: ["EUW1_1", "EUW1_2"],
    cursor: 0,
    player,
  };
}

test("repeated imports deduplicate SQL rows and preserve annotations, review status, context and sessions", async (t) => {
  const { repository } = storage(t),
    doc = await document();
  const first = await repository.importDocument(doc);
  assert.deepEqual(first, { imported: 1, updated: 0, excluded: 0 });
  const note = review(doc.matches[0]);
  await repository.saveAnnotation(note);
  const context = defaultContext(player);
  context.active_goals = [
    {
      id: "keep-advantage",
      status: "active",
      focus: "Conservar ventajas",
      exercise: "Revisar la salida de cada pelea",
    },
  ];
  await repository.setMeta("context", context);
  const session = {
    id: "session-1",
    title: "Revisión semanal",
    body: "Mantener el foco actual",
    match_ids: [note.match_id],
    goal_ids: ["keep-advantage"],
    created_at: note.created_at,
  };
  await repository.saveSession(session);
  const next = await document();
  next.matches[0].gold = 12001;
  next.context = defaultContext(player);
  const second = await repository.importDocument(next);
  assert.deepEqual(second, { imported: 0, updated: 1, excluded: 0 });
  assert.equal((await repository.listMatches()).length, 1);
  assert.equal((await repository.listMatches())[0].review_status, "reviewed");
  assert.equal((await repository.match(note.match_id))!.gold, 12001);
  assert.deepEqual(await repository.listAnnotations(), [note]);
  assert.deepEqual(await repository.context(), context);
  assert.deepEqual(await repository.listSessions(), [session]);
  assert.deepEqual(await repository.rankHistory(), doc.rank_history);
});

test("rank storage preserves legacy records, distinct queues at one instant and long histories", async (t) => {
  const { repository } = storage(t);
  const old = { tier: "DIAMOND", observed_at: "2026-01-09T12:00:00Z" };
  await repository.setMeta("rank_history", [old]);
  const flat = {
    observed_at: "2026-10-29T12:00:00Z",
    queueType: "RANKED_SOLO_5x5",
    tier: "GOLD",
    rank: "I",
    leaguePoints: 55,
  };
  const flex = { ...flat, queueType: "RANKED_FLEX_SR", leaguePoints: 17 };
  const doc = await document();
  const opaque = { data: "Formato histórico sin fecha" };
  doc.rank_history = [flat, flex, opaque];
  await Promise.all([
    repository.importDocument(doc),
    repository.saveRankObservation(flat),
  ]);
  await repository.importDocument(doc);
  for (let index = 0; index < 205; index++) {
    await repository.saveRankObservation({
      ...flat,
      observed_at: new Date(Date.UTC(2026, 9, 30, 0, index)).toISOString(),
    });
  }
  const history = await repository.rankHistory();
  assert.equal(history.length, 209);
  assert.deepEqual(history[0], opaque);
  assert.deepEqual(history[1], old);
  assert.deepEqual(
    history
      .filter((observation) => observation.observed_at === flat.observed_at)
      .map(({ queueType, leaguePoints }) => [queueType, leaguePoints])
      .sort(),
    [
      ["RANKED_FLEX_SR", 17],
      ["RANKED_SOLO_5x5", 55],
    ],
  );
});

test("the first import persists the supplied coaching context without requiring notes or sessions", async (t) => {
  const { repository } = storage(t),
    doc = await document();
  doc.context = defaultContext(player);
  doc.context.active_goals = [
    {
      id: "first-focus",
      status: "active",
      focus: "Proteger la ventaja",
      review_after_games: 5,
    },
  ];
  await repository.importDocument(doc);
  assert.deepEqual(await repository.context(), doc.context);
});

test("duplicate entries inside one document produce one persisted match", async (t) => {
  const { repository } = storage(t),
    original = await match();
  const latest = structuredClone(original);
  latest.gold = 45678;
  const doc = parseDocument({
    schema_version: 3,
    player,
    matches: [original, latest],
  });
  assert.equal(doc.matches.length, 1);
  assert.equal((await repository.importDocument(doc)).imported, 1);
  assert.equal((await repository.match(original.match_id))!.gold, 45678);
  assert.equal((await repository.listMatches()).length, 1);
});

test("a compact reimport preserves the existing timeline and derived summary", async (t) => {
  const { repository } = storage(t),
    doc = await document();
  await repository.importDocument(doc);
  const reduced = parseDocument({
    schema_version: 3,
    player,
    matches: [{ ...(await match()), timeline: null }],
  });
  assert.equal(reduced.matches[0].timeline_available, false);
  await repository.importDocument(reduced);
  const detail = (await repository.match(doc.matches[0].match_id))!;
  assert.deepEqual(detail.timeline, doc.matches[0].timeline);
  assert.equal(detail.timeline_available, true);
  assert.equal(
    detail.metrics.deaths_at_or_after_20,
    doc.matches[0].metrics.deaths_at_or_after_20,
  );
  const summary = (await repository.listMatches())[0];
  assert.equal(summary.timeline_available, true);
  assert.equal(
    summary.metrics.deaths_at_or_after_20,
    doc.matches[0].metrics.deaths_at_or_after_20,
  );
});

test("a Riot ID rename keeps the immutable account and preserves editable coaching context", async (t) => {
  const { repository } = storage(t),
    doc = await document();
  await repository.importDocument(doc);
  const context = defaultContext(player);
  context.active_goals = [
    { id: "goal-1", status: "active", focus: "Conservar ventajas" },
  ];
  await repository.setMeta("context", context);
  const renamed = await document();
  renamed.player.riot_id = "NewName#TEST";
  await repository.importDocument(renamed);
  const current = (await repository.player())!,
    savedContext = (await repository.context())!;
  assert.equal(current.puuid, player.puuid);
  assert.equal(current.riot_id, "NewName#TEST");
  assert.deepEqual(savedContext.active_goals, context.active_goals);
  assert.doesNotThrow(() => validateContext(savedContext, current));
});

test("another account or region is rejected before any R2 write or SQL mutation", async (t) => {
  const { repository, bucket } = storage(t),
    doc = await document();
  await repository.importDocument(doc);
  const baselineWrites = bucket.puts,
    baselinePlayer = await repository.player();
  for (const owner of [
    { ...player, puuid: "different-puuid" },
    { ...player, platform: "na1", regional_routing: "americas" },
  ]) {
    const next = await document();
    next.player = owner;
    await assert.rejects(repository.importDocument(next), /otra cuenta/);
    assert.equal(bucket.puts, baselineWrites);
    assert.deepEqual(await repository.player(), baselinePlayer);
  }
});

test("R2 failure while importing leaves player, context, summary and current detail unchanged", async (t) => {
  const { repository, bucket } = storage(t),
    doc = await document();
  await repository.importDocument(doc);
  const before = await repository.match(doc.matches[0].match_id),
    metadata = await repository.meta("updated_at");
  const next = await document();
  next.matches[0].gold = 123456;
  next.player = { ...player, riot_id: "Renamed#TEST" };
  bucket.failPutAt = bucket.puts + 1;
  await assert.rejects(repository.importDocument(next), /R2 write failure/);
  assert.deepEqual(await repository.match(doc.matches[0].match_id), before);
  assert.deepEqual(await repository.player(), doc.player);
  assert.deepEqual(await repository.meta("updated_at"), metadata);
  assert.equal((await repository.listMatches())[0].gold, before!.gold);
});

test("an R2 failure for a later match cannot replace a previous valid detail", async (t) => {
  const { repository, bucket } = storage(t),
    doc = await document();
  await repository.importDocument(doc);
  const before = await repository.match(doc.matches[0].match_id);
  const next = await document();
  next.matches[0].gold = 123456;
  const second = structuredClone(next.matches[0]);
  second.match_id = "EUW1_222";
  second.timeline = null;
  next.matches.push(second);
  bucket.failPutAt = bucket.puts + 2;
  await assert.rejects(repository.importDocument(next), /R2 write failure/);
  assert.deepEqual(await repository.match(doc.matches[0].match_id), before);
  assert.equal(await repository.match(second.match_id), null);
  assert.equal((await repository.listMatches()).length, 1);
});

test("failed D1 transaction leaves previous content-addressed R2 payload selected and rolls back every SQL change", async (t) => {
  const { repository, db, bucket } = storage(t),
    doc = await document();
  await repository.importDocument(doc);
  const before = await repository.match(doc.matches[0].match_id),
    baselinePlayer = await repository.player();
  const next = await document();
  next.matches[0].gold = 123456;
  next.player = { ...player, riot_id: "Renamed#TEST" };
  const putsBefore = bucket.puts;
  db.failBatchAt = 2;
  await assert.rejects(
    repository.importDocument(next),
    /database batch failure/,
  );
  assert.ok(
    bucket.puts > putsBefore,
    "the new blob was prepared before committing its database pointer",
  );
  assert.deepEqual(await repository.match(doc.matches[0].match_id), before);
  assert.deepEqual(await repository.player(), baselinePlayer);
  assert.equal((await repository.listMatches())[0].gold, before!.gold);
});

test("missing object storage detail returns a recoverable error rather than fabricated data", async (t) => {
  const { repository, bucket } = storage(t),
    doc = await document();
  await repository.importDocument(doc);
  bucket.objects.clear();
  await assert.rejects(repository.match(doc.matches[0].match_id), /Reimporta/);
  assert.equal(await repository.match("EUW1_404"), null);
});

test("refresh creation and lease are singleflight across repository instances", async (t) => {
  const { repository, db, bucket } = storage(t),
    other = new Repository(db.asD1(), bucket.asR2());
  const results = await Promise.all([
    repository.createJob(job("job-a")),
    other.createJob(job("job-b")),
  ]);
  assert.equal(results[0].id, results[1].id);
  const id = results[0].id;
  const leases = await Promise.all([
    repository.leaseJob(id),
    other.leaseJob(id),
  ]);
  assert.equal(leases.filter(Boolean).length, 1);
  assert.equal(await repository.leaseJob(id), false);
  assert.equal((await repository.activeJob())!.status, "processing");
  const current = (await repository.job(id))!;
  current.status = "completed";
  await repository.saveJob(current);
  assert.equal(await repository.activeJob(), null);
  assert.equal(await repository.leaseJob(id), false);
  assert.equal((await repository.createJob(job("job-c"))).id, "job-c");
});

test("a stale refresh lease can be acquired again without duplicating the job", async (t) => {
  const { repository, db } = storage(t);
  await repository.createJob(job("job-a"));
  await repository.leaseJob("job-a");
  db.sqlite
    .prepare("UPDATE refresh_jobs SET lease_until=? WHERE id=?")
    .run(Date.now() - 1, "job-a");
  assert.equal(await repository.leaseJob("job-a"), true);
  assert.equal(
    db.sqlite.prepare("SELECT count(*) AS count FROM refresh_jobs").get()!
      .count,
    1,
  );
});
