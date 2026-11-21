import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  defaultContext,
  normalizeMatch,
  summarizeMatch,
  validateContext,
} from "../lib/domain/importer.ts";
import { normalizeRiotMatch } from "../lib/domain/riot-normalizer.ts";
import {
  activeTrainingGoals,
  evolutionModel,
  metricComparison,
  metricSample,
  metricTrajectory,
  practiceEvidence,
} from "../lib/domain/evolution.ts";
import {
  goalMetrics,
  hasReliableTimeline,
  metricValue,
  trainingMetric,
} from "../lib/domain/training-metrics.ts";
import { appHash, readAppLocation } from "../lib/domain/navigation.ts";
import { availableSelection } from "../lib/domain/selection.ts";
import { workspaceSchema } from "../lib/domain/workspace.ts";
import type {
  Annotation,
  AppBootstrap,
  Goal,
  MatchSummary,
} from "../lib/domain/types.ts";

const fixture = JSON.parse(
  readFileSync(new URL("./fixtures/riot-parity.json", import.meta.url), "utf8"),
);
const player = {
  riot_id: "Synthetic#TEST",
  puuid: fixture.puuid,
  platform: "euw1",
  regional_routing: "europe",
};
const base = normalizeRiotMatch(
  fixture.raw_match,
  fixture.raw_timeline,
  player,
).then((raw) => normalizeMatch(raw, player));
async function match(
  index: number,
  changes: Partial<MatchSummary> = {},
): Promise<MatchSummary> {
  return {
    ...structuredClone(await base),
    match_id: `EUW1_${index + 1}`,
    game_start_timestamp: 1_700_000_000_000 + index * 3600_000,
    ...changes,
  };
}
async function data(
  matches: MatchSummary[],
  goals: Goal[] = [],
): Promise<AppBootstrap> {
  const context = defaultContext(player);
  context.active_goals = goals;
  return {
    active_profile_id: "default",
    context,
    matches,
    player,
    workspace: {},
    profiles: [],
    annotations: [],
    sessions: [],
    rank_history: [],
    static_data: {},
    settings: { riot_key_configured: false, league_dir: null },
    active_refresh: null,
    updated_at: null,
  };
}
const survival: Goal = {
  id: "goal-a",
  status: "active",
  focus: "Gestionar el riesgo al final",
  skill: "survival",
  exercise: "Revisa una decisión tras una pelea",
  role: "BOTTOM",
  after_game_start_timestamp: 0,
  review_after_games: 5,
};
const vision: Goal = {
  id: "goal-b",
  status: "active",
  focus: "Ver amenazas antes de entrar",
  skill: "vision",
  role: "UTILITY",
  after_game_start_timestamp: 0,
  review_after_games: 5,
};
const metric = (id: string) => trainingMetric(id)!;

test("evolution follows each account's goals and role instead of imposing late survival", async () => {
  const adc = await data([await match(0)], [survival]);
  const support = await data(
    [await match(1, { role: "UTILITY", vision_score: 60 })],
    [vision],
  );
  support.context!.player_profile.main_role = "UTILITY";
  const filters = {
    champion: "all",
    patch: "all",
    size: 5,
    metric: "auto",
    mode: "median" as const,
  };
  const a = evolutionModel(adc, filters),
    b = evolutionModel(support, filters);
  assert.equal(a.selected.id, "deaths_per_10min_after_14");
  assert.equal(b.selected.id, "vision_score_per_min");
  assert.ok(!b.metrics.some((metric) => metric.id.includes("after_14")));
  adc.context!.player_profile.main_role = "MIDDLE";
  assert.equal(activeTrainingGoals(adc).length, 0);
  assert.equal(evolutionModel(adc, filters).matches.length, 0);
  assert.equal(
    adc.context!.active_goals.length,
    1,
    "old role goals remain stored",
  );
});

