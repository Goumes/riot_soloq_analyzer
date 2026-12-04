import assert from "node:assert/strict";
import test from "node:test";
import {
  coachUsageSchema,
  unavailableCoachUsage,
  usageWindowLabel,
} from "../lib/domain/usage.ts";
import { HttpCoachBridge } from "../lib/server/chat-bridge.ts";

const snapshot = {
  status: "available",
  scope: "codex",
  stale: false,
  fetched_at: "2026-10-30T12:00:00Z",
  ordinary_usage_allowed: true,
  buckets: [
    {
      id: "bucket-1",
      name: "Codex",
      applies_to_coach: true,
      primary: {
        remaining_percent: 0,
        window_minutes: 300,
        resets_at: "2026-10-30T17:00:00Z",
      },
      secondary: {
        remaining_percent: 88,
        window_minutes: 10080,
        resets_at: null,
      },
      credits: { has_credits: false, unlimited: false },
      individual_limit: null,
      spend_control_reached: false,
    },
  ],
};

test("usage bridge keeps independent quota windows and strips identity, tokens and credit balances", async () => {
  const token = "private-bridge-token-1234567890123456789012345";
  const calls: { url: string; auth: string | null }[] = [];
  const bridge = new HttpCoachBridge(
    "http://127.0.0.1:8767",
    token,
    async (url, init) => {
      calls.push({
        url: String(url),
        auth: new Headers(init?.headers).get("authorization"),
      });
      return Response.json({
        ...snapshot,
        accountId: "private-account",
        email: "private@example.org",
        access_token: "private",
        buckets: snapshot.buckets.map((bucket) => ({
          ...bucket,
          name: "GPT‑6.2 Sol",
          accountId: "private-account",
          credits: { ...bucket.credits, balance: "private" },
        })),
      });
    },
  );
  const first = await bridge.usage();
  assert.equal(first.buckets[0].name, "GPT‑6.2 Sol");
  assert.equal(first.buckets[0].primary!.remaining_percent, 0);
  assert.equal(first.buckets[0].secondary!.remaining_percent, 88);
  await bridge.usage(true);
  assert.deepEqual(
    calls.map((call) => call.url),
    ["http://127.0.0.1:8767/usage", "http://127.0.0.1:8767/usage?force=true"],
  );
  assert.ok(calls.every((call) => call.auth === `Bearer ${token}`));
  assert.doesNotMatch(
    JSON.stringify(first),
    /private|accountId|balance|access_token/,
  );
});

test("usage rejects invalid percentages, malformed dates and unknown scope instead of inventing allowances", async () => {
  for (const remaining of [-1, 101, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(
      coachUsageSchema.safeParse({
        ...snapshot,
        buckets: [
          {
            ...snapshot.buckets[0],
            primary: {
              ...snapshot.buckets[0].primary,
              remaining_percent: remaining,
            },
          },
        ],
      }).success,
      false,
    );
  }
  assert.equal(
    coachUsageSchema.safeParse({ ...snapshot, fetched_at: "tomorrow" }).success,
    false,
  );
  assert.equal(
    coachUsageSchema.safeParse({ ...snapshot, scope: "all-chatgpt" }).success,
    false,
  );
  const bridge = new HttpCoachBridge(
    "http://127.0.0.1:8767",
    "private-bridge-token-1234567890123456789012345",
    async () => Response.json({ accountId: "private" }),
  );
  assert.deepEqual(await bridge.usage(), unavailableCoachUsage());
});

test("window names come from provider duration and missing limits do not imply 100 percent", () => {
  assert.equal(usageWindowLabel(300), "5 h");
  assert.equal(usageWindowLabel(10080, true), "Semanal");
  assert.equal(usageWindowLabel(null), "Ventana principal");
  assert.equal(usageWindowLabel(null, true), "Ventana secundaria");
  assert.equal(usageWindowLabel(90), "90 min");
  assert.equal(usageWindowLabel(1440), "1 día");
  assert.deepEqual(unavailableCoachUsage().buckets, []);
});

test("the local bridge refuses other origins and never follows redirects with its credential", async () => {
  const token = "fixture-token-for-local-coach-only-1234";
  assert.throws(
    () => new HttpCoachBridge("https://example.test", token),
    /Invalid coaching bridge URL/,
  );
  let requested = 0;
  const bridge = new HttpCoachBridge(
    "http://127.0.0.1:8767",
    token,
    async (url, init) => {
      requested++;
      assert.equal(url, "http://127.0.0.1:8767/status");
    assert.equal(init?.redirect, "manual");
      assert.equal(
        new Headers(init?.headers).get("authorization"),
        `Bearer ${token}`,
      );
      return Response.json({
        connected: false,
        authenticated: false,
        models: [],
      });
    },
  );
  await bridge.status();
  assert.equal(requested, 1);
});
