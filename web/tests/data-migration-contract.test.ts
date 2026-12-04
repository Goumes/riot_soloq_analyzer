import assert from "node:assert/strict";
import test from "node:test";
import type { ChatMessage, ChatThread } from "../lib/domain/chat.ts";
import {
  defaultContext,
  parseDocument,
  summarizeMatch,
} from "../lib/domain/importer.ts";
import { normalizeRiotMatch } from "../lib/domain/riot-normalizer.ts";
import type { Annotation, Player } from "../lib/domain/types.ts";
import { ChatRepository } from "../lib/server/chat-repository.ts";
import { ProfilesRepository } from "../lib/server/profiles.ts";
import { Repository, type StoredJob } from "../lib/server/repository.ts";
import fixture from "./fixtures/riot-parity.json" with { type: "json" };
import { MemoryR2, SQLiteD1 } from "./helpers/storage.ts";

test("migrating a 0003 database preserves profile, rank and legacy evidence references", async (t) => {
  const player: Player = {
    riot_id: "Synthetic#TEST",
    puuid: fixture.puuid,
    previous_puuids: ["previous-synthetic-puuid"],
    platform: "euw1",
    regional_routing: "europe",
  };
  const context = defaultContext(player);
  const stamp = "2026-10-30T12:00:00Z";
  const rawMatch = await normalizeRiotMatch(
    fixture.raw_match,
    fixture.raw_timeline,
    player,
  );
  const [match] = parseDocument({
    schema_version: 3,
    player,
    matches: [rawMatch],
  }).matches;
  const { match_id } = match;
  const event = match.timeline?.events.find(
    ({ event_id }) =>
      event_id === fixture.expected.event_ids["CHAMPION_KILL:600.0"],
  );
  assert.ok(event);

  const note: Annotation = {
    id: "legacy-note",
    match_id,
    event_id: event.event_id,
    goal_id: null,
    timestamp_seconds: event.timestamp_seconds,
    kind: "reflection",
    body: "Revisar la decisión",
    exercise_applied: null,
    vod_url: null,
    vod_offset_seconds: 0,
    created_at: stamp,
    updated_at: stamp,
  };
  const solo = {
    observed_at: stamp,
    queueType: "RANKED_SOLO_5x5",
    tier: "GOLD",
    rank: "I",
    leaguePoints: 0,
    wins: 9,
    losses: 6,
  };
  const flex = { ...solo, queueType: "RANKED_FLEX_SR", leaguePoints: 32 };
  const thread: ChatThread = {
    id: "legacy-thread",
    title: "Revisar la partida",
    model: null,
    effort: null,
    match_ids: [match_id],
    goal_ids: [],
    created_at: stamp,
    updated_at: stamp,
  };
  const message = {
    id: "legacy-message",
    thread_id: thread.id,
    role: "assistant",
    client_request_id: "legacy-request",
    run_id: "legacy-run",
    context_snapshot_id: "legacy-snapshot",
    content: "Volver al evento",
    status: "completed",
    created_at: stamp,
    updated_at: stamp,
  } satisfies ChatMessage;
  const snapshot = {
    match_id,
    event_id: event.event_id,
    annotation_id: note.id,
  };
  const matchKey = `profiles/default/matches/${match_id}/${"a".repeat(24)}.json`;
  const snapshotKey = "profiles/default/coach/context/legacy-snapshot.json";
  const legacyObjects = new MemoryR2();
  await legacyObjects.put(matchKey, JSON.stringify(match));
  await legacyObjects.put(snapshotKey, JSON.stringify(snapshot));
  const summary = summarizeMatch(match);

  const db = new SQLiteD1({
    before: "0004_private_web.sql",
    insert(sqlite) {
      sqlite
        .prepare(
          "UPDATE profiles SET label=?,puuid=?,platform=? WHERE id='default'",
        )
        .run(player.riot_id, player.puuid, player.platform);
      const meta = sqlite.prepare(
        "INSERT INTO app_meta(profile_id,key,value,updated_at) VALUES('default',?,?,?)",
      );
      meta.run("player", JSON.stringify(player), stamp);
      meta.run("context", JSON.stringify(context), stamp);
      meta.run("rank_history", JSON.stringify([solo]), stamp);
      meta.run("rank-snapshot:legacy-flex", JSON.stringify(flex), stamp);
      sqlite
        .prepare(
          "INSERT INTO matches(profile_id,id,payload_key,summary,start_time,champion,role,patch,review_status,updated_at) VALUES('default',?,?,?,?,?,?,?,'reviewed',?)",
        )
        .run(
          match_id,
          matchKey,
          JSON.stringify(summary),
          match.game_start_timestamp,
          match.champion,
          match.role,
          match.patch,
          stamp,
        );
      sqlite
        .prepare(
          "INSERT INTO annotations(profile_id,id,match_id,payload,created_at,updated_at) VALUES('default',?,?,?,?,?)",
        )
        .run(note.id, match_id, JSON.stringify(note), stamp, stamp);
      sqlite
        .prepare(
          "INSERT INTO chat_threads(profile_id,id,payload,created_at,updated_at) VALUES('default',?,?,?,?)",
        )
        .run(thread.id, JSON.stringify(thread), stamp, stamp);
      sqlite
        .prepare(
          "INSERT INTO chat_messages(profile_id,id,thread_id,role,request_id,run_id,payload,created_at) VALUES('default',?,?,?,?,?,?,?)",
        )
        .run(
          message.id,
          thread.id,
          message.role,
          message.client_request_id,
          message.run_id,
          JSON.stringify(message),
          stamp,
        );
      sqlite
        .prepare(
          "INSERT INTO chat_snapshots(profile_id,id,thread_id,run_id,payload_key,created_at) VALUES('default',?,?,?,?,?)",
        )
        .run(
          message.context_snapshot_id,
          thread.id,
          message.run_id,
          snapshotKey,
          stamp,
        );
    },
  });
  t.after(() => db.close());

  const bucket = legacyObjects.asR2();
  const profiles = new ProfilesRepository(db.asD1(), bucket);
  const profileId = await profiles.requireOwned("default");
  assert.deepEqual(
    (await profiles.list()).map(({ id, label, player }) => ({
      id,
      label,
      player,
    })),
    [{ id: profileId, label: player.riot_id, player }],
  );
  const repo = new Repository(db.asD1(), bucket, profileId);
  const chat = new ChatRepository(db.asD1(), bucket, profileId);

  assert.deepEqual(await repo.context(), context);
  assert.deepEqual(await repo.rankHistory(), [solo, flex]);
  assert.deepEqual(await repo.listMatches(), [
    { ...summary, review_status: "reviewed", evidence_version: "a".repeat(24) },
  ]);
  const savedNote = await repo.annotation(note.id);
  assert.deepEqual(savedNote, note);
  const savedMatch = await repo.match(savedNote.match_id);
  assert.deepEqual(savedMatch, match);
  assert.deepEqual(
    savedMatch?.timeline?.events.find(
      ({ event_id }) => event_id === savedNote.event_id,
    ),
    event,
  );
  const savedMessage = (await chat.messages(thread.id))[0];
  assert.deepEqual(savedMessage, message);
  assert.deepEqual(
    await chat.snapshot(savedMessage.context_snapshot_id),
    snapshot,
  );
  assert.deepEqual(db.sqlite.prepare("PRAGMA foreign_key_check").all(), []);
});

