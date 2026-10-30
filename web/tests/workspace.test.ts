import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { WorkspaceStore } from "../lib/client/workspace-store.ts";
import {
  workspaceEntrySchema,
  workspaceSchema,
} from "../lib/domain/workspace.ts";
import { parseDocument, defaultContext } from "../lib/domain/importer.ts";
import { Repository } from "../lib/server/repository.ts";
import { ProfilesRepository } from "../lib/server/profiles.ts";
import { riotKey, keyStatus } from "../lib/server/riot-credentials.ts";
import { MemoryR2, SQLiteD1 } from "./helpers/storage.ts";

test("workspace edits wait for in-flight writes and retain the latest value", async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const written: unknown[] = [];
  const store = new WorkspaceStore({}, async (key, value) => {
    written.push([key, value]);
    if (written.length === 1) await gate;
  });
  store.set("coach.chatDraft", "Primera pregunta");
  const first = store.flush();
  await Promise.resolve();
  store.set("coach.chatDraft", "Pregunta ampliada");
  store.set("coach.manualResponse", "Conclusiones privadas");
  const second = store.flush();
  assert.equal(store.status, "saving");
  release();
  await Promise.all([first, second]);
  assert.deepEqual(written, [
    ["coach.chatDraft", "Primera pregunta"],
    ["coach.chatDraft", "Pregunta ampliada"],
    ["coach.manualResponse", "Conclusiones privadas"],
  ]);
  assert.equal(store.status, "saved");
});

test("a failed save can be retried without losing newer edits or resending successful fields", async () => {
  let fails = true;
  const written: unknown[] = [];
  const store = new WorkspaceStore({}, async (key, value) => {
    if (key === "coach.chatDraft" && fails) throw new Error("Offline");
    written.push([key, value]);
  });
  store.set("coach.chatDraft", "Borrador pendiente");
  store.set("coach.manualTitle", "Título conservado");
  await assert.rejects(store.flush(), /Reintenta/);
  assert.equal(store.status, "error");
  assert.equal(store.get("coach.chatDraft"), "Borrador pendiente");
  fails = false;
  store.set("coach.chatDraft", "Borrador corregido");
  await store.flush();
  assert.deepEqual(written, [
    ["coach.manualTitle", "Título conservado"],
    ["coach.chatDraft", "Borrador corregido"],
  ]);
  assert.equal(store.status, "saved");
});

test("workspace validation rejects credentials, invalid preferences and oversized drafts", () => {
  for (const value of [
    { key: "RIOT_API_KEY", value: "private" },
    { key: "coach.mode", value: "unknown" },
    { key: "coach.chatDraft" },
    { key: "coach.chatDraft", value: "x".repeat(20001) },
  ])
    assert.equal(workspaceEntrySchema.safeParse(value).success, false);
  assert.equal(
    workspaceSchema.safeParse({
      "coach.chatDraft": "Una pregunta",
      "goals.showArchived": true,
    }).success,
    true,
  );
});