test("explicit metrics, arbitrary goal IDs and qualitative goals do not invent measurable skills", () => {
  const a = goalMetrics({
    ...survival,
    id: "random-id",
    skill: "custom",
    monitor_metrics: ["gold_delta_at_10", "unknown_metric", "review_sequences"],
  });
  assert.deepEqual(
    a.metrics.map((metric) => metric.id),
    ["gold_delta_at_10"],
  );
  assert.equal(a.manualReview, true);
  assert.equal(
    goalMetrics({ ...survival, skill: "positioning", monitor_metrics: [] })
      .manualReview,
    true,
  );
  assert.equal(
    goalMetrics({ ...survival, skill: "waves", monitor_metrics: [] })
      .manualReview,
    true,
  );
  assert.deepEqual(
    goalMetrics({ ...vision, monitor_metrics: [] }).metrics,
    [],
    "an explicit empty selection is respected rather than refilled with defaults",
  );
  const legacy = goalMetrics({
    id: "unrelated",
    status: "active",
    focus: "Revisar mi visión",
  });
  assert.ok(legacy.inferred);
  assert.equal(legacy.metrics[0].id, "vision_score_per_min");
});

test("late death rates pool exposure time and exclude missing/short games instead of counting zeros", async () => {
  const a = await match(0, {
    game_duration_seconds: 1440,
    metrics: { deaths_after_14: 2 },
  });
  const b = await match(1, {
    game_duration_seconds: 2040,
    metrics: { deaths_after_14: 1 },
  });
  const short = await match(2, {
    game_duration_seconds: 600,
    metrics: { deaths_after_14: 0 },
  });
  const missing = await match(3, {
    timeline_available: false,
    timeline_valid_for_events: false,
    metrics: { deaths_after_14: null },
  });
  const sample = metricSample(
    [a, b, short, missing],
    metric("deaths_per_10min_after_14"),
    "median",
  );
  assert.equal(sample.n, 2);
  assert.equal(sample.exposureMinutes, 30);
  assert.equal(
    sample.value,
    1,
    "three deaths / thirty minutes * ten, not the unweighted mean 1.25",
  );
  assert.equal(metricValue(short, metric("deaths_after_14")), null);
  assert.equal(metricValue(missing, metric("deaths_per_10min_after_14")), null);
});

test("mere timeline presence is not proof of reliable event or checkpoint data", async () => {
  const raw = structuredClone(await base);
  raw.timeline!.data_quality.valid_for_event_metrics = false;
  const summary = summarizeMatch(raw);
  assert.equal(summary.timeline_available, true);
  assert.equal(summary.timeline_valid_for_events, false);
  assert.equal(hasReliableTimeline(summary), false);
  assert.equal(metricValue(summary, metric("gold_delta_at_10")), null);
  assert.equal(summary.metrics.gold_delta_at_10, null);
  const legacy = await match(0);
  delete legacy.timeline_valid_for_events;
  assert.equal(hasReliableTimeline(legacy), true);
  legacy.metrics = { deaths_after_14: null };
  assert.equal(hasReliableTimeline(legacy), false);
});

test("checkpoint offsets and absent vision values stay unavailable while genuine zero values survive", async () => {
  const source = await match(0);
  source.checkpoint_deltas[10] = {
    gold: -200,
    cs: -5,
    xp: null,
    offset_seconds: 2,
    status: "available",
  };
  assert.equal(metricValue(source, metric("gold_delta_at_10")), -200);
  source.checkpoint_deltas[10].offset_seconds = 16;
  assert.equal(metricValue(source, metric("gold_delta_at_10")), null);
  source.vision_score = undefined;
  source.metrics.vision_score = null;
  assert.equal(metricValue(source, metric("vision_score_per_min")), null);
  source.vision_score = 0;
  assert.equal(metricValue(source, metric("vision_score_per_min")), 0);
  source.vision_score = 50;
  assert.equal(metricValue(source, metric("vision_score_per_min")), 2);
});

