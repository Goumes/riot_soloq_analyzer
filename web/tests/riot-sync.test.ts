import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import {
  createRiotSyncService, type SyncMember, type SyncState,
} from "../riot-sync/service.ts";
import { RiotGateway } from "../lib/server/riot.ts";

function fixture() {
  const members = new Map<string, SyncMember>([
    ["alice", { subject: "alice", accounts: [{ platform: "euw1", name: "Alice", tag: "LAB", puuid: "alice-id" }] }],
    ["bob", { subject: "bob", accounts: [{ platform: "euw1", name: "Bob", tag: "LAB", puuid: "bob-id" }] }],
  ]);
  let key = "RGAPI-" + "s".repeat(24);
  let now = 100_000;
  let pause = 0;
  let upstreamStatus = 200;
  let reserved = 0;
  const calls: Request[] = [];
  const matches = new Map<string, Set<string>>();
  const state: SyncState = {
    async reserve() {
      if (pause > now) return pause;
      reserved++;
      return now;
    },
    async pause(until) { pause = Math.max(pause, until); },
    async remember(account, ids) {
      const known = matches.get(account) ?? new Set<string>();
      ids.forEach((id) => known.add(id));
      matches.set(account, known);
    },
    async hasMatch(account, id) { return matches.get(account)?.has(id) ?? false; },
  };
  const handle = createRiotSyncService({
    authenticate: async (token) => members.get(token),
    stateFor: () => state,
    key: () => key,
    now: () => now,
    fetchRiot: async (input, init) => {
      const request = new Request(input, init);
      calls.push(request);
      assert.equal(request.redirect, "manual");
      if (upstreamStatus !== 200)
        return new Response(null, { status: upstreamStatus, headers: { "Retry-After": "8" } });
      const { pathname, searchParams } = new URL(request.url);
      if (pathname.includes("/by-riot-id/"))
        return Response.json({ puuid: "alice-id", gameName: "Alice", tagLine: "LAB" });
      if (pathname.endsWith("/ids")) {
        assert.equal(searchParams.get("queue"), "420");
        return Response.json(["EUW1_12"]);
      }
      if (pathname.includes("/entries/")) return Response.json([]);
      return Response.json({ metadata: { matchId: "EUW1_12", participants: ["alice-id"] } });
    },
  });
  const request = (token: string, operation?: unknown) =>
    handle(new Request(`https://sync.example/${operation ? "v1/riot" : "v1/device"}`, {
      method: operation ? "POST" : "GET",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: operation ? JSON.stringify(operation) : undefined,
    }));
  const gateway = (token: string) => new RiotGateway(undefined, {
    requestOperation: (operation) => request(token, operation),
  });
  return { members, calls, request, gateway, advance: (ms: number) => { now += ms; },
    rotate: (next: string) => { key = next; }, setStatus: (status: number) => { upstreamStatus = status; },
    reserved: () => reserved };
}

test("authorizes the member and account before issuing any Riot request", async () => {
  const app = fixture();
  const rank = { kind: "rank", platform: "euw1", puuid: "alice-id" };
  assert.equal((await app.request("outsider", rank)).status, 401);
  assert.equal((await app.request("bob", rank)).status, 403);
  assert.equal((await app.request("alice", { ...rank, hostname: "example.com" })).status, 400);
  assert.equal((await app.request("alice", { ...rank, platform: "toString" })).status, 400);
  assert.equal((await app.request("alice", { ...rank, platform: "na1" })).status, 403);
  assert.match((await (await app.request("alice")).json() as { revision: string }).revision, /^[0-9a-f]{64}$/);
  app.members.delete("alice");
  assert.equal((await app.request("alice", rank)).status, 401);
  assert.equal(app.calls.length, 0);
  assert.equal(app.reserved(), 0);
});

test("resolves and synchronizes through the shared gateway with account-scoped match grants", async () => {
  const app = fixture();
  const gateway = app.gateway("alice");
  const player = await gateway.resolveAccount("Alice#LAB", "euw1");
  const op = { kind: "timeline", platform: "euw1", puuid: player.puuid, matchId: "EUW1_12" };
  assert.equal((await app.request("alice", op)).status, 428);
  assert.deepEqual(await gateway.rank(player), []);
  await gateway.detail(player, "EUW1_12");
  const before = app.calls.length;
  assert.equal((await app.request("bob", { ...op, puuid: "bob-id" })).status, 428);
  assert.equal(app.calls.length, before);
  const match = z.object({ metadata: z.object({ matchId: z.string() }) }).parse(await gateway.timeline(player, "EUW1_12"));
  assert.equal(match.metadata.matchId, "EUW1_12");
  assert.equal(app.calls.at(-1)?.url, "https://europe.api.riotgames.com/lol/match/v5/matches/EUW1_12/timeline");
});

test("shares Riot's cooldown across members and rotates the key without changing the client", async () => {
  const app = fixture();
  const rank = { kind: "rank", platform: "euw1", puuid: "alice-id" };
  app.setStatus(302);
  assert.equal((await app.request("alice", rank)).status, 502);
  assert.equal(app.calls.length, 1);
  app.calls.length = 0;
  app.setStatus(429);
  assert.equal((await app.request("alice", rank)).headers.get("Retry-After"), "8");
  app.setStatus(200);
  const blocked = await Promise.all([
    app.request("alice", rank), app.request("bob", { ...rank, puuid: "bob-id" }),
  ]);
  assert.deepEqual(blocked.map((response) => response.status), [429, 429]);
  assert.equal(app.calls.length, 1);
  const replacement = "RGAPI-" + "r".repeat(24);
  app.rotate(replacement);
  app.advance(8000);
  const updated = await app.request("alice", rank);
  assert.equal(updated.status, 200);
  assert.equal(app.calls.at(-1)?.headers.get("X-Riot-Token"), replacement);
  assert.ok(!(await updated.text()).includes(replacement));
  assert.equal(updated.headers.get("X-Riot-Token"), null);
});
