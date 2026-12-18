import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { createRiotSyncSession, riotSyncConfiguration } from "../../desktop/riot-sync-session.mjs";
import { authorizedDevice } from "../riot-sync/devices.ts";
import { createRiotSyncService } from "../riot-sync/service.ts";

test("authorizes devices without login, fails closed and never accepts a public fingerprint as a token", async () => {
  const tokens = ["a", "b", "c"].map(c => c.repeat(64));
  const members = tokens.slice(0, 2).map((token, i) => ({
    subject: createHash("sha256").update(token).digest("hex"),
    accounts: [{ platform: "euw1", name: "Player", tag: "LAB", puuid: "player-" + i }],
  }));
  let config = JSON.stringify(members);
  let calls = 0;
  const handler = createRiotSyncService({
    authenticate: token => authorizedDevice(token, config),
    key: () => "RGAPI-" + "s".repeat(24),
    stateFor: () => ({
      async reserve() { return 0; }, async pause() {}, async remember() {}, async hasMatch() { return false; },
    }),
    fetchRiot: async () => { calls++; return Response.json([]); },
  });
  const gateway = "https://sync.example";
  let reads = 0;
  const device = (token: string) => createRiotSyncSession({ gateway }, "fixture", {
    readToken: async () => { reads++; return token; },
    fetcher: async (url: URL | RequestInfo, init?: RequestInit) => {
      assert.ok(url instanceof URL);
      assert.equal(url.origin, gateway);
      assert.equal(init?.redirect, "error");
      return handler(new Request(url, init));
    },
  });
  const client = device(tokens[0]);
  assert.equal(reads, 0);
  const grant = await client.authorization();
  assert.equal(grant.status, 200);
  const identity = gateway + "/" + grant.headers.get("X-SoloQ-Riot-Identity");
  const rank = { kind: "rank", platform: "euw1", puuid: "player-0" };
  const sync = () => client.requestOperation(identity, rank, new AbortController().signal);
  assert.equal((await sync()).status, 200);
  assert.equal(reads, 1);
  assert.equal((await device(tokens[1]).authorization()).status, 200);
  assert.equal((await device(tokens[2]).authorization()).status, 401);
  assert.equal((await device(members[0].subject).authorization()).status, 401);
  config = JSON.stringify(members.slice(1));
  const revoked = await sync();
  assert.equal(revoked.status, 401);
  assert.equal(revoked.headers.get("X-SoloQ-Device"), members[0].subject);
  assert.equal(calls, 1);
  config = "malformed";
  assert.equal((await client.authorization()).status, 401);
});

test("installer accepts only the public HTTPS origin", () => {
  for (const gateway of ["http://sync.example", "https://user@sync.example", "https://sync.example/path", "https://sync.example?token=secret"])
    assert.throws(() => riotSyncConfiguration({ gateway }));
  assert.throws(() => riotSyncConfiguration({ gateway: "https://sync.example", token: "secret" }));
});
