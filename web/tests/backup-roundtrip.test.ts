import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { MAX_BACKUP_MATCHES } from "../lib/domain/backup-limits.ts";
import { defaultContext, parseDocument } from "../lib/domain/importer.ts";
import { normalizeRiotMatch } from "../lib/domain/riot-normalizer.ts";
import type { Annotation, MatchDetail, Player } from "../lib/domain/types.ts";
import { exportProfileBackup } from "../lib/server/backup.ts";
import { ChatRepository } from "../lib/server/chat-repository.ts";
import { D1PayloadStore } from "../lib/server/payload-store.ts";
import { ProfilesRepository } from "../lib/server/profiles.ts";
import { Repository } from "../lib/server/repository.ts";
import fixture from "./fixtures/riot-parity.json" with { type: "json" };
import { SQLiteD1 } from "./helpers/storage.ts";

const player: Player = {
  riot_id: "Synthetic#TEST",
  puuid: fixture.puuid,
  platform: "euw1",
  regional_routing: "europe",
};
const observedAt = "2026-10-29T12:00:00Z";
const gameId = (index: number) => `EUW1_${7_000_000 + index}`;

function storage(t: TestContext) {
  const db = new SQLiteD1();
  t.after(() => db.close());
  const payloads = new D1PayloadStore(db.asD1());
  return {
    db,
    payloads,
    repo: new Repository(db.asD1(), payloads),
    chat: new ChatRepository(db.asD1(), payloads),
  };
}

async function history(count: number, after = 0) {
  const raw = await normalizeRiotMatch(fixture.raw_match, null, player);
  return {
    schema_version: 3,
    player,
    matches: Array.from({ length: count }, (_, index) => ({
      ...raw,
      match_id: gameId(after + index),
    })),
  };
}

function note(index: number, id = `note-${index}`): Annotation {
  return {
    id,
    kind: "reflection",
    body: "Revisar la transición.",
    match_id: gameId(index),
    event_id: null,
    goal_id: null,
    timestamp_seconds: 10,
    exercise_applied: null,
    vod_url: null,
    vod_offset_seconds: 0,
    created_at: observedAt,
    updated_at: observedAt,
  };
}

test("one v3 backup restores 1,001 matches and relations from separate valid imports", async (t) => {
  const from = storage(t);
  await from.repo.importDocument(parseDocument(await history(600)));
  await from.repo.importDocument(parseDocument(await history(401, 600)));
  await from.repo.saveAnnotation(note(0));
  await from.repo.saveAnnotation({ ...note(1000), kind: "review" });
  const context = defaultContext(player);
  context.active_goals = [
    { id: "lane", status: "active", focus: "Revisar la línea" },
  ];
  await from.repo.setMeta("context", context);
  await from.repo.saveWorkspace("coach.chatDraft", "¿Cuándo retrocedo?");
  await from.repo.saveRankObservation({
    observed_at: observedAt,
    queueType: "RANKED_SOLO_5x5",
    tier: "GOLD",
    rank: "I",
    leaguePoints: 0,
  });
  await from.chat.createThread({
    id: "thread-synthetic",
    title: "Comparar los dos bloques",
    model: null,
    effort: null,
    match_ids: [gameId(0), gameId(1000)],
    goal_ids: ["lane"],
    created_at: observedAt,
    updated_at: observedAt,
  });
  const response = await exportProfileBackup(from.repo, from.chat);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  const file = await response.text();
  const document = JSON.parse(file);
  assert.equal(JSON.stringify(document), file);
  assert.throws(
    () => parseDocument({ ...document, export_kind: "player_history" }),
    /1000 partidas/,
  );
  const parsed = parseDocument(document);
  assert.equal(parsed.matches.length, 1001);

  const to = storage(t);
  await to.repo.importDocument(parseDocument(await history(1)));
  to.db.failBatchAt = 25;
  await assert.rejects(() => to.repo.importDocument(parsed), /batch failure/);
  assert.equal((await to.repo.listMatches()).length, 1);
  assert.equal(await to.repo.match(gameId(1000)), null);
  assert.equal(await to.chat.thread("thread-synthetic"), null);
  assert.equal((await to.repo.importDocument(parsed)).imported, 1000);
  const singleMatch = t.mock.method(to.repo, "match");
  assert.equal((await to.repo.importDocument(parsed)).imported, 0);
  assert.equal(singleMatch.mock.callCount(), 0);
  assert.deepEqual(
    (await to.repo.listAnnotations()).map((entry) => entry.match_id).sort(),
    [gameId(0), gameId(1000)],
  );
  assert.deepEqual((await to.chat.thread("thread-synthetic"))?.match_ids, [
    gameId(0),
    gameId(1000),
  ]);
  assert.equal((await to.repo.rankHistory())[0].leaguePoints, 0);
  assert.equal(
    (await to.repo.listMatches()).find(
      (match) => match.match_id === gameId(1000),
    )?.review_status,
    "reviewed",
  );
  assert.equal(
    (await to.repo.workspace())["coach.chatDraft"],
    "¿Cuándo retrocedo?",
  );

  const fresh = storage(t);
  const profiles = new ProfilesRepository(fresh.db.asD1(), fresh.payloads);
  const created = await profiles.create({
    label: "Copia",
    role: "BOTTOM",
    document,
  });
  const repo = new Repository(fresh.db.asD1(), fresh.payloads, created.id);
  assert.equal((await repo.listMatches()).length, 1001);
  assert.equal((await repo.context())?.active_goals[0]?.id, "lane");
});