test("comparisons require full disjoint windows and at least five valid observations in each", async () => {
  const records = await Promise.all(
    Array.from({ length: 10 }, (_, index) =>
      match(index, { metrics: { deaths: index < 5 ? 6 : 3 } }),
    ),
  );
  const result = metricComparison(records, metric("deaths"), 5, "mean");
  assert.equal(result.delta, -3);
  assert.equal(result.enough, true);
  const duplicate = metricComparison(
    [records[0], structuredClone(records[0])],
    metric("deaths"),
    5,
    "mean",
  );
  assert.equal(duplicate.current.n, 1);
  assert.equal(duplicate.previous.n, 0);
  assert.ok(
    !result.current.matchIds.some((id) =>
      result.previous.matchIds.includes(id),
    ),
  );
  assert.equal(
    metricComparison(records.slice(1), metric("deaths"), 5, "mean").delta,
    null,
  );
  const partial = structuredClone(records);
  partial[0].metrics.deaths = null;
  partial[0].deaths = undefined as unknown as number;
  assert.equal(
    metricComparison(partial, metric("deaths"), 5, "mean").delta,
    null,
  );
  records[9].champion = "Ahri";
  assert.equal(
    metricComparison(records, metric("deaths"), 5, "mean").mixed,
    true,
  );
});

test("late phase comparisons cannot claim a change with only seconds of available play", async () => {
  const records = await Promise.all(
    Array.from({ length: 10 }, (_, index) =>
      match(index, {
        game_duration_seconds: 841,
        metrics: { deaths_after_14: 0 },
      }),
    ),
  );
  const result = metricComparison(
    records,
    metric("deaths_per_10min_after_14"),
    5,
    "mean",
  );
  assert.equal(result.current.n, 5);
  assert.equal(result.delta, null);
  assert.match(result.reason, /diez minutos/);
});

test("a new goal cannot label pre-activation history as a completed recent training block", async () => {
  const records = await Promise.all(
    Array.from({ length: 12 }, (_, index) => match(index)),
  );
  const result = metricComparison(
    records,
    metric("deaths"),
    5,
    "mean",
    records[9].game_start_timestamp,
  );
  assert.equal(result.currentMatches.length, 2);
  assert.equal(result.previousMatches.length, 5);
  assert.equal(result.delta, null);
  assert.ok(
    result.currentMatches.every(
      (match) => match.game_start_timestamp > records[9].game_start_timestamp,
    ),
  );
  const empty = metricComparison(
    records,
    metric("deaths"),
    5,
    "mean",
    records[11].game_start_timestamp + 1,
  );
  assert.equal(empty.current.n, 0);
  assert.equal(empty.previous.n, 5);
});

test("the baseline stays before activation even when multiple blocks were played during training", async () => {
  const records = await Promise.all(
    Array.from({ length: 19 }, (_, index) => match(index)),
  );
  const start = records[6].game_start_timestamp;
  const result = metricComparison(
    records,
    metric("deaths"),
    5,
    "median",
    start,
  );
  assert.deepEqual(
    result.currentMatches.map((item) => item.match_id),
    records
      .slice(14)
      .reverse()
      .map((item) => item.match_id),
  );
  assert.deepEqual(
    result.previousMatches.map((item) => item.match_id),
    records
      .slice(2, 7)
      .reverse()
      .map((item) => item.match_id),
  );
  const noStart = metricComparison(
    records,
    metric("deaths"),
    5,
    "median",
    null,
  );
  assert.equal(noStart.current.value, null);
  assert.equal(noStart.previous.value, null);
});

test("training moments send compact evidence only for matches in the active exercise", async () => {
  const { evolutionMoments } =
    await import("../lib/server/evolution-moments.ts");
  const detail = await base;
  const goal = {
    ...survival,
    skill: "fight_selection",
    focus: "Cuándo pelear",
  };
  const context = defaultContext(player);
  context.active_goals = [goal];
  const source = {
    context: async () => context,
    match: async (id: string) => (id === detail.match_id ? detail : null),
  };
  const value = await evolutionMoments(source, {
    goal_id: goal.id,
    match_ids: [detail.match_id, "missing"],
  });
  assert.equal(value.reliableTimelines, 1);
  assert.equal(value.failed, true);
  assert.ok(value.moments.length > 0);
  assert.ok(
    value.moments.every((moment) => moment.match_id === detail.match_id),
  );
  assert.ok(JSON.stringify(value).length < JSON.stringify(detail).length / 20);
  await assert.rejects(
    () =>
      evolutionMoments(source, {
        goal_id: "another-account",
        match_ids: [detail.match_id],
      }),
    /no está activo/,
  );
  goal.after_game_start_timestamp = detail.game_start_timestamp + 1;
  await assert.rejects(
    () =>
      evolutionMoments(source, {
        goal_id: goal.id,
        match_ids: [detail.match_id],
      }),
    /ya no pertenecen/,
  );
});

