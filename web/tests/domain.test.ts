import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  cohortStats,
  compareWindows,
  goalProgress,
} from "../lib/domain/analytics.ts";
import {
  defaultContext,
  normalizeMatch,
  parseDocument,
  validateContext,
  ValidationError,
} from "../lib/domain/importer.ts";
import { normalizeRiotMatch } from "../lib/domain/riot-normalizer.ts";
import type {
  Goal,
  MatchDetail,
  MatchSummary,
  Player,
} from "../lib/domain/types.ts";

const fixture = JSON.parse(
  readFileSync(new URL("./fixtures/riot-parity.json", import.meta.url), "utf8"),
);
const player: Player = {
  riot_id: "Synthetic#TEST",
  puuid: "player-1",
  platform: "euw1",
  regional_routing: "europe",
};
const basePromise = normalizeRiotMatch(
  fixture.raw_match,
  fixture.raw_timeline,
  player,
).then((raw) => normalizeMatch(raw, player));
async function detail(): Promise<MatchDetail> {
  return structuredClone(await basePromise);
}
async function summary(
  id: number,
  timestamp: number,
  changes: Partial<MatchSummary> = {},
): Promise<MatchSummary> {
  const match = await detail();
  return {
    ...match,
    match_id: `EUW1_${id}`,
    game_start_timestamp: timestamp,
    ...changes,
  };
}
async function document() {
  return {
    schema_version: 3,
    export_kind: "full_analysis",
    player,
    coaching_context: defaultContext(player),
    matches: [await detail()],
  };
}

test("complete exports and cumulative history import the same detailed match", async () => {
  const full = parseDocument(await document());
  const history = parseDocument({
    schema_version: 3,
    player,
    player_puuid: player.puuid,
    platform: player.platform,
    matches: {
      [full.matches[0].match_id]: {
        data: full.matches[0],
        first_seen_at: "2026-10-29T18:00:00Z",
      },
    },
  });
  assert.deepEqual(history.matches, full.matches);
  assert.equal(full.matches[0].metrics.deaths_before_or_at_14, 2);
  assert.equal(full.matches[0].timeline_available, true);
});

test("compact coaching packets, legacy schemas and foreign match platforms are rejected", async () => {
  const source = await document();
  assert.throws(
    () => parseDocument({ ...source, export_kind: "coaching_packet" }),
    /compacto/,
  );
  assert.throws(
    () => parseDocument({ ...source, schema_version: 2 }),
    /versión 3/,
  );
  source.matches[0].match_id = "NA1_123";
  assert.throws(() => parseDocument(source), /otra plataforma/);
});

test("nonfinite payload values and excessive nesting fail before persistence", async () => {
  const source = await document();
  source.matches[0].gold = Infinity;
  assert.throws(() => parseDocument(source), ValidationError);
  let nested: unknown = "leaf";
  for (let i = 0; i < 70; i++) nested = { child: nested };
  assert.throws(
    () => parseDocument({ schema_version: 3, extra: nested }),
    /profundo/,
  );
});

test("duplicate match IDs collapse while retaining the available detailed timeline", async () => {
  const source = await document(),
    poor = structuredClone(source.matches[0]);
  poor.timeline = null;
  source.matches.push(poor);
  const parsed = parseDocument(source);
  assert.equal(parsed.matches.length, 1);
  assert.equal(parsed.matches[0].timeline_available, true);
  assert.ok(parsed.matches[0].timeline);
});

test("unresolved snapshot IDs and death event IDs are rejected", async () => {
  const source = await document();
  source.matches[0].timeline!.player_deaths[0].state_before!.snapshot_id =
    "missing";
  assert.throws(() => parseDocument(source), /Snapshot/);
  const other = await document();
  other.matches[0].timeline!.player_deaths[0].event_id =
    "EUW1_9876543210:event:missing";
  assert.throws(() => parseDocument(other), /Evento/);
});

test("a state labelled before or after a death cannot have the opposite temporal sign", async () => {
  const source = await document();
  source.matches[0].timeline!.player_deaths[0].state_before!.offset_seconds = 10;
  assert.throws(() => parseDocument(source), /anterior|temporal|muerte/);
});

test("invalid timelines keep unavailable event metrics null while retaining scoreboard values", async () => {
  const source = await detail();
  source.timeline!.data_quality.valid_for_event_metrics = false;
  const match = normalizeMatch(source, player);
  assert.equal(match.metrics.deaths, 3);
  assert.equal(match.metrics.deaths_before_or_at_14, null);
  assert.equal(match.metrics.deaths_at_or_after_20, null);
});

