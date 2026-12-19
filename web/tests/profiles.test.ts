import { TEST_MODEL, TEST_EFFORT } from "./helpers/coach-models.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { defaultContext, parseDocument } from "../lib/domain/importer.ts";
import { normalizeRiotMatch } from "../lib/domain/riot-normalizer.ts";
import { type ChatThread } from "../lib/domain/chat.ts";
import type { Annotation, Player } from "../lib/domain/types.ts";
import { Repository, type StoredJob } from "../lib/server/repository.ts";
import { callbackProfile, ProfilesRepository } from "../lib/server/profiles.ts";
import { localOwner } from "../lib/server/identity.ts";
import { ChatRepository } from "../lib/server/chat-repository.ts";
import { coachPacket } from "../lib/server/coach.ts";
import { createRefreshService } from "../lib/server/refresh.ts";
import { RiotGateway } from "../lib/server/riot.ts";
import { MemoryR2, SQLiteD1 } from "./helpers/storage.ts";

const fixture = JSON.parse(
  readFileSync(new URL("./fixtures/riot-parity.json", import.meta.url), "utf8"),
);
const primary: Player = {
  riot_id: "Primary#TEST",
  puuid: "player-1",
  platform: "euw1",
  regional_routing: "europe",
};
const mid: Player = { ...primary, riot_id: "Mid#TEST", puuid: "player-4" };
const stamp = "2026-10-30T12:00:00Z";
async function document(
  player = primary,
  role: "BOTTOM" | "MIDDLE" = "BOTTOM",
) {
  return {
    schema_version: 3,
    player,
    matches: [
      await normalizeRiotMatch(
        structuredClone(fixture.raw_match),
        structuredClone(fixture.raw_timeline),
        player,
      ),
    ],
    coaching_context: defaultContext(player, role),
  };
}
async function setup(t: { after(fn: () => void): void }) {
  const db = new SQLiteD1(),
    bucket = new MemoryR2();
  t.after(() => db.close());
  const profiles = new ProfilesRepository(db.asD1(), bucket.asR2());
  const main = new Repository(db.asD1(), bucket.asR2());
  await main.importDocument(parseDocument(await document()));
  const profile = await profiles.create({
    label: "Práctica de mid",
    role: "MIDDLE",
    document: await document(mid, "MIDDLE"),
  });
  const middle = new Repository(db.asD1(), bucket.asR2(), profile.id);
  return { db, bucket, profiles, main, middle, profile };
}
function note(body: string, matchId: string): Annotation {
  return {
    id: "same-note",
    match_id: matchId,
    event_id: null,
    goal_id: null,
    timestamp_seconds: null,
    kind: "reflection",
    body,
    exercise_applied: null,
    vod_url: null,
    vod_offset_seconds: 0,
    created_at: stamp,
    updated_at: stamp,
  };
}
function thread(title: string): ChatThread {
  return {
    id: "same-thread",
    title,
    match_ids: [],
    goal_ids: [],
    model: TEST_MODEL,
    effort: TEST_EFFORT,
    created_at: stamp,
    updated_at: stamp,
  };
}

test("accounts isolate the same match, note, session and goal identifiers while sharing only Riot settings", async (t) => {
  const { main, middle, profiles } = await setup(t);
  const first = (await main.listMatches())[0],
    second = (await middle.listMatches())[0];
  assert.equal(first.match_id, second.match_id);
  assert.equal(first.champion, "Xayah");
  assert.equal(second.champion, "Champion4");
  assert.equal(second.role, "MIDDLE");
  assert.equal((await profiles.list()).length, 2);
  for (const [repo, name] of [
    [main, "principal"],
    [middle, "mid"],
  ] as const) {
    await repo.saveAnnotation(note(name, first.match_id));
    await repo.saveSession({
      id: "same-session",
      title: name,
      body: name,
      match_ids: [first.match_id],
      goal_ids: [],
      created_at: stamp,
    });
    const context = (await repo.context())!;
    context.active_goals = [{ id: "same-goal", focus: name, status: "active" }];
    await repo.saveContextRecord(context);
    await repo.setMeta("rank_history", [{ account: name }]);
  }
  assert.equal((await main.annotation("same-note"))?.body, "principal");
  assert.equal((await middle.annotation("same-note"))?.body, "mid");
  assert.equal((await main.listSessions())[0].title, "principal");
  assert.equal((await middle.listSessions())[0].title, "mid");
  assert.equal((await main.context())?.active_goals[0].focus, "principal");
  assert.equal((await middle.context())?.active_goals[0].focus, "mid");
  await middle.deleteAnnotation("same-note");
  assert.ok(await main.annotation("same-note"));
  assert.equal(await middle.annotation("same-note"), null);
  await main.setMeta("static_data", { catalog: { version: "synthetic" } });
  assert.deepEqual(await middle.meta("static_data"), {});
  await main.extendRiotCooldown(5000);
  await middle.extendRiotCooldown(3000);
  assert.equal(await middle.meta("riot_not_before"), 5000);
  assert.deepEqual(await main.meta("rank_history"), [{ account: "principal" }]);
  assert.deepEqual(await middle.meta("rank_history"), [{ account: "mid" }]);
});