test("role, champion and patch filters adapt without selecting foreign or stale observations", async () => {
  const source = await data(
    [await match(0), await match(1, { champion: "Ahri", role: "MIDDLE" })],
    [survival],
  );
  const model = evolutionModel(
    source,
    {
      champion: "Gone",
      patch: "0.1",
      metric: "retired_metric",
      size: 5,
      mode: "median",
    },
    "gone-goal",
  );
  assert.equal(model.goal?.id, survival.id);
  assert.equal(model.filterWasReset, true);
  assert.equal(model.matches.length, 1);
  assert.equal(model.matches[0].champion, "Xayah");
});

test("practice evidence deduplicates games and keeps declarations distinct from matches played", async () => {
  const records = await Promise.all([match(0), match(1), match(2)]);
  const note = (
    id: string,
    matchId: string,
    applied: boolean | null,
    updated: string,
  ): Annotation => ({
    id,
    match_id: matchId,
    goal_id: survival.id,
    event_id: null,
    timestamp_seconds: null,
    kind: "reflection",
    body: "Reflexión de prueba",
    exercise_applied: applied,
    vod_url: null,
    vod_offset_seconds: 0,
    created_at: updated,
    updated_at: updated,
  });
  const notes = [
    note("a", records[0].match_id, true, "2026-01-01"),
    note("b", records[0].match_id, false, "2026-01-02"),
    note("c", records[1].match_id, true, "2026-01-01"),
    note("d", records[1].match_id, null, "2026-01-03"),
    { ...note("e", records[2].match_id, true, "2026-01-01"), goal_id: "other" },
  ];
  const result = practiceEvidence(survival, records, notes);
  assert.equal(result.count, 3);
  assert.equal(result.reviewed, 2);
  assert.equal(result.applied, 1);
  assert.equal(result.notApplied, 1);
  assert.equal(
    practiceEvidence(
      { ...survival, after_game_start_timestamp: null },
      records,
      notes,
    ).count,
    null,
  );
});

test("new metric preferences and structured goals persist without rejecting old backups", () => {
  assert.equal(
    workspaceSchema.safeParse({
      "evolution.filters": {
        champion: "all",
        patch: "all",
        size: 10,
        metric: "cs_per_min",
        mode: "median",
      },
    }).success,
    true,
  );
  assert.equal(
    workspaceSchema.safeParse({
      "evolution.goalId": survival.id,
      "evolution.filters": {
        champion: "all",
        patch: "all",
        size: 5,
        metric: "vision_score_per_min",
        mode: "mean",
      },
    }).success,
    true,
  );
  const context = defaultContext(player);
  context.active_goals = [vision];
  assert.doesNotThrow(() => validateContext(context, player));
  assert.throws(
    () =>
      validateContext(
        {
          ...context,
          active_goals: [{ ...vision, monitor_metrics: "vision" }],
        },
        player,
      ),
    /indicadores/,
  );
});

test("navigation preserves review context in history while rejecting malformed deep links", () => {
  const hash = appHash("evolution", "EUW1_10", {
    tab: "review",
    goalId: "a goal",
    time: 900,
  });
  assert.deepEqual(readAppLocation(hash), {
    section: "evolution",
    matchId: "EUW1_10",
    options: { tab: "review", goalId: "a goal", time: 900 },
  });
  assert.equal(readAppLocation("#coach").section, "coach");
  assert.equal(
    readAppLocation("#unknown?match=../../&tab=bad&at=-1").matchId,
    null,
  );
  assert.deepEqual(
    readAppLocation("#unknown?match=../../&tab=bad&at=-1").options,
    {},
  );
});

