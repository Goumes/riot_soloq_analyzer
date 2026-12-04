import { COACHING_QUEUE_ID, quantile } from "./analytics.ts";
import { trainingRoleSchema } from "./profiles.ts";
import { metricValue, trainingMetric } from "./training-metrics.ts";
import type { MatchSummary } from "./types.ts";

const csPerMinute = trainingMetric("cs_per_min")!;
const matchesPerBlock = 20;
const sessionsPerBlock = 8;
const sessionGap = 4 * 60 * 60 * 1000;
const confidenceLevel = 0.95;

const median = (sorted: number[]) => quantile(sorted, 0.5)!;

function medianInterval(sorted: number[]) {
  const n = sorted.length;
  // Two tails for each of the two medians in the Bonferroni interval.
  const tailLimit = (1 - confidenceLevel) / 4;
  let probability = 2 ** -n;
  let tail = probability;
  let index = 0;
  while (true) {
    probability *= (n - index) / (index + 1);
    if (tail + probability > tailLimit) break;
    tail += probability;
    index++;
  }
  return { lower: sorted[index], upper: sorted[n - index - 1] };
}

function sessionMedians(newestFirst: MatchSummary[]) {
  const sessions: number[][] = [];
  let lastStart = -Infinity;
  for (const match of [...newestFirst].reverse()) {
    const value = metricValue(match, csPerMinute);
    if (
      value === null ||
      !Number.isFinite(match.game_duration_seconds) ||
      match.game_duration_seconds <= 0
    )
      return null;
    if (match.game_start_timestamp - lastStart >= sessionGap) sessions.push([]);
    sessions.at(-1)!.push(value);
    lastStart = match.game_start_timestamp;
  }
  return sessions
    .map((values) => median(values.sort((a, b) => a - b)))
    .sort((a, b) => a - b);
}

const insufficient = (reason: string) => ({
  status: "insufficient" as const,
  reason,
});

/** Both inputs are the selected, deduplicated Evolution blocks in descending start order. */
export function csPerMinuteUncertainty(
  previous: MatchSummary[],
  current: MatchSummary[],
) {
  if (previous.length !== matchesPerBlock || current.length !== matchesPerBlock)
    return insufficient("Se necesitan dos bloques completos de 20 partidas.");

  const scope = previous[0];
  if (
    !scope.champion?.trim() ||
    !/^\d+\.\d+$/.test(scope.patch) ||
    !trainingRoleSchema.safeParse(scope.role).success ||
    [...previous, ...current].some(
      (match) =>
        match.queue_id !== COACHING_QUEUE_ID ||
        match.champion !== scope.champion ||
        match.patch !== scope.patch ||
        match.role !== scope.role,
    )
  )
    return insufficient(
      "Ambos bloques deben tener un mismo campeón, rol y parche, con cola Solo/Dúo confirmada.",
    );

  const earlier = sessionMedians(previous);
  const later = sessionMedians(current);
  if (!earlier || !later)
    return insufficient("Cada partida debe tener un valor válido de CS/min.");

  if (
    current.at(-1)!.game_start_timestamp - previous[0].game_start_timestamp <
    sessionGap
  )
    return insufficient(
      "Los bloques deben estar separados por al menos cuatro horas entre inicios de partida.",
    );

  if (earlier.length < sessionsPerBlock || later.length < sessionsPerBlock)
    return insufficient(
      `Se necesitan al menos ocho sesiones por bloque. Hay ${earlier.length} en el anterior y ${later.length} en el reciente.`,
    );

  const baseline = medianInterval(earlier);
  const recent = medianInterval(later);
  const lower = recent.lower - baseline.upper;
  const upper = recent.upper - baseline.lower;
  if (lower === upper)
    return insufficient(
      "Los valores observados ofrecen poca dispersión para mostrar un intervalo.",
    );

  return {
    status: "available" as const,
    method: "binomial_order_statistics_bonferroni",
    method_label:
      "Intervalo binomial de medianas por sesión con ajuste de Bonferroni.",
    estimate: median(later) - median(earlier),
    interval: { lower, upper, confidence_level: confidenceLevel },
    unit: csPerMinute.unit,
    sample_unit: "observed_session",
    previous_sessions: earlier.length,
    current_sessions: later.length,
    limitations:
      "El intervalo supone sesiones independientes y comparables dentro de cada bloque. Cuatro horas entre inicios solo separan las sesiones observadas. El resultado depende de las partidas registradas y describe una asociación entre períodos. El rival, la duración y otras condiciones de juego también pueden influir.",
  };
}