test("coach messages, evidence objects and backups remain bound to their account", async (t) => {
  const { db, bucket, middle } = await setup(t);
  const first = new ChatRepository(db.asD1(), bucket.asR2());
  const second = new ChatRepository(db.asD1(), bucket.asR2(), middle.profileId);
  await first.createThread(thread("Principal"));
  await second.createThread(thread("Mid"));
  const input = {
    content: "Mi pregunta",
    client_request_id: "same-request",
    match_ids: [],
    goal_ids: [],
  };
  const a = await first.beginTurn(thread("Principal"), input, {
    account: "principal",
  });
  const b = await second.beginTurn(thread("Mid"), input, { account: "mid" });
  await first.finish(a.message, "completed", {
    content: "Respuesta principal",
  });
  await second.finish(b.message, "completed", { content: "Respuesta mid" });
  const firstBackup = await first.backup(),
    secondBackup = await second.backup();
  assert.equal(firstBackup.threads[0].title, "Principal");
  assert.equal(secondBackup.threads[0].title, "Mid");
  assert.equal(firstBackup.messages.at(-1)?.content, "Respuesta principal");
  assert.equal(secondBackup.messages.at(-1)?.content, "Respuesta mid");
  assert.deepEqual(secondBackup.snapshots[0].data, { account: "mid" });
  assert.deepEqual(firstBackup.snapshots[0].data, { account: "principal" });
  await first.createThread({
    ...thread("Solo principal"),
    id: "private-primary-thread",
  });
  assert.equal(await second.thread("private-primary-thread"), null);
  const packet = await coachPacket(middle, {});
  assert.deepEqual(packet.selection.match_ids, [
    (await middle.listMatches())[0].match_id,
  ]);
  assert.equal(packet.match_briefs[0].role, "MIDDLE");
  assert.equal(packet.player?.puuid, mid.puuid);
});

test("callbacks resolve the exact assistant turn across owned profiles and reject an ambiguous pair", async (t) => {
  const { db, bucket, middle } = await setup(t);
  const first = new ChatRepository(db.asD1(), bucket.asR2());
  const second = new ChatRepository(db.asD1(), bucket.asR2(), middle.profileId);
  const original = thread("Principal"),
    shared = thread("Mid");
  await first.createThread(original);
  await second.createThread(shared);
  const other = { ...original, id: "another-thread" };
  await first.createThread(other);
  const input = {
    content: "Mi pregunta",
    client_request_id: "callback-request",
    match_ids: [],
    goal_ids: [],
  };
  const a = await first.beginTurn(original, input, {});
  const b = await second.beginTurn(shared, input, {});
  const resolve = (threadId: string, runId: string, owner = localOwner.id) =>
    callbackProfile(db.asD1(), owner, threadId, runId);

  assert.equal(await resolve(original.id, a.message.run_id!), "default");
  assert.equal(await resolve(shared.id, b.message.run_id!), middle.profileId);
  await assert.rejects(resolve(other.id, a.message.run_id!), { status: 404 });
  await assert.rejects(resolve(original.id, "absent-run"), { status: 404 });
  await assert.rejects(resolve(original.id, a.message.run_id!, "other-owner"), {
    status: 404,
  });
  await first.finish(a.message, "completed");
  assert.equal(await resolve(original.id, a.message.run_id!), "default");

  // Model an imported copy of a completed turn alongside a matching active turn.
  db.sqlite
    .prepare(
      "UPDATE chat_messages SET run_id=?,payload=json_set(payload,'$.run_id',?) WHERE profile_id='default' AND id=?",
    )
    .run(b.message.run_id!, b.message.run_id!, a.message.id);
  await assert.rejects(resolve(shared.id, b.message.run_id!), { status: 409 });
  assert.equal(
    (await second.thread(shared.id))?.active_run_id,
    b.message.run_id,
  );
});

