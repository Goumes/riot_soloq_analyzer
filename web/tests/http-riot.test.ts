import assert from "node:assert/strict";
import test from "node:test";
import { body, HttpError, json, route } from "../lib/server/http.ts";
import { RiotGateway } from "../lib/server/riot.ts";
import type { Player } from "../lib/domain/types.ts";

const player: Player = {
  riot_id: "Synthetic#TEST",
  puuid: "player-1",
  platform: "euw1",
  regional_routing: "europe",
};
const action = route(async () => json({ ok: true }));

test("mutation routes reject foreign origins and require JSON", async () => {
  let called = 0;
  const endpoint = route(async () => {
    called++;
    return json({ ok: true });
  });
  const foreign = await endpoint(
    new Request("https://coach.example/api/context", {
      method: "PUT",
      headers: {
        origin: "https://attacker.example",
        "content-type": "application/json",
      },
      body: "{}",
    }),
    null,
  );
  assert.equal(foreign.status, 403);
  assert.equal(called, 0);
  const text = await endpoint(
    new Request("https://coach.example/api/context", {
      method: "PUT",
      headers: {
        origin: "https://coach.example",
        "content-type": "text/plain",
      },
      body: "{}",
    }),
    null,
  );
  assert.equal(text.status, 415);
  assert.equal(called, 0);
  const valid = await endpoint(
    new Request("https://coach.example/api/context", {
      method: "PUT",
      headers: {
        origin: "https://coach.example",
        "content-type": "application/json",
      },
      body: "{}",
    }),
    null,
  );
  assert.equal(valid.status, 200);
  assert.equal(called, 1);
});

test("JSON responses disable browser caching and content type sniffing", async () => {
  const response = await action(
    new Request("https://coach.example/api/bootstrap"),
    null,
  );
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
});

test("unexpected backend errors do not disclose exception contents", async () => {
  const endpoint = route(async () => {
    throw new Error("secret-key-value-and-private-file-path");
  });
  const original = console.error;
  const logged: unknown[][] = [];
  console.error = (...args: unknown[]) => {
    logged.push(args);
  };
  try {
    const response = await endpoint(
      new Request("https://coach.example/api/bootstrap"),
      null,
    );
    assert.equal(response.status, 500);
    assert.doesNotMatch(await response.text(), /secret-key|private-file/);
    assert.doesNotMatch(JSON.stringify(logged), /secret-key|private-file/);
  } finally {
    console.error = original;
  }
});

test("streamed bodies enforce the byte limit even without Content-Length", async () => {
  const request = new Request("https://coach.example/api/import", {
    method: "POST",
    body: JSON.stringify({ text: "x".repeat(50) }),
  });
  await assert.rejects(
    body(request, 20),
    (error: unknown) => error instanceof HttpError && error.status === 413,
  );
  const declared = new Request("https://coach.example/api/import", {
    method: "POST",
    headers: { "Content-Length": "10000" },
    body: "{}",
  });
  await assert.rejects(
    body(declared, 20),
    (error: unknown) => error instanceof HttpError && error.status === 413,
  );
});

test("invalid and empty JSON requests return predictable client errors", async () => {
  await assert.rejects(
    body(
      new Request("https://coach.example/api/import", {
        method: "POST",
        body: "{broken",
      }),
    ),
    SyntaxError,
  );
  await assert.rejects(
    body(new Request("https://coach.example/api/import", { method: "POST" })),
    (error: unknown) => error instanceof HttpError && error.status === 400,
  );
});

test("Riot uses regional routing and server-only API headers", async (t) => {
  const token = "RGAPI-synthetic-unit-test-value"; // gitleaks:allow -- synthetic fixture; fetch is mocked below.
  const original = globalThis.fetch;
  let target: string | undefined, headers: Headers | undefined;
  globalThis.fetch = async (input, init) => {
    target = String(input);
    headers = new Headers(init?.headers);
    return Response.json(["EUW1_123"]);
  };
  t.after(() => {
    globalThis.fetch = original;
  });
  const gateway = new RiotGateway(token);
  const ids = await gateway.recent(player, 40);
  assert.deepEqual(ids, ["EUW1_123"]);
  assert.equal(new URL(target!).hostname, "europe.api.riotgames.com");
  assert.equal(new URL(target!).searchParams.get("queue"), "420");
  assert.equal(headers!.get("X-Riot-Token"), token);
  assert.equal(new URL(target!).searchParams.has("api_key"), false);
});

test("Riot Retry-After must be honored without shortening a long cooldown", async (t) => {
  const original = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response("", { status: 429, headers: { "Retry-After": "3600" } });
  t.after(() => {
    globalThis.fetch = original;
  });
  await assert.rejects(
    new RiotGateway("RGAPI-synthetic").recent(player),
    (error: unknown) =>
      error instanceof HttpError &&
      error.status === 429 &&
      error.retryAfter === 3600,
  );
});

test("Riot authentication failures discard upstream text and key material", async (t) => {
  const original = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response("sensitive-upstream-details", { status: 403 });
  t.after(() => {
    globalThis.fetch = original;
  });
  await assert.rejects(
    new RiotGateway("RGAPI-synthetic").recent(player),
    (error: unknown) =>
      error instanceof HttpError &&
      error.status === 403 &&
      !error.message.includes("sensitive"),
  );
});
