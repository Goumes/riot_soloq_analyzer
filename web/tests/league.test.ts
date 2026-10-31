import assert from "node:assert/strict";
import test from "node:test";
import { handleLeagueApi } from "../lib/server/league-api.ts";
import { HttpLeagueBridge } from "../lib/server/league-bridge.ts";
import { HttpError, route } from "../lib/server/http.ts";
import { Repository } from "../lib/server/repository.ts";
import { SQLiteD1, MemoryR2 } from "./helpers/storage.ts";
import type { MatchDetail } from "../lib/domain/types.ts";

test("native replay transport keeps its secret in the server and accepts only local runtime URLs", async () => {
  const token = "native-private-runtime-".repeat(3);
  const calls: {
    url: string;
    body: Record<string, unknown>;
    auth: string | null;
  }[] = [];
  const bridge = new HttpLeagueBridge(
    "http://127.0.0.1:8767",
    token,
    async (url, init) => {
      calls.push({
        url: String(url),
        body: JSON.parse(String(init?.body)),
        auth: new Headers(init?.headers).get("Authorization"),
      });
      return Response.json({ connected: true, host_supported: true });
    },
  );
  const data = await bridge.request("status", "E:\\Games\\League");
  assert.equal(calls[0].auth, `Bearer ${token}`);
  assert.equal(calls[0].url, "http://127.0.0.1:8767/league/status");
  assert.equal(calls[0].body.league_dir, "E:\\Games\\League");
  assert.equal(JSON.stringify(data).includes(token), false);
  for (const url of [
    "https://external.example",
    "http://user:pass@127.0.0.1:8767",
    "http://localhost:8767/other",
  ])
    assert.throws(() => new HttpLeagueBridge(url, token));
});
test("League runtime errors preserve the replay refusal and redact the internal secret", async () => {
  const token = "private-native-".repeat(4);
  const bridge = new HttpLeagueBridge(
    "http://127.0.0.1:8767",
    token,
    async () =>
      Response.json(
        { error: { message: `Espera ${token}` }, retry_after_seconds: 120 },
        { status: 429 },
      ),
  );
  await assert.rejects(
    bridge.request("download", null, "EUW1_1234"),
    (error: unknown) =>
      error instanceof HttpError &&
      error.status === 429 &&
      error.retryAfter === 120 &&
      !error.message.includes(token),
  );
});
test("installation location persists globally while replay context comes only from the active account", async () => {
  const db = new SQLiteD1();
  const bucket = new MemoryR2();
  const installation = new Repository(db.asD1(), bucket.asR2());
  const account = new Repository(db.asD1(), bucket.asR2(), "default");
  const seen: unknown[][] = [];
  const bridge = {
    async request(...args: unknown[]) {
      seen.push(args);
      return { availability: "expired", can_download: false };
    },
  };
  const endpoint = (request: Request, path: string[], selected = account) =>
    route((req) =>
      handleLeagueApi(req, path, { installation, account: selected, bridge }),
    )(request, null);
  try {
    let response = await endpoint(
      new Request("http://localhost/api/league/settings", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ league_dir: "E:\\Games\\League" }),
      }),
      ["league", "settings"],
    );
    assert.equal(response.status, 200);
    const another = new Repository(db.asD1(), bucket.asR2(), "another");
    response = await endpoint(
      new Request("http://localhost/api/league/settings"),
      ["league", "settings"],
      another,
    );
    assert.equal(
      ((await response.json()) as { league_dir: string | null }).league_dir,
      "E:\\Games\\League",
    );
    const original = account.match.bind(account);
    account.match = async (matchId) =>
      matchId === "EUW1_1234"
        ? ({
            game_version: "16.21.1.1234",
            queue_id: 420,
            game_end_timestamp: 12345,
          } as unknown as MatchDetail)
        : null;
    const request = (body = "{}") =>
      new Request(
        "http://localhost/api/league/replays/EUW1_1234/availability",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body,
        },
      );
    response = await endpoint(request(), [
      "league",
      "replays",
      "EUW1_1234",
      "availability",
    ]);
    assert.equal(response.status, 200);
    assert.deepEqual(seen[0], [
      "availability",
      "E:\\Games\\League",
      "EUW1_1234",
      { game_version: "16.21.1.1234", queue_id: 420, game_end: 12345 },
    ]);
    assert.equal(
      (
        await endpoint(request('{"context":{"game_version":"fake"}}'), [
          "league",
          "replays",
          "EUW1_1234",
          "availability",
        ])
      ).status,
      400,
    );
    assert.equal(
      (
        await endpoint(
          request(),
          ["league", "replays", "EUW1_1234", "availability"],
          another,
        )
      ).status,
      404,
    );
    assert.equal(seen.length, 1);
    account.match = original;
  } finally {
    db.close();
  }
});