test("workspace and account preference survive repository recreation and portable backup import", async (t) => {
  const db = new SQLiteD1(),
    bucket = new MemoryR2();
  t.after(() => db.close());
  const main = new Repository(db.asD1(), bucket.asR2());
  const player = {
    riot_id: "Main#TEST",
    puuid: "main",
    platform: "euw1",
    regional_routing: "europe",
  };
  const mid = { ...player, riot_id: "Mid#TEST", puuid: "mid-player" };
  await main.importDocument(
    parseDocument({
      schema_version: 3,
      player,
      matches: [],
      coaching_context: defaultContext(player),
    }),
  );
  const profiles = new ProfilesRepository(db.asD1(), bucket.asR2());
  const profile = await profiles.create({
    label: "Mid",
    role: "MIDDLE",
    document: {
      schema_version: 3,
      player: mid,
      matches: [],
      coaching_context: defaultContext(mid, "MIDDLE"),
    },
  });
  const middle = new Repository(db.asD1(), bucket.asR2(), profile.id);
  await main.saveWorkspace("coach.chatDraft", "Pregunta principal");
  await middle.saveWorkspace("coach.chatDraft", "Pregunta mid");
  await middle.saveWorkspace("forms.drafts", {
    "note:EUW1_1:new": { body: "Reflexión mid" },
  });
  await profiles.select(profile.id);
  assert.equal(
    await new ProfilesRepository(db.asD1(), bucket.asR2()).preferred(),
    profile.id,
  );
  assert.equal(
    (await new Repository(db.asD1(), bucket.asR2()).workspace())[
      "coach.chatDraft"
    ],
    "Pregunta principal",
  );
  const copy = parseDocument({
    schema_version: 3,
    player: mid,
    matches: [],
    coaching_context: await middle.context(),
    web_workspace: await middle.workspace(),
  });
  const restoredDb = new SQLiteD1(),
    restoredBucket = new MemoryR2();
  t.after(() => restoredDb.close());
  const restored = new Repository(restoredDb.asD1(), restoredBucket.asR2());
  await restored.importDocument(copy);
  assert.deepEqual(await restored.workspace(), await middle.workspace());
  await restored.saveWorkspace("coach.chatDraft", "Corrección local");
  await restored.importDocument(copy);
  assert.equal(
    (await restored.workspace())["coach.chatDraft"],
    "Corrección local",
  );
});

test("the personal credential comes only from server configuration and its status never includes the key", () => {
  const key = ["RGAPI", "a".repeat(32)].join("-");
  assert.equal(riotKey(` ${key}\n`), key);
  assert.deepEqual(keyStatus(key), { riot_key_configured: true });
  assert.deepEqual(keyStatus(undefined), { riot_key_configured: false });
  assert.throws(() => riotKey(undefined), /Falta RIOT_API_KEY/);
  assert.throws(() => riotKey("not-a-key"), /formato válido/);
  const cleanup = readFileSync(
    new URL("../drizzle/0003_personal_key_configuration.sql", import.meta.url),
    "utf8",
  );
  const db = new SQLiteD1();
  try {
    db.sqlite
      .prepare(
        "INSERT INTO app_meta(profile_id,key,value,updated_at) VALUES('global','riot_key','encrypted-old-key','now')",
      )
      .run();
    db.sqlite
      .prepare(
        "INSERT INTO app_meta(profile_id,key,value,updated_at) VALUES('default','context','private-context','now')",
      )
      .run();
    db.sqlite.exec(cleanup);
    assert.equal(
      db.sqlite
        .prepare("SELECT count(*) AS n FROM app_meta WHERE key='riot_key'")
        .get()?.n,
      0,
    );
    assert.equal(
      db.sqlite.prepare("SELECT value FROM app_meta WHERE key='context'").get()
        ?.value,
      "private-context",
    );
  } finally {
    db.close();
  }
});

test("local replay configuration accepts loopback ports and rejects destinations that could receive device credentials", async () => {
  const { companionUrlSchema } = await import("../lib/domain/companion.ts");
  assert.equal(
    companionUrlSchema.parse("http://localhost:9000/"),
    "http://localhost:9000",
  );
  for (const url of [
    "https://external.example:9000",
    "http://localhost:9000/path",
    "http://user:pass@localhost:9000",
    "http://localhost:9000?next=external",
  ])
    assert.equal(companionUrlSchema.safeParse(url).success, false);
});

test("an upstream network block is distinguished from an unauthorized personal key", async () => {
  const { RiotGateway } = await import("../lib/server/riot.ts");
  const gateway = new RiotGateway("synthetic", {
    fetcher: async () =>
      Response.json(
        {
          detail:
            "The site owner has blocked access based on your browser's signature.",
        },
        { status: 403 },
      ),
  });
  await assert.rejects(
    gateway.resolveAccount("Synthetic#TEST", "euw1"),
    (error: unknown) =>
      error instanceof Error &&
      "status" in error &&
      error.status === 502 &&
      error.message.includes("bloqueado"),
  );
});
