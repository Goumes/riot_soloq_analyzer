import type { CohortStats, Goal, MatchSummary } from "./types.ts";
const numeric = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v);
export function eligibleMatches(matches: MatchSummary[]) {
  return [
    ...new Map(
      matches
        .filter((m) => m.data_quality.eligible_for_coaching)
        .map((m) => [m.match_id, m]),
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
    const v = matches
      .map((m) => m.metrics[key])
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
    const eligible = matches.filter(
      (m) => numeric(m.metrics[key]) && m.game_duration_seconds > start,
    );
    const seconds = eligible.reduce(
      (n, m) => n + m.game_duration_seconds - start,
      0,
    );
    return seconds
      ? (eligible.reduce((n, m) => n + (m.metrics[key] || 0), 0) * 600) /
          seconds
      : null;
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
export function compareWindows(input: MatchSummary[], size = 10) {
  if (!Number.isInteger(size) || size < 1)
    throw new Error("El tamaño del bloque debe ser positivo.");
  const ordered = eligibleMatches(input).sort(
    (a, b) =>
      a.game_start_timestamp - b.game_start_timestamp ||
      a.match_id.localeCompare(b.match_id),
  );
  const current = cohortStats(ordered.slice(-size));
  const reference = cohortStats(ordered.slice(-size * 2, -size));
  const delta: Record<string, number | null> = {};
  for (const k of new Set([
    ...Object.keys(current.metrics),
    ...Object.keys(reference.metrics),
  ])) {
    const a = reference.metrics[k]?.mean,
      b = current.metrics[k]?.mean;
    delta[k] = numeric(a) && numeric(b) ? b - a : null;
  }
  return { current, reference, delta, overlap: 0 };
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