test("the ingestion revision migration keeps a partially processed refresh resumable", async (t) => {
  const pending = {
    id: "legacy-refresh",
    status: "pending",
    player: {
      riot_id: "Synthetic#TEST",
      puuid: fixture.puuid,
      platform: "euw1",
      regional_routing: "europe",
    },
    ids: ["EUW1_1", "EUW1_2"],
    cursor: 1,
    total: 2,
    processed: 1,
    added: 1,
    skipped: 0,
    errors: [],
    remaining: 1,
    created_at: "2026-10-30T12:00:00Z",
    updated_at: "2026-10-30T12:01:00Z",
  } satisfies StoredJob;
  const db = new SQLiteD1({
    before: "0005_ingestion_revision.sql",
    insert(sqlite) {
      sqlite
        .prepare(
          "INSERT INTO refresh_jobs(profile_id,id,status,payload,updated_at,lease_until) VALUES('default',?,'pending',?,?,0)",
        )
        .run(pending.id, JSON.stringify(pending), pending.updated_at);
    },
  });
  t.after(() => db.close());

  const repo = new Repository(db.asD1(), new MemoryR2());
  assert.equal(
    db.sqlite
      .prepare("SELECT ingestion_revision FROM profiles WHERE id='default'")
      .get()?.ingestion_revision,
    0,
  );
  assert.deepEqual(await repo.activeJob(), pending);
  assert.notEqual(await repo.acquireLease(pending.id), false);
  assert.deepEqual(await repo.job(pending.id), {
    ...pending,
    status: "processing",
  });
});
