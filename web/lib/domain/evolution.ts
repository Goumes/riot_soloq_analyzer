import { summarizeMetricProvenance } from "./analysis-provenance.ts";
import { eligibleMatches, goalProgress, quantile } from "./analytics.ts";
import { csPerMinuteUncertainty } from "./evolution-uncertainty.ts";
import { trainingRole } from "./profiles.ts";
import { reviewDefinition } from "./training-review.ts";
import {
  goalMetrics,
  metricValue,
  trainingMetric,
  type TrainingMetric,
} from "./training-metrics.ts";
import type { Annotation, AppBootstrap, Goal, MatchSummary } from "./types.ts";

export const DEFAULT_EVOLUTION_FILTERS = {
  champion: "all",
  patch: "all",
  size: 5,
  metric: "auto",
  mode: "median",
} as const;

const ordered = (matches: MatchSummary[]) =>
  eligibleMatches(matches).sort(
    (a, b) =>
      b.game_start_timestamp - a.game_start_timestamp ||
      b.match_id.localeCompare(a.match_id),
  );
export function metricTrajectory(
  matches: MatchSummary[],
  metric: TrainingMetric,
  limit = 40,
) {
  const points = ordered(matches)
    .slice(0, limit)
    .reverse()
    .map((match, index) => ({
      index: index + 1,
      value: metricValue(match, metric),
      match,
    }));
  const values = points.flatMap((point) =>
    point.value === null ? [] : [point.value],
  );
  return {
    points,
    valid: values.length,
    constant: values.length > 1 && values.every((value) => value === values[0]),
    value: values[0] ?? null,
  };
}
export function activeTrainingGoals(data: Pick<AppBootstrap, "context">) {
  const role = trainingRole(data.context);
  return (
    data.context?.active_goals.filter(
      (goal) => goal.status === "active" && (!goal.role || goal.role === role),
    ) ?? []
  );
}
export function practiceEvidence(
  goal: Goal,
  matches: MatchSummary[],
  annotations: Annotation[],
) {
  const progress = goalProgress(goal, matches);
  const known = new Set(progress.match_ids);
  const latest = new Map<string, Annotation>();
  for (const note of [...annotations].sort(
    (a, b) =>
      a.updated_at.localeCompare(b.updated_at) || a.id.localeCompare(b.id),
  ))
    if (
      note.goal_id === goal.id &&
      known.has(note.match_id) &&
      (!goal.agreement || note.practice?.agreementId === goal.agreement.id)
    ) {
      const old = latest.get(note.match_id);
      // An unevaluated new note does not erase a previous explicit declaration.
      if (
        !old ||
        note.exercise_applied !== null ||
        old.exercise_applied === null
      )
        latest.set(note.match_id, note);
    }
  return {
    ...progress,
    ...(goal.agreement && {
      declarations: {
        tried: [...latest.values()].filter(
          (n) => n.practice?.response === "tried",
        ).length,
        skipped: [...latest.values()].filter(
          (n) => n.practice?.response === "skipped",
        ).length,
        no_opportunity: [...latest.values()].filter(
          (n) => n.practice?.response === "no-opportunity",
        ).length,
        unanswered: known.size - latest.size,
      },
    }),
    reviewed: latest.size,
    applied: [...latest.values()].filter(
      (note) => note.exercise_applied === true,
    ).length,
    notApplied: [...latest.values()].filter(
      (note) => note.exercise_applied === false,
    ).length,
    evaluated: [...latest.values()].filter(
      (note) => note.exercise_applied !== null,
    ).length,
    reviewedMatchIds: [...latest.keys()],
  };
}
export function metricSample(
  matches: MatchSummary[],
  metric: TrainingMetric,
  mode: "mean" | "median",
) {
  const observations = matches.flatMap((match) => {
    const value = metricValue(match, metric);
    return value === null ? [] : [{ match, value }];
  });
  const values = observations.map((point) => point.value).sort((a, b) => a - b);
  const exposure = metric.numerator
    ? observations.reduce(
        (sum, { match }) =>
          sum + match.game_duration_seconds - metric.phaseStart!,
        0,
      )
    : null;
  const value = !values.length
    ? null
    : metric.numerator
      ? observations.reduce(
          (sum, point) =>
            sum +
            point.value *
              (point.match.game_duration_seconds - metric.phaseStart!),
          0,
        ) / exposure!
      : mode === "median"
        ? quantile(values, 0.5)
        : values.reduce((sum, value) => sum + value, 0) / values.length;
  return {
    value,
    n: values.length,
    matchIds: observations.map((point) => point.match.match_id),
    exposureMinutes: exposure === null ? null : exposure / 60,
  };
}

