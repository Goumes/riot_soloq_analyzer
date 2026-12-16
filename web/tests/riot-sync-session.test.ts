import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { createRiotSyncSession } from "../../desktop/riot-sync-session.mjs";

test("uses a loopback PKCE session and keeps its token at the configured backend", async () => {
  const credential = "synthetic.session.token";
  const config = {
    gateway: "https://sync.example", issuer: "https://issuer.example",
    audience: "https://sync.example", clientId: "desktop-test",
  };
  let challenge = "";
  let time = 1;
  const calls: string[] = [];
  const session = createRiotSyncSession(config, {
    now: () => time,
    browser: async (url: URL) => {
      assert.equal(url.origin, config.issuer);
      assert.equal(url.searchParams.get("code_challenge_method"), "S256");
      assert.equal(url.searchParams.get("audience"), config.audience);
      challenge = url.searchParams.get("code_challenge")!;
      const callback = new URL(url.searchParams.get("redirect_uri")!);
      assert.equal(callback.hostname, "127.0.0.1");
      callback.searchParams.set("code", "fixture-code");
      callback.searchParams.set("state", "unrelated");
      assert.equal((await fetch(callback)).status, 400);
      callback.searchParams.set("state", url.searchParams.get("state")!);
      assert.equal((await fetch(callback)).status, 200);
    },
    fetcher: async (input: URL | RequestInfo, init?: RequestInit) => {
      const request = new Request(input, init);
      calls.push(request.url);
      if (request.url === config.issuer + "/oauth/token") {
        assert.equal(request.headers.get("Authorization"), null);
        const form = await request.formData();
        assert.equal(form.get("code"), "fixture-code");
        assert.equal(createHash("sha256").update(String(form.get("code_verifier"))).digest("base64url"), challenge);
        return Response.json({ access_token: credential, expires_in: 60 });
      }
      assert.equal(new URL(request.url).origin, config.gateway);
      assert.equal(request.headers.get("Authorization"), `Bearer ${credential}`);
      return Response.json({ revision: "a".repeat(64) }, {
        headers: { "X-SoloQ-Riot-Identity": "a".repeat(64) },
      });
    },
  });
  const signal = new AbortController().signal;
  assert.equal(session.connected(), false);
  assert.equal((await session.requestOperation({}, signal)).status, 401);
  await session.login(signal);
  assert.equal(session.connected(), true);
  assert.equal((await session.requestOperation({}, signal)).status, 200);
  assert.deepEqual(calls, [
    config.issuer + "/oauth/token", config.gateway + "/v1/session", config.gateway + "/v1/riot",
  ]);
  time += 60_000;
  assert.equal(session.connected(), false);
  assert.equal((await session.requestOperation({}, signal)).status, 401);
  session.logout();
  assert.equal(calls.length, 3);
});