test("coaching context requires same account and unique validated goal IDs", () => {
  const context = defaultContext(player);
  assert.throws(
    () => validateContext(context, { ...player, riot_id: "Other#TEST" }),
    /otra cuenta/,
  );
  context.active_goals = [
    { id: "one", status: "active", focus: "Review" },
    { id: "one", status: "active", focus: "Again" },
  ];
  assert.throws(() => validateContext(context, player), /duplicados/);
  context.active_goals.pop();
  context.active_goals[0].review_after_games = 0;
  assert.throws(() => validateContext(context, player), /horizonte/);
});

test("pooled late-death rates use total eligible exposure rather than per-match mean", async () => {
  const a = await summary(1, 100, {
    game_duration_seconds: 1260,
    metrics: { deaths_at_or_after_20: 2 },
  });
  const b = await summary(2, 200, {
    game_duration_seconds: 1800,
    metrics: { deaths_at_or_after_20: 2 },
  });
  const invalid = await summary(3, 300, {
    game_duration_seconds: 2000,
    metrics: { deaths_at_or_after_20: null },
  });
  const stats = cohortStats([a, b, invalid]);
  assert.equal(stats.death_rates.post20, (4 * 600) / 660);
  assert.equal(stats.metrics.deaths_at_or_after_20.n, 2);
  assert.equal(stats.metrics.deaths_at_or_after_20.mean, 2);
});

test("empty cohorts and missing metrics do not become zero performance", async () => {
  const empty = cohortStats([]);
  assert.equal(empty.winrate, null);
  assert.equal(empty.death_rates.post14, null);
  assert.equal(empty.death_rates.post20, null);
  const invalid = await summary(1, 100, {
    data_quality: {
      eligible_for_coaching: false,
      exclusion_reasons: ["remake_candidate"],
    },
  });
  assert.equal(cohortStats([invalid]).n, 0);
});

test("comparison windows are chronological, non-overlapping and exclude ineligible matches", async () => {
  const matches = await Promise.all(
    [4, 1, 3, 2].map((n) =>
      summary(n, n * 1000, { metrics: { cs_per_min: n } }),
    ),
  );
  matches.push(
    await summary(5, 5000, {
      data_quality: {
        eligible_for_coaching: false,
        exclusion_reasons: ["incomplete_game"],
      },
    }),
  );
  const comparison = compareWindows(matches, 2);
  assert.deepEqual(comparison.reference.match_ids, ["EUW1_1", "EUW1_2"]);
  assert.deepEqual(comparison.current.match_ids, ["EUW1_3", "EUW1_4"]);
  assert.equal(comparison.delta.cs_per_min, 2);
  assert.equal(comparison.overlap, 0);
  assert.throws(() => compareWindows(matches, 0));
});

test("duplicate IDs cannot leak the same match into both comparison groups", async () => {
  const match = await summary(1, 1000),
    comparison = compareWindows([match, structuredClone(match)], 1);
  const overlap = comparison.current.match_ids.filter((id) =>
    comparison.reference.match_ids.includes(id),
  );
  assert.equal(overlap.length, 0);
});

test("goal progress starts strictly after activation and honors champion and role scope", async () => {
  const goal: Goal = {
    id: "goal",
    focus: "Review exit",
    status: "active",
    champion: "Xayah",
    role: "BOTTOM",
    after_game_start_timestamp: 2000,
    review_after_games: 2,
  };
  const matches = await Promise.all([
    summary(1, 1000),
    summary(2, 2000),
    summary(3, 3000),
    summary(4, 4000, { champion: "Tristana" }),
    summary(5, 5000, { role: "JUNGLE" }),
    summary(6, 6000),
  ]);
  const progress = goalProgress(goal, matches);
  assert.deepEqual(progress.match_ids, ["EUW1_3", "EUW1_6"]);
  assert.deepEqual(progress.review_batch_match_ids, ["EUW1_3", "EUW1_6"]);
  assert.equal(progress.review_due, true);
  assert.equal(progress.remaining, 0);
  assert.equal(
    goalProgress({ ...goal, after_game_start_timestamp: null }, matches).count,
    null,
  );
  assert.equal(
    goalProgress({ ...goal, review_after_games: null }, matches).review_due,
    null,
  );
});

test("paused goals do not become due for review until active again", async () => {
  const goal: Goal = {
    id: "paused",
    focus: "Review",
    status: "paused",
    after_game_start_timestamp: 0,
    review_after_games: 1,
  };
  const progress = goalProgress(goal, [await summary(1, 1000)]);
  assert.equal(progress.count, 1);
  assert.equal(progress.review_due, null);
  assert.equal(progress.remaining, null);
});