test("a duplicate account or a failed new import leaves the profile registry and existing records intact", async (t) => {
  const { db, bucket, profiles, main } = await setup(t);
  const before = await profiles.list(),
    oldMatch = await main.match(fixture.raw_match.metadata.matchId);
  const puts = bucket.puts;
  await assert.rejects(
    profiles.create({
      label: "Duplicada",
      role: "MIDDLE",
      document: await document(),
    }),
    /ya tiene un perfil/,
  );
  assert.equal(bucket.puts, puts);
  const third = await document(
    { ...mid, puuid: "player-5", riot_id: "Other#TEST" },
    "MIDDLE",
  );
  db.failBatchAt = 1;
  await assert.rejects(
    profiles.create({ label: "Fallo", role: "MIDDLE", document: third }),
    /Injected/,
  );
  assert.deepEqual(await profiles.list(), before);
  assert.deepEqual(
    await main.match(fixture.raw_match.metadata.matchId),
    oldMatch,
  );
});

test("renaming a training profile and changing its role is atomic with its private context", async (t) => {
  const { db, profiles, middle, main } = await setup(t);
  await profiles.update(middle.profileId, {
    label: "Solo mid",
    role: "MIDDLE",
  });
  assert.equal(
    (await profiles.list()).find((profile) => profile.id === middle.profileId)
      ?.label,
    "Solo mid",
  );
  const before = await middle.context();
  db.failBatchAt = 1;
  await assert.rejects(
    profiles.update(middle.profileId, { label: "No guardar", role: "TOP" }),
    /Injected/,
  );
  assert.deepEqual(await middle.context(), before);
  assert.equal(
    (await profiles.list()).find((profile) => profile.id === middle.profileId)
      ?.label,
    "Solo mid",
  );
  assert.equal((await main.context())?.player_profile.main_role, "BOTTOM");
});

test("refresh leases are per account and a mid training requests and repairs mid timelines", async (t) => {
  const { main, middle } = await setup(t);
  const matchId = fixture.raw_match.metadata.matchId;
  const match = (await middle.match(matchId))!;
  match.timeline = null;
  await middle.saveMatch(match);
  let timelines = 0;
  const service = createRefreshService({
    synchronizeIdentity: async () => {},
    readKey: async () => "synthetic",
    uuid: () => "same-job",
    gateway: () => ({
      resolveAccount: async () => mid,
      recent: async () => [matchId],
      detail: async () => fixture.raw_match,
      timeline: async () => {
        timelines++;
        return fixture.raw_timeline;
      },
      rank: async () => [],
    }),
  });
  const job = await service.startRefresh(middle, "repair");
  assert.equal(job.total, 1);
  const another = {
    ...job,
    ids: [matchId],
    cursor: 0,
    player: primary,
  } as StoredJob;
  await main.createJob(another);
  assert.equal((await main.activeJob())?.id, "same-job");
  const result = await service.stepRefresh(middle, job.id);
  assert.equal(result.status, "completed");
  assert.equal(timelines, 1);
  assert.equal((await middle.match(matchId))?.timeline_available, true);
  assert.equal((await main.activeJob())?.status, "pending");
});

