import assert from "node:assert/strict";
import test from "node:test";
import { generateKeyPair, SignJWT } from "jose";
import {
  requireWebOrigin,
  requireWorkspaceOwner,
} from "../lib/server/identity.ts";
import { ProfilesRepository } from "../lib/server/profiles.ts";
import { D1PayloadStore } from "../lib/server/payload-store.ts";
import { Repository } from "../lib/server/repository.ts";
import { HttpError } from "../lib/server/http.ts";
import { SQLiteD1 } from "./helpers/storage.ts";

const team = "https://example.cloudflareaccess.com";
const audience = "a".repeat(64);
const url = "https://soloq.example.workers.dev/api/bootstrap";
const settings = { team, audience };
const claims = { type: "app", email: "fixture@example.test" };
const check = async () => {
  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const jwt = (
    subject: string,
    changes: {
      issuer?: string;
      audience?: string;
      expires?: string;
      type?: string;
    } = {},
    key = privateKey,
  ) =>
    new SignJWT({ ...claims, type: changes.type ?? claims.type })
      .setProtectedHeader({ alg: "RS256" })
      .setIssuedAt()
      .setIssuer(changes.issuer ?? team)
      .setAudience(changes.audience ?? audience)
      .setSubject(subject)
      .setExpirationTime(changes.expires ?? "5m")
      .sign(key);
  const owner = (token?: string, selectedUrl = url) =>
    requireWorkspaceOwner(
      new Request(selectedUrl, {
        headers: token
          ? { "Cf-Access-Jwt-Assertion": token }
          : { "Cf-Access-Authenticated-User-Email": claims.email },
      }),
      { ...settings, local: "1" },
      () => async () => publicKey,
    );
  return { owner, jwt };
};

test("hosted requests require a signed user token for this issuer and audience", async () => {
  const { owner, jwt } = await check();
  const status = (code: number) => (error: unknown) =>
    error instanceof HttpError && error.status === code;
  await assert.rejects(owner(), status(401));
  await assert.rejects(owner("arbitrary.header.value"), status(401));
  const { privateKey: foreign } = await generateKeyPair("RS256");
  await assert.rejects(owner(await jwt("alice", {}, foreign)), status(401));
  await assert.rejects(
    owner(
      await jwt("alice", { issuer: "https://foreign.cloudflareaccess.com" }),
    ),
    status(401),
  );
  await assert.rejects(
    owner(await jwt("alice", { audience: "b".repeat(64) })),
    status(401),
  );
  await assert.rejects(
    owner(await jwt("alice", { expires: "1 second ago" })),
    status(401),
  );
  await assert.rejects(owner(await jwt("alice", { type: "org" })), status(401));
  await assert.rejects(owner(await jwt("")), status(401));
  const a = await owner(await jwt("alice"));
  assert.equal(a.hosted, true);
  assert.equal((await owner(await jwt("alice"))).id, a.id);
  assert.notEqual((await owner(await jwt("bob"))).id, a.id);
  assert.doesNotMatch(JSON.stringify(a), /fixture@example|alice/);
  await assert.rejects(
    requireWorkspaceOwner(new Request(url), { local: "1" }),
    status(503),
  );
  await assert.rejects(
    owner(undefined, "http://soloq.example.workers.dev/api/bootstrap"),
    status(503),
  );
  assert.equal(
    (await owner(undefined, "http://127.0.0.1/api/bootstrap")).id,
    "local",
  );
});

test("authenticated browser writes require the app's own origin", () => {
  requireWebOrigin(new Request(url));
  for (const origin of [undefined, "null", "https://elsewhere.example.test"]) {
    assert.throws(
      () =>
        requireWebOrigin(
          new Request(url, {
            method: "POST",
            headers: origin ? { Origin: origin } : {},
          }),
        ),
      (error: unknown) => error instanceof HttpError && error.status === 403,
    );
  }
  requireWebOrigin(
    new Request(url, {
      method: "PATCH",
      headers: { Origin: new URL(url).origin },
    }),
  );
});

test("one access account resumes saved state across devices while another cannot select it", async (t) => {
  const { owner, jwt } = await check();
  const alice = await owner(await jwt("alice"));
  const aliceMobile = await owner(await jwt("alice"));
  const bob = await owner(await jwt("bob"));
  const db = new SQLiteD1();
  t.after(() => db.close());
  const payloads = new D1PayloadStore(db.asD1());
  const desktop = new ProfilesRepository(db.asD1(), payloads, alice),
    mobile = new ProfilesRepository(db.asD1(), payloads, aliceMobile),
    other = new ProfilesRepository(db.asD1(), payloads, bob);
  const document = {
    schema_version: 3,
    player: {
      riot_id: "Shared#TEST",
      puuid: "shared-riot-player",
      platform: "euw1",
      regional_routing: "europe",
    },
    matches: [],
    static_data: { catalog: { version: "alice-private" } },
  };
  const created = await desktop.create({
    label: "Plan de Alice",
    role: "BOTTOM",
    document,
  });
  await desktop.select(created.id);
  const fromDesktop = new Repository(db.asD1(), payloads, created.id, alice.id);
  await fromDesktop.saveWorkspace("coach.chatDraft", "Mi pregunta privada");
  assert.equal(await mobile.preferred(), created.id);
  const fromMobile = new Repository(
    db.asD1(),
    payloads,
    await mobile.requireOwned(created.id),
    aliceMobile.id,
  );
  assert.equal(
    (await fromMobile.workspace())["coach.chatDraft"],
    "Mi pregunta privada",
  );
  assert.equal((await mobile.list())[0].label, "Plan de Alice");
  assert.deepEqual(await other.list(), []);
  await assert.rejects(other.requireOwned(created.id), /no está disponible/);
  await assert.rejects(other.select(created.id), /no está disponible/);
  assert.equal(await other.preferred(), bob.homeProfile);
  const separate = await other.create({
    label: "Plan de Bob",
    role: "BOTTOM",
    document: { ...document, static_data: {} },
  });
  const bobRepo = new Repository(db.asD1(), payloads, separate.id, bob.id);
  assert.equal((await bobRepo.workspace())["coach.chatDraft"], undefined);
  assert.deepEqual(await bobRepo.meta("static_data"), {});
  assert.equal((await desktop.list())[0].id, created.id);
});

test("D1 moves private JSON across chunk boundaries and batches reads", async (t) => {
  const db = new SQLiteD1();
  t.after(() => db.close());
  const store = new D1PayloadStore(db.asD1());
  const value = "a".repeat(512 * 1024 - 1) + "🎯";
  await store.put("profiles/alice/evidence", value);
  const [found, missing] = await store.getMany([
    "profiles/alice/evidence",
    "profiles/bob/evidence",
  ]);
  assert.equal(await found?.text(), value);
  assert.equal(missing, null);
  assert.equal(
    db.sqlite.prepare("SELECT count(*) AS total FROM payload_parts").get()
      ?.total,
    2,
  );
});
