import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { defaultContext, parseDocument } from "../lib/domain/importer.ts";
import { normalizeRiotMatch } from "../lib/domain/riot-normalizer.ts";
import { Repository } from "../lib/server/repository.ts";
import { ProfilesRepository } from "../lib/server/profiles.ts";
import { synchronizeRiotIdentity } from "../lib/server/riot-identity.ts";
import { MemoryR2, SQLiteD1 } from "./helpers/storage.ts";

const fixture = JSON.parse(
  readFileSync(new URL("./fixtures/riot-parity.json", import.meta.url), "utf8"),
);
const player = {
  riot_id: "Main#TEST",
  puuid: "player-1",
  platform: "euw1",
  regional_routing: "europe",
};
async function setup(t: { after(fn: () => void): void }) {
  const db = new SQLiteD1(),
    bucket = new MemoryR2();
  t.after(() => db.close());
  const repo = new Repository(db.asD1(), bucket.asR2());
  const document = {
    schema_version: 3,
    player,
    matches: [
      await normalizeRiotMatch(fixture.raw_match, fixture.raw_timeline, player),
    ],
    coaching_context: defaultContext(player),
  };
  await repo.importDocument(parseDocument(document));
  const raw = structuredClone(fixture.raw_match);
  raw.info.participants.find(
    (value: { puuid: string }) => value.puuid === player.puuid,
  ).puuid = "personal-player";
  let requests = 0;
  const client = {
    resolveAccount: async () => {
      requests++;
      return { ...player, puuid: "personal-player" };
    },
    detail: async () => raw,
  };
  return { db, bucket, repo, document, client, requests: () => requests };
}

test("a new key rebinds the same historical participant atomically without rewriting any match or coaching context", async (t) => {
  const { db, repo, document, client, requests } = await setup(t);
  const matches = await repo.listMatches(),
    before = await repo.match(matches[0].match_id),
    context = await repo.context();
  await repo.saveWorkspace("coach.chatDraft", "Pregunta conservada");
  await synchronizeRiotIdentity(repo, client, "personal-key-fixture");
  assert.equal((await repo.player())?.puuid, "personal-player");
  assert.deepEqual((await repo.player())?.previous_puuids, [player.puuid]);
  assert.equal(
    db.sqlite.prepare("SELECT puuid FROM profiles WHERE id='default'").get()
      ?.puuid,
    "personal-player",
  );
  assert.deepEqual(await repo.match(matches[0].match_id), before);
  assert.deepEqual(await repo.context(), context);
  assert.equal(
    (await repo.workspace())["coach.chatDraft"],
    "Pregunta conservada",
  );
  await synchronizeRiotIdentity(repo, client, "personal-key-fixture");
  assert.equal(requests(), 1);
  // A backup made before the key transition remains importable without reverting identity.
  await repo.importDocument(parseDocument(document));
  assert.equal((await repo.player())?.puuid, "personal-player");
  assert.deepEqual((await repo.player())?.previous_puuids, [player.puuid]);
  const profiles = new ProfilesRepository(db.asD1(), new MemoryR2().asR2());
  await assert.rejects(
    profiles.create({ label: "Duplicada", role: "BOTTOM", document }),
    /ya tiene un perfil/,
  );
});

test("a reused Riot ID or failed transaction never changes the player, fingerprint, context or stored matches", async (t) => {
  const { db, repo, client } = await setup(t);
  const playerBefore = await repo.player(),
    contextBefore = await repo.context(),
    matchesBefore = await repo.listMatches();
  const wrong = {
    ...client,
    resolveAccount: async () => ({ ...player, puuid: "someone-else" }),
  };
  await assert.rejects(
    synchronizeRiotIdentity(repo, wrong, "wrong-account-key"),
    /no corresponde/,
  );
  assert.deepEqual(await repo.player(), playerBefore);
  assert.equal(await repo.meta("riot_identity_key_hash"), null);
  db.failBatchAt = 1;
  await assert.rejects(
    synchronizeRiotIdentity(repo, client, "personal-key-fixture"),
    /Injected/,
  );
  assert.deepEqual(await repo.player(), playerBefore);
  assert.deepEqual(await repo.context(), contextBefore);
  assert.deepEqual(await repo.listMatches(), matchesBefore);
  assert.equal(
    db.sqlite.prepare("SELECT puuid FROM profiles WHERE id='default'").get()
      ?.puuid,
    player.puuid,
  );
  assert.equal(await repo.meta("riot_identity_key_hash"), null);
});

test("a rank-only profile cannot be rebound to a new PUUID solely by its Riot ID", async (t) => {
  const db = new SQLiteD1(),
    bucket = new MemoryR2();
  t.after(() => db.close());
  const repo = new Repository(db.asD1(), bucket.asR2());
  const history = [{ observed_at: "2026-10-29T12:00:00Z", tier: "DIAMOND" }];
  await repo.importDocument(
    parseDocument({
      schema_version: 3,
      player,
      matches: [],
      rank_history: history,
    }),
  );
  const response = { ...player, puuid: "another-player" };
  const client = {
    resolveAccount: async () => response,
    detail: async () => {
      throw new Error("No hay partida para verificar.");
    },
  };
  await assert.rejects(
    synchronizeRiotIdentity(repo, client, "changed-key"),
    /comprobar el cambio de identificador/,
  );
  assert.equal((await repo.player())?.puuid, player.puuid);
  assert.deepEqual(await repo.rankHistory(), history);
  assert.equal(await repo.meta("riot_identity_key_hash"), null);
});