test("Riot account lookup encodes the Riot ID and preserves platform routing without exposing credentials", async () => {
  let requested = "";
  const gateway = new RiotGateway("synthetic", {
    fetcher: async (input, init) => {
      requested = String(input);
      assert.equal(new Headers(init?.headers).get("X-Riot-Token"), "synthetic");
      return Response.json({
        puuid: "synthetic-identity",
        gameName: "Nombre con espacio",
        tagLine: "TAG",
      });
    },
  });
  const account = await gateway.resolveAccount(
    "Nombre con espacio#TAG",
    "euw1",
  );
  assert.equal(new URL(requested).hostname, "europe.api.riotgames.com");
  assert.match(requested, /Nombre%20con%20espacio\/TAG$/);
  assert.equal(account.riot_id, "Nombre con espacio#TAG");
  assert.equal(account.platform, "euw1");
  await assert.rejects(gateway.resolveAccount("wrong", "euw1"), /Nombre#TAG/);
});

test("the multi-account migration preserves all legacy rows, relationships and object keys in a transaction", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec("PRAGMA foreign_keys=ON");
    for (const filename of [
      "0000_exotic_iceman.sql",
      "0001_integrated_coaching.sql",
    ])
      db.exec(
        readFileSync(
          new URL(`../drizzle/${filename}`, import.meta.url),
          "utf8",
        ),
      );
    db.prepare("INSERT INTO app_meta VALUES(?,?,?)").run(
      "player",
      JSON.stringify(primary),
      stamp,
    );
    db.prepare("INSERT INTO app_meta VALUES(?,?,?)").run(
      "context",
      JSON.stringify(defaultContext(primary)),
      stamp,
    );
    db.prepare("INSERT INTO app_meta VALUES(?,?,?)").run(
      "riot_key",
      JSON.stringify({ cipher: "synthetic" }),
      stamp,
    );
    db.prepare("INSERT INTO matches VALUES(?,?,?,?,?,?,?,?,?)").run(
      "EUW1_1",
      "original-object-key",
      "{}",
      1,
      "Xayah",
      "BOTTOM",
      "16.21",
      "reviewed",
      stamp,
    );
    db.prepare("INSERT INTO annotations VALUES(?,?,?,?,?)").run(
      "note",
      "EUW1_1",
      '{"body":"conservar"}',
      stamp,
      stamp,
    );
    db.prepare("INSERT INTO coach_sessions VALUES(?,?,?)").run(
      "session",
      '{"body":"sesión previa"}',
      stamp,
    );
    db.prepare("INSERT INTO refresh_jobs VALUES(?,?,?,?,?)").run(
      "job",
      "pending",
      "{}",
      stamp,
      12,
    );
    db.prepare("INSERT INTO chat_threads VALUES(?,?,?,?,?,?)").run(
      "thread",
      '{"title":"historia"}',
      "run",
      34,
      stamp,
      stamp,
    );
    db.prepare("INSERT INTO chat_messages VALUES(?,?,?,?,?,?,?)").run(
      "message",
      "thread",
      "assistant",
      "request",
      "run",
      '{"content":"respuesta"}',
      stamp,
    );
    db.prepare("INSERT INTO chat_snapshots VALUES(?,?,?,?,?)").run(
      "snapshot",
      "thread",
      "run",
      "original-snapshot-key",
      stamp,
    );
    db.prepare("INSERT INTO chat_proposals VALUES(?,?,?,?,?)").run(
      "proposal",
      "thread",
      "run",
      '{"focus":"conservar"}',
      stamp,
    );
    const tables = [
      "matches",
      "annotations",
      "coach_sessions",
      "refresh_jobs",
      "chat_threads",
      "chat_messages",
      "chat_snapshots",
      "chat_proposals",
    ];
    const previous = Object.fromEntries(
      tables.map((table) => [
        table,
        db.prepare(`SELECT * FROM ${table}`).all(),
      ]),
    );
    db.exec("BEGIN IMMEDIATE");
    db.exec(
      readFileSync(
        new URL("../drizzle/0002_typical_dragon_lord.sql", import.meta.url),
        "utf8",
      ),
    );
    db.exec("COMMIT");
    for (const table of tables) {
      const rows = db
        .prepare(`SELECT * FROM ${table}`)
        .all()
        .map(({ profile_id, ...row }) => {
          assert.equal(profile_id, "default");
          return row;
        });
      assert.deepEqual(
        rows,
        previous[table].map((row) => ({ ...row })),
      );
    }
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
    assert.equal(
      db.prepare("SELECT profile_id FROM app_meta WHERE key='riot_key'").get()
        ?.profile_id,
      "global",
    );
    assert.equal(
      db.prepare("SELECT puuid FROM profiles WHERE id='default'").get()?.puuid,
      primary.puuid,
    );
  } finally {
    db.close();
  }
});