test("stale coaching selections adapt to the training role but an explicit empty context stays empty", () => {
  assert.deepEqual(availableSelection(["old-adc"], ["new-mid"], ["new-mid"]), [
    "new-mid",
  ]);
  assert.deepEqual(availableSelection([], ["new-mid"]), []);
  assert.deepEqual(
    availableSelection(["old", "kept", "kept"], ["kept", "next"]),
    ["kept"],
  );
});

test("constant trajectories and missing observations are distinguished from an improving trend", async () => {
  const records = await Promise.all([
    match(0, { metrics: { deaths_after_14: 0 } }),
    match(1, { metrics: { deaths_after_14: 0 } }),
    match(2, {
      timeline_valid_for_events: false,
      metrics: { deaths_after_14: null },
    }),
  ]);
  const result = metricTrajectory(records, metric("deaths_after_14"));
  assert.equal(result.constant, true);
  assert.equal(result.valid, 2);
  assert.equal(result.value, 0);
  assert.equal(result.points.length, 3);
  assert.equal(result.points[2].value, null);
});

test("custom training has meaningful reflections without presenting general stats as its skill score", async () => {
  const {
    reviewDefinition,
    currentReviewDefinition,
    goalReviewBasis,
    reviewDefinitionSchema,
  } = await import("../lib/domain/training-review.ts");
  const goal: Goal = {
    ...survival,
    skill: "custom",
    monitor_metrics: [],
    exercise: "Antes de aceptar una pelea, explica qué rivales ves.",
    success_criterion: "Anota qué sabías antes de entrar.",
  };
  const fallback = reviewDefinition(goal);
  assert.deepEqual(
    fallback.sections.map((s) => s.kind),
    ["reflections", "moments"],
  );
  assert.match(
    (fallback.sections[0] as { questions: string[] }).questions[0],
    /sabías/,
  );
  const definition = reviewDefinitionSchema.parse({
    version: 1,
    sections: [
      {
        kind: "metrics",
        title: "Súbditos al empezar",
        metric_ids: ["cs_per_min"],
      },
      {
        kind: "moments",
        title: "Momentos para investigar",
        sources: ["objective_events"],
      },
    ],
  });
  const configured: Goal = {
    ...goal,
    evolution_definition: definition,
    evolution_basis: goalReviewBasis(goal),
  };
  const model = evolutionModel(await data([await match(0)], [configured]), {
    champion: "all",
    patch: "all",
    size: 5,
    metric: "auto",
    mode: "mean",
  });
  assert.deepEqual(
    model.metrics.map((m) => m.id),
    ["cs_per_min"],
  );
  assert.equal(
    currentReviewDefinition({ ...configured, exercise: "Otro ejercicio" }),
    null,
  );
  assert.equal(
    reviewDefinitionSchema.safeParse({
      version: 1,
      sections: [...definition.sections, definition.sections[0]],
    }).success,
    false,
  );
});

test("fight selection and late survival use different evidence from the same history", async () => {
  const { reviewDefinition, trainingMoments } =
    await import("../lib/domain/training-review.ts");
  const fights: Goal = {
    ...survival,
    id: "choose-fights",
    focus: "Cuándo pelear",
    skill: "fight_selection",
  };
  const late: Goal = {
    ...survival,
    id: "live-late",
    focus: "Supervivencia tardía",
    skill: "late_survival",
  };
  assert.deepEqual(
    reviewDefinition(fights).sections.map((section) => section.kind),
    ["reflections", "moments"],
  );
  assert.deepEqual(
    reviewDefinition(late).sections.map((section) => section.kind),
    ["metrics", "moments", "reflections"],
  );
  assert.equal(goalMetrics(late).metrics[0].id, "deaths_per_10min_after_20");
  const detail = structuredClone(await base);
  const death = detail.timeline!.player_deaths[0];
  assert.ok(death);
  detail.timeline!.player_deaths = [
    { ...death, event_id: "early-death", timestamp_seconds: 1199 },
    { ...death, event_id: "late-death", timestamp_seconds: 1200 },
  ];
  assert.deepEqual(
    trainingMoments(detail, ["late_player_deaths"]).map(
      (moment) => moment.reference_id,
    ),
    ["late-death"],
  );
});

