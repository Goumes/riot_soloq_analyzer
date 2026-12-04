import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  cohortStats,
  eligibleMatches,
  goalProgress,
} from "../lib/domain/analytics.ts";
import {
  defaultContext,
  normalizeMatch,
  parseDocument,
  preserveMatchEvidence,
  validateContext,
  ValidationError,
} from "../lib/domain/importer.ts";
import { normalizeRiotMatch } from "../lib/domain/riot-normalizer.ts";
import { metricValue, trainingMetric } from "../lib/domain/training-metrics.ts";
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

test("the Solo/Dúo sample excludes known other queues while keeping their matches and unknown legacy data", async () => {
  const source = await document();
  const original = source.matches[0];
  const flex = normalizeMatch({ ...original, queue_id: 440 }, player);
  assert.equal(flex.queue_id, 440);
  assert.ok(flex.timeline);
  assert.equal(flex.data_quality.eligible_for_coaching, false);
  assert.ok(
    flex.data_quality.exclusion_reasons.includes("outside_coaching_queue"),
  );
  assert.deepEqual(
    eligibleMatches([{ ...original, queue_id: 450 }]),
    [],
    "previously stored non-Solo summaries stay out of the current sample",
  );
  const legacy = normalizeMatch({ ...original, queue_id: undefined }, player);
  assert.equal(legacy.data_quality.queue_scope, "legacy_unknown");
  assert.equal(eligibleMatches([legacy]).length, 1);
  for (const game_start_timestamp of [-1, 8.65e15, 1.5])
    assert.throws(
      () =>
        parseDocument({
          ...source,
          matches: [{ ...original, game_start_timestamp }],
        }),
      /fecha de inicio/,
    );
});

test("a corrupt duplicate cannot downgrade verified deaths or transfer them to a different participant", async () => {
  const source = await document(),
    reliable = source.matches[0];
  const corrupt = structuredClone(reliable);
  corrupt.timeline!.data_quality.valid_for_event_metrics = false;
  const [merged] = parseDocument({
    ...source,
    matches: [reliable, corrupt],
  }).matches;
  assert.equal(merged.timeline_valid_for_events, true);
  assert.equal(
    merged.metrics.deaths_after_14,
    reliable.metrics.deaths_after_14,
  );
  const conflict = normalizeMatch({ ...corrupt, participant_id: 2 }, player);
  const retained = preserveMatchEvidence(reliable, conflict);
  assert.equal(retained.timeline_valid_for_events, false);
  assert.equal(retained.metrics.deaths_after_14, null);
});

test("personal death counters are recalculated against events, time coverage and the scoreboard", async () => {
  const match = await detail();
  const before = match.metrics.deaths_at_or_after_20;
  match.timeline!.derived.deaths_at_or_after_20 = 999;
  const corrected = normalizeMatch(match, player);
  assert.equal(corrected.metrics.deaths_at_or_after_20, before);
  assert.equal(corrected.timeline!.derived.deaths_at_or_after_20, before);

  const ownDeath = match.timeline!.events.find(
    (event) =>
      event.type === "CHAMPION_KILL" &&
      event.victim_participant_id === match.participant_id,
  )!;
  ownDeath.victim_participant_id = 2;
  const unverified = normalizeMatch(match, player);
  assert.equal(unverified.timeline_valid_for_events, false);
  assert.equal(unverified.metrics.deaths_at_or_after_20, null);
  assert.equal(unverified.metrics.deaths, 3);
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

test("cohorts exclude checkpoints outside the same time window as Evolution", async () => {
  for (const offset of [-16, 16]) {
    const timeline = structuredClone(fixture.raw_timeline);
    const frame = timeline.info.frames.find(
      (sample: { timestamp: number }) => sample.timestamp === 600_000,
    );
    assert.ok(frame);
    frame.timestamp = 600_000 + offset * 1000;
    const match = normalizeMatch(
      await normalizeRiotMatch(fixture.raw_match, timeline, player),
      player,
    );
    const metric = trainingMetric("gold_delta_at_10");
    assert.ok(metric);
    assert.equal(match.timeline_valid_for_events, true);
    assert.equal(match.checkpoint_deltas[10].offset_seconds, offset);
    assert.equal(match.metrics[metric.id], 0);
    assert.equal(metricValue(match, metric), null);
    assert.deepEqual(cohortStats([match]).metrics[metric.id], {
      n: 0,
      mean: null,
      median: null,
      p25: null,
      p75: null,
    });
  }
});

test("cohorts keep signed checkpoint values and zero only with valid evidence", async () => {
  const first = await summary(1, 100);
  first.checkpoint_deltas[10] = {
    gold: 0,
    cs: -8,
    xp: 40,
    offset_seconds: -15,
    status: "available",
  };
  const second = await summary(2, 200);
  second.checkpoint_deltas[10] = {
    gold: -200,
    cs: 0,
    xp: -20,
    offset_seconds: 15,
    status: "available",
  };
  const unavailable = await summary(3, 300, { checkpoint_deltas: {} });
  const unverified = await summary(4, 400, {
    timeline_valid_for_events: false,
  });
  const stats = cohortStats([first, second, unavailable, unverified]);
  assert.equal(stats.metrics.gold_delta_at_10.n, 2);
  assert.equal(stats.metrics.gold_delta_at_10.mean, -100);
  assert.equal(stats.metrics.cs_delta_at_10.n, 2);
  assert.equal(stats.metrics.cs_delta_at_10.mean, -4);
  assert.equal(stats.metrics.xp_delta_at_10.n, 2);
  assert.equal(stats.metrics.xp_delta_at_10.mean, 10);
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
