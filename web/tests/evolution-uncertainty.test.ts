import assert from "node:assert/strict";
import test from "node:test";
import { metricComparison } from "../lib/domain/evolution.ts";
import { trainingMetric } from "../lib/domain/training-metrics.ts";
import type { MatchSummary } from "../lib/domain/types.ts";

const cs = trainingMetric("cs_per_min")!;
const hour = 3_600_000;
const start = 1_700_000_000_000;

function matches(
  previous: number[][],
  current: number[][],
  boundaryGap = 4 * hour,
): MatchSummary[] {
  let timestamp = start;
  return previous.concat(current).flatMap((values, sessionIndex) =>
    values.map((value, matchIndex) => {
      timestamp += matchIndex
        ? hour
        : sessionIndex === previous.length
          ? boundaryGap
          : 4 * hour;
      return {
        match_id: `EUW1_${timestamp}`,
        game_start_timestamp: timestamp,
        game_duration_seconds: 1200,
        game_duration_minutes: 20,
        role: "BOTTOM",
        champion: "Xayah",
        patch: "16.21",
        queue_id: 420,
        side: "BLUE",
        win: true,
        kills: 0,
        deaths: 0,
        assists: 0,
        cs: value * 20,
        cs_per_min: value,
        damage_per_min: null,
        gold: null,
        turret_damage: null,
        kill_participation_percent: null,
        team_id: 100,
        participant_id: 1,
        items: [],
        timeline_available: false,
        checkpoint_deltas: {},
        metrics: { cs_per_min: value },
        data_quality: { eligible_for_coaching: true, exclusion_reasons: [] },
      };
    }),
  );
}

const spaced = (offset: number) =>
  Array.from({ length: 20 }, (_, index) => [offset + index / 2]);

function reason(result: ReturnType<typeof metricComparison>) {
  const { uncertainty } = result;
  assert.equal(uncertainty?.status, "insufficient");
  return uncertainty.reason;
}

test("CS/min uncertainty uses exact binomial order statistics for twenty sessions", () => {
  const all = matches(spaced(0), spaced(1));
  const result = metricComparison(
    all,
    cs,
    20,
    "median",
    all[19].game_start_timestamp,
  );
  assert.equal(result.previous.n, 20);
  assert.equal(result.current.n, 20);
  assert.equal(result.delta, 1);
  assert.equal(result.previousMatches[0].match_id, all[19].match_id);
  assert.equal(result.currentMatches.at(-1)?.match_id, all[20].match_id);
  const uncertainty = result.uncertainty;
  assert.equal(uncertainty?.status, "available");
  assert.equal(uncertainty.estimate, 1);
  assert.equal(uncertainty.previous_sessions, 20);
  assert.equal(uncertainty.current_sessions, 20);
  // The fifth order statistic leaves 6196/2^20 in each tail.
  // The sixth leaves 21700/2^20, above the 0.0125 limit.
  assert.deepEqual(uncertainty.interval, {
    lower: -4.5,
    upper: 6.5,
    confidence_level: 0.95,
  });
});

test("CS/min uncertainty weights sessions equally and keeps a zero observation", () => {
  const previous = [
    Array<number>(13).fill(0),
    ...[2, 3, 4, 5, 6, 7, 8].map((n) => [n]),
  ];
  const current = [
    ...[2, 3, 4, 5, 6, 7, 8].map((n) => [n]),
    Array<number>(13).fill(9),
  ];
  const result = metricComparison(matches(previous, current), cs, 20, "median");
  assert.equal(result.delta, 9);
  const uncertainty = result.uncertainty;
  assert.equal(uncertainty?.status, "available");
  assert.equal(uncertainty.estimate, 1);
  assert.equal(uncertainty.previous_sessions, 8);
  assert.equal(uncertainty.current_sessions, 8);
  // With eight sessions only the min/max interval satisfies the tail limit.
  assert.deepEqual(uncertainty.interval, {
    lower: -6,
    upper: 9,
    confidence_level: 0.95,
  });
});

test("short, missing and mixed samples retain the descriptive comparison only", () => {
  const all = matches(spaced(0), spaced(1));
  for (const size of [5, 10]) {
    const short = metricComparison(all, cs, size, "median");
    assert.ok(short.enough);
    assert.match(reason(short), /dos bloques completos de 20/);
  }
  const incomplete = metricComparison(all.slice(1), cs, 20, "median");
  assert.equal(incomplete.delta, null);
  assert.equal(incomplete.uncertainty?.status, "insufficient");

  const invalidValues: Partial<MatchSummary>[] = [
    { cs_per_min: null, metrics: {} },
    { cs_per_min: -1, metrics: { cs_per_min: -1 } },
    { game_duration_seconds: 0 },
  ];
  for (const change of invalidValues) {
    const partial = metricComparison(
      [{ ...all[0], ...change }, ...all.slice(1)],
      cs,
      20,
      "median",
    );
    assert.ok(partial.enough);
    assert.match(reason(partial), /valor válido de CS\/min/);
    assert.ok(!("interval" in partial.uncertainty!));
  }

  for (const change of [
    { champion: "Ashe" },
    { patch: "16.22" },
    { role: "MIDDLE" },
    { queue_id: undefined },
  ]) {
    const mixed = metricComparison(
      [{ ...all[0], ...change }, ...all.slice(1)],
      cs,
      20,
      "median",
    );
    assert.ok(mixed.enough);
    assert.match(reason(mixed), /cola Solo\/Dúo confirmada/);
  }
  assert.equal(metricComparison(all, cs, 20, "mean").uncertainty, null);
  assert.equal(
    metricComparison(all, trainingMetric("deaths")!, 20, "median").uncertainty,
    null,
  );
});

test("even balanced mixtures, shared sessions and unresolved dispersion are ineligible", () => {
  const separate = matches(spaced(0), spaced(1), 4 * hour);
  const evenlyMixed = separate.map((match, index) =>
    index % 20 === 0 ? { ...match, champion: "Ashe" } : match,
  );
  const mixed = metricComparison(evenlyMixed, cs, 20, "median");
  assert.equal(mixed.mixed, false);
  assert.equal(mixed.uncertainty?.status, "insufficient");

  const overlappingSessions = matches(spaced(0), spaced(1), 4 * hour - 1);
  for (const boundary of [
    undefined,
    overlappingSessions[19].game_start_timestamp,
  ]) {
    const result = metricComparison(
      overlappingSessions,
      cs,
      20,
      "median",
      boundary,
    );
    assert.equal(result.delta, 1);
    assert.match(reason(result), /separados por al menos cuatro horas/);
  }

  const a = Array<number>(20).fill(4);
  const b = Array<number>(20).fill(5);
  const sevenSessions = [a.slice(0, 14), ...a.slice(14).map((n) => [n])];
  const concentrated = metricComparison(
    matches(sevenSessions, spaced(1)),
    cs,
    20,
    "median",
  );
  assert.match(
    reason(concentrated),
    /Hay 7 en el anterior y 20 en el reciente/,
  );

  const tied = metricComparison(
    matches(
      a.map((n) => [n]),
      b.map((n) => [n]),
    ),
    cs,
    20,
    "median",
  );
  assert.equal(tied.delta, 1);
  assert.match(reason(tied), /poca dispersión/);
});