test("comparison examples represent observed values and stay in their activation blocks", async () => {
  const records = await Promise.all(
    [2, 4, 4, 9, 0, 20, 30, 30, 40, 0].map((deaths, index) =>
      match(index, { metrics: { deaths }, deaths }),
    ),
  );
  const goal = {
    ...survival,
    monitor_metrics: ["deaths"],
    after_game_start_timestamp: records[4].game_start_timestamp,
  };
  const filters = {
    champion: "all",
    patch: "all",
    size: 5,
    metric: "deaths",
    mode: "median" as const,
  };
  const selected = evolutionModel(
    await data(records, [goal]),
    filters,
    goal.id,
  );
  assert.equal(selected.comparison.examples.current?.value, 30);
  assert.equal(
    selected.comparison.examples.current?.match.match_id,
    records[7].match_id,
  );
  assert.equal(selected.comparison.examples.previous?.value, 4);
  assert.equal(
    selected.comparison.examples.previous?.match.match_id,
    records[2].match_id,
  );
  const upcoming = { ...goal, after_game_start_timestamp: Date.now() };
  const pending = evolutionModel(
    await data(records, [upcoming]),
    filters,
    upcoming.id,
  );
  assert.equal(pending.comparison.examples.current, null);
  assert.equal(pending.reviewMatch, undefined);
});

test("coach readings become stale after new matches, corrected metrics, notes or exercise changes, but not reordered JSON", async () => {
  const { evolutionSourceVersion } =
    await import("../lib/domain/training-review.ts");
  const matches = [await match(0)];
  const original = await evolutionSourceVersion(survival, matches, []);
  assert.equal(
    await evolutionSourceVersion(
      survival,
      [{ ...matches[0], note_count: 2 }],
      [],
    ),
    original,
  );
  assert.notEqual(
    await evolutionSourceVersion(survival, [...matches, await match(1)], []),
    original,
  );
  assert.notEqual(
    await evolutionSourceVersion(
      survival,
      [{ ...matches[0], cs_per_min: 2.5 }],
      [],
    ),
    original,
  );
  assert.notEqual(
    await evolutionSourceVersion(
      { ...survival, exercise: "Ejercicio nuevo" },
      matches,
      [],
    ),
    original,
  );
  const note: Annotation = {
    id: "note",
    event_id: null,
    timestamp_seconds: null,
    exercise_applied: null,
    vod_url: null,
    vod_offset_seconds: 0,
    match_id: matches[0].match_id,
    goal_id: survival.id,
    kind: "reflection",
    body: "Entré sin ver al jungla.",
    created_at: "2026-11-03T12:00:00Z",
    updated_at: "2026-11-03T12:00:00Z",
  };
  assert.notEqual(
    await evolutionSourceVersion(survival, matches, [note]),
    original,
  );
  assert.equal(
    await evolutionSourceVersion(survival, matches, [
      { ...note, goal_id: "another-goal" },
    ]),
    original,
  );
  assert.equal(
    await evolutionSourceVersion(
      survival,
      [
        Object.fromEntries(
          Object.entries(matches[0]).reverse(),
        ) as unknown as MatchSummary,
      ],
      [],
    ),
    original,
  );
  assert.equal(
    await evolutionSourceVersion(
      survival,
      [...matches, await match(1, { role: "MIDDLE" })],
      [],
    ),
    original,
  );
});

test("training moments use verified timeline records, never classify an avoidable death from a proxy", async () => {
  const { trainingMoments } = await import("../lib/domain/training-review.ts");
  const detail = structuredClone(await base);
  const moments = trainingMoments(detail, [
    "player_deaths",
    "objective_events",
  ]);
  assert.ok(moments.length > 0 && moments.length <= 3);
  assert.ok(
    moments.every(
      (m) =>
        m.source === "recorded_event" &&
        Number.isFinite(m.seconds) &&
        !/evitable|mala pelea/i.test(m.label),
    ),
  );
  detail.timeline!.data_quality.valid_for_event_metrics = false;
  assert.deepEqual(trainingMoments(detail, ["player_deaths"]), []);
});