function representativeObservation(
  matches: MatchSummary[],
  metric: TrainingMetric,
  aggregate: number | null,
) {
  if (aggregate === null) return null;
  let closest: { match: MatchSummary; value: number } | null = null;
  for (const match of matches) {
    const value = metricValue(match, metric);
    if (
      value !== null &&
      (!closest ||
        Math.abs(value - aggregate) < Math.abs(closest.value - aggregate))
    )
      closest = { match, value };
  }
  return closest;
}

export function metricComparison(
  matches: MatchSummary[],
  metric: TrainingMetric,
  size: number,
  mode: "mean" | "median",
  afterTimestamp?: number | null,
) {
  const records = ordered(matches);
  const currentMatches = (
    afterTimestamp === undefined
      ? records
      : afterTimestamp === null
        ? []
        : records.filter((match) => match.game_start_timestamp > afterTimestamp)
  ).slice(0, size);
  const previousMatches =
    afterTimestamp === undefined
      ? records.slice(size, size * 2)
      : afterTimestamp === null
        ? []
        : records
            .filter((match) => match.game_start_timestamp <= afterTimestamp)
            .slice(0, size);
  const current = metricSample(currentMatches, metric, mode),
    previous = metricSample(previousMatches, metric, mode);
  const exposureEnough =
    !metric.numerator ||
    ((current.exposureMinutes ?? 0) >= 10 &&
      (previous.exposureMinutes ?? 0) >= 10);
  const enough =
    exposureEnough &&
    currentMatches.length === size &&
    previousMatches.length === size &&
    current.n >= 5 &&
    previous.n >= 5 &&
    current.n / size >= 0.8 &&
    previous.n / size >= 0.8;
  const composition = (records: MatchSummary[], key: "champion" | "patch") =>
    JSON.stringify(
      [...new Set(records.map((match) => match[key]))]
        .sort()
        .map((value) => [
          value,
          records.filter((match) => match[key] === value).length /
            records.length,
        ]),
    );
  const validCurrent = currentMatches.filter((match) =>
    current.matchIds.includes(match.match_id),
  );
  const validPrevious = previousMatches.filter((match) =>
    previous.matchIds.includes(match.match_id),
  );
  const mixed =
    validCurrent.length > 0 &&
    validPrevious.length > 0 &&
    (composition(validCurrent, "champion") !==
      composition(validPrevious, "champion") ||
      composition(validCurrent, "patch") !==
        composition(validPrevious, "patch"));
  const delta =
    enough && current.value !== null && previous.value !== null
      ? current.value - previous.value
      : null;
  const reason =
    afterTimestamp === null
      ? "Indica cuándo empezaste el objetivo para distinguir las partidas de referencia y las de práctica."
      : !currentMatches.length && afterTimestamp !== undefined
        ? "Aún faltan partidas con estos filtros después de iniciar el objetivo."
        : !previousMatches.length
          ? afterTimestamp === undefined
            ? "Todavía no hay un bloque anterior con estos filtros."
            : "Aún faltan partidas con estos filtros en la línea base del objetivo."
          : !enough
            ? `Necesitamos dos bloques completos de ${size} partidas, al menos cinco con este dato en cada bloque y ese dato en al menos el 80 % de las partidas.${metric.numerator ? " Además, cada bloque debe aportar al menos diez minutos de esta fase." : ""} Todavía no hay datos suficientes para valorar el cambio.`
            : mixed
              ? "Has jugado con distintos campeones o parches en cada grupo. Eso puede influir en el resultado; revisa también tus jugadas."
              : "Comparamos partidas distintas con estos filtros. Revisa tus notas para entender qué cambió en tu forma de jugar.";
  return {
    current,
    previous,
    currentMatches,
    previousMatches,
    examples: {
      current: representativeObservation(currentMatches, metric, current.value),
      previous: representativeObservation(
        previousMatches,
        metric,
        previous.value,
      ),
    },
    delta,
    enough,
    mixed,
    reason,
    provenance: summarizeMetricProvenance(
      [...validPrevious, ...validCurrent],
      metric.id,
    ),
    uncertainty:
      metric.id === "cs_per_min" && mode === "median"
        ? csPerMinuteUncertainty(previousMatches, currentMatches)
        : null,
  };
}
export function evolutionModel(
  data: Pick<AppBootstrap, "context" | "matches" | "annotations" | "sessions">,
  filters: {
    champion: string;
    patch: string;
    size: number;
    metric: string;
    mode: "mean" | "median";
  },
  goalId?: string,
) {
  const role = trainingRole(data.context);
  const all = ordered(data.matches).filter((match) => match.role === role);
  const goals = activeTrainingGoals(data);
  const goal =
    goalId === "general"
      ? undefined
      : goals.find((goal) => goal.id === goalId) || goals[0];
  const champions = [...new Set(all.map((match) => match.champion))].sort();
  const patches = [...new Set(all.map((match) => match.patch))]
    .sort()
    .reverse();
  const champion =
    goal?.champion ||
    (champions.includes(filters.champion) ? filters.champion : "all");
  const patch = patches.includes(filters.patch) ? filters.patch : "all";
  const matches = all.filter(
    (match) =>
      (champion === "all" || match.champion === champion) &&
      (patch === "all" || match.patch === patch),
  );
  const plan = goal ? goalMetrics(goal) : null;
  const general = [
    role === "UTILITY" ? "vision_score_per_min" : "cs_per_min",
    "deaths",
    "kill_participation_percent",
  ].map((id) => trainingMetric(id)!);
  const definitionMetrics = goal
    ? reviewDefinition(goal).sections.find((s) => s.kind === "metrics")
    : undefined;
  const configured =
    definitionMetrics?.kind === "metrics"
      ? definitionMetrics.metric_ids.map((id) => trainingMetric(id)!)
      : [];
  const metrics = configured.length ? configured : general;
  const selected =
    metrics.find((metric) => metric.id === filters.metric) ||
    (!goal
      ? metrics.find((metric) =>
          matches.some((match) => metricValue(match, metric) !== null),
        )
      : undefined) ||
    metrics[0];
  const comparison = metricComparison(
    matches,
    selected,
    filters.size,
    filters.mode,
    goal ? (goal.after_game_start_timestamp ?? null) : undefined,
  );
  const practice = goal
    ? practiceEvidence(
        goal,
        goal.agreement ? data.matches : all,
        data.annotations,
      )
    : null;
  const practicedIds = practice && new Set(practice.match_ids);
  const practicedMatches = practicedIds
    ? matches.filter((match) => practicedIds.has(match.match_id))
    : matches;
  const reviewMatch =
    practicedMatches.find(
      (match) =>
        !data.annotations.some(
          (note) =>
            note.match_id === match.match_id &&
            (!goal || note.goal_id === goal.id),
        ),
    ) || practicedMatches[0];
  const previousSession = data.sessions
    .filter((session) => !goal || session.goal_ids.includes(goal.id))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  return {
    role,
    all,
    goals,
    goal,
    champions,
    patches,
    champion,
    patch,
    matches,
    metrics,
    selected,
    comparison,
    practice,
    plan,
    reviewMatch,
    previousSession,
    comparisonIds: [
      ...comparison.currentMatches,
      ...comparison.previousMatches,
    ].map((match) => match.match_id),
    filterWasReset:
      (champion !== filters.champion && !goal?.champion) ||
      patch !== filters.patch,
  };
}