test("a full backup merges coaching records without replacing existing edits", async (t) => {
  const { repo } = storage(t);
  const base = await history(0);
  await repo.importDocument(parseDocument(base));
  const previous = defaultContext(player);
  previous.active_goals = [
    { id: "keep", status: "active", focus: "Conservar" },
  ];
  previous.hypotheses = [{ id: "shared", finding: "Editado en destino" }];
  await repo.setMeta("context", previous);
  const context = defaultContext(player);
  context.active_goals = [{ id: "new", status: "active", focus: "Restaurar" }];
  context.hypotheses = [
    { id: "shared", finding: "Versión anterior" },
    { id: "new-hypothesis" },
  ];
  context.coaching_history = [{ id: "history" }];
  context.player_feedback = [{ id: "feedback" }];

  await repo.importDocument(
    parseDocument({
      ...base,
      export_kind: "full_analysis",
      coaching_context: context,
    }),
  );
  const restored = await repo.context();
  assert.deepEqual(
    restored?.active_goals.map((goal) => goal.id),
    ["keep", "new"],
  );
  assert.deepEqual(restored?.hypotheses, [
    ...previous.hypotheses,
    { id: "new-hypothesis" },
  ]);
  assert.deepEqual(restored?.coaching_history, context.coaching_history);
  assert.deepEqual(restored?.player_feedback, context.player_feedback);
});

test("full backup refuses histories that exceed the supported count before loading payloads", async (t) => {
  const { db, repo, chat } = storage(t);
  await repo.importDocument(parseDocument(await history(0)));
  const insert = db.sqlite.prepare(
    "INSERT INTO matches(profile_id,id,payload_key,summary,start_time,champion,role,patch,updated_at) VALUES(?,?,?,?,?,?,?,?,?)",
  );
  for (let index = 0; index <= MAX_BACKUP_MATCHES; index++)
    insert.run(
      repo.profileId,
      gameId(index),
      "missing-payload",
      "{}",
      index,
      "Ashe",
      "BOTTOM",
      "16.20",
      observedAt,
    );
  await assert.rejects(exportProfileBackup(repo, chat), {
    status: 413,
    message: /1500 partidas/,
  });
});

test("oversized UTF-8 bytes and transaction counts reject the complete export", async (t) => {
  const { repo, chat } = storage(t);
  await repo.importDocument(parseDocument(await history(1)));
  const large = t.mock.method(repo, "backupMatches", async () => [
    { diagnostic: "é".repeat(13 * 1024 * 1024) } as unknown as MatchDetail,
  ]);
  await assert.rejects(exportProfileBackup(repo, chat), {
    status: 413,
    message: /25 MiB/,
  });
  large.mock.restore();
  t.mock.method(repo, "listAnnotations", async () =>
    Array.from({ length: 5_000 }, (_, index) => note(0, `note-${index}`)),
  );
  await assert.rejects(exportProfileBackup(repo, chat), {
    status: 413,
    message: /registros restaurables/,
  });
});

test("export refuses a backup containing a stale relationship that cannot be restored", async (t) => {
  const { repo, chat } = storage(t);
  await repo.importDocument(parseDocument(await history(1)));
  const context = defaultContext(player);
  context.active_goals = [
    { id: "removed", status: "active", focus: "Revisar línea" },
  ];
  await repo.setMeta("context", context);
  await repo.saveAnnotation({ ...note(0), goal_id: "removed" });
  await repo.saveContextRecord(defaultContext(player));
  await assert.rejects(exportProfileBackup(repo, chat), /objetivo inexistente/);
  assert.equal((await repo.listAnnotations())[0].goal_id, "removed");
});
