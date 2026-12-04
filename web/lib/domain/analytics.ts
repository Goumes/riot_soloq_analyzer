import type { CohortStats, Goal, MatchSummary } from "./types.ts";
import {
  hasReliableTimeline,
  isDeathCounter,
  metricValue,
  observedDeathCounter,
  trainingMetric,
} from "./training-metrics.ts";
const numeric = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v);
export const COACHING_QUEUE_ID = 420;
export function isMatchTimestamp(value: unknown): value is number {
  return (
    numeric(value) &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= 8.64e15
  );
}
/** Old backups may lack the queue. Known other queues remain available for review. */
export function isCoachingMatch(match: MatchSummary) {
  return (
    match.data_quality.eligible_for_coaching &&
    isMatchTimestamp(match.game_start_timestamp) &&
    (match.queue_id == null || match.queue_id === COACHING_QUEUE_ID)
  );
}
export function eligibleMatches(matches: MatchSummary[]) {
  return [
    ...new Map(
      matches.filter(isCoachingMatch).map((m) => [m.match_id, m]),
    ).values(),
  ];
}
export function quantile(sorted: number[], q: number): number | null {
  if (!sorted.length) return null;
  const i = (sorted.length - 1) * q,
    l = Math.floor(i),
    r = Math.ceil(i);
  return sorted[l] + (sorted[r] - sorted[l]) * (i - l);
}
export function cohortStats(input: MatchSummary[]): CohortStats {
  const matches = eligibleMatches(input);
  const keys = new Set(matches.flatMap((m) => Object.keys(m.metrics)));
  const metrics: CohortStats["metrics"] = {};
  for (const key of keys) {
    const definition = trainingMetric(key);
    const deathCounter = isDeathCounter(key);
    const v = matches
      .map((match) => {
        if (definition?.checkpoint !== undefined) {
          return metricValue(match, definition);
        }
        return deathCounter
          ? observedDeathCounter(match, key)
          : match.metrics[key];
      })
      .filter(numeric)
      .sort((a, b) => a - b);
    metrics[key] = {
      n: v.length,
      mean: v.length ? v.reduce((a, b) => a + b, 0) / v.length : null,
      median: quantile(v, 0.5),
      p25: quantile(v, 0.25),
      p75: quantile(v, 0.75),
    };
  }
  const rate = (start: number, key: string) => {
    let count = 0,
      seconds = 0;
    for (const match of matches) {
      const value = observedDeathCounter(match, key);
      if (
        hasReliableTimeline(match) &&
        value !== null &&
        match.game_duration_seconds > start
      ) {
        count += value;
        seconds += match.game_duration_seconds - start;
      }
    }
    return seconds ? (count * 600) / seconds : null;
  };
  return {
    n: matches.length,
    wins: matches.filter((m) => m.win).length,
    winrate: matches.length
      ? (matches.filter((m) => m.win).length * 100) / matches.length
      : null,
    metrics,
    death_rates: {
      post14: rate(840, "deaths_after_14"),
      post20: rate(1200, "deaths_at_or_after_20"),
    },
    match_ids: matches.map((m) => m.match_id),
  };
}
export function goalProgress(goal: Goal, matches: MatchSummary[]) {
  const activation = goal.after_game_start_timestamp;
  const hasActivation = numeric(activation);
  const eligible = eligibleMatches(matches)
    .filter(
      (m) =>
        hasActivation &&
        m.game_start_timestamp > activation &&
        (!goal.champion || m.champion === goal.champion) &&
        (!goal.role || m.role === goal.role),
    )
    .sort((a, b) => a.game_start_timestamp - b.game_start_timestamp);
  const horizon = goal.review_after_games;
  const validHorizon =
    numeric(horizon) && Number.isInteger(horizon) && horizon > 0;
  return {
    count: hasActivation ? eligible.length : null,
    eligible_matches_since_activation: hasActivation ? eligible.length : null,
    match_ids: eligible.map((m) => m.match_id),
    review_due:
      hasActivation && validHorizon && goal.status === "active"
        ? eligible.length >= horizon
        : null,
    remaining:
      hasActivation && validHorizon && goal.status === "active"
        ? Math.max(0, horizon - eligible.length)
        : null,
    review_batch_match_ids: validHorizon
      ? eligible.slice(0, horizon).map((m) => m.match_id)
      : [],
  };
}
