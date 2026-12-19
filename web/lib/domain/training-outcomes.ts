import { z } from "zod";
import {
  COACHING_QUEUE_ID,
  isCoachingMatch,
  isMatchTimestamp,
} from "./analytics.ts";
import { trainingRoleSchema, type TrainingRole } from "./profiles.ts";
import {
  goalMetrics,
  metricValue,
  trainingMetric,
} from "./training-metrics.ts";
import type { Goal, MatchSummary } from "./types.ts";

const size = 10;
const sessionGap = 4 * 3_600_000;
const deaths = trainingMetric("deaths")!;
const stamp = z.number().refine(isMatchTimestamp);
const count = z.number().int().nonnegative();
const pointSchema = z.strictObject({
  id: z.string().min(1).max(150),
  start: stamp,
  deaths: count.nullable(),
  champion: z.string(),
  patch: z.string(),
  source: z.string().nullable(),
});
type Point = z.infer<typeof pointSchema>;
const sampleSchema = z.strictObject({
  points: z.array(pointSchema).max(size),
  excluded: count,
});
type Sample = z.infer<typeof sampleSchema>;
const exerciseSchema = z.string().trim().min(3).max(500);
const reviewSchema = z.strictObject({
  at: stamp,
  since: stamp,
  samples: z.tuple([sampleSchema, sampleSchema, sampleSchema]),
  exercise: z.string(),
  action: z.enum(["record", "continue", "adjust", "close"]),
  nextExercise: exerciseSchema.optional(),
  request: z.string().min(1),
});
export type OutcomeReview = z.infer<typeof reviewSchema>;
const rules = {
  version: 1,
  metric: "deaths",
  unit: "muertes por partida",
  direction: "down",
  threshold: 1,
  size,
  queue: COACHING_QUEUE_ID,
} as const;
const order = (a: Point, b: Point) =>
  a.start - b.start || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
export const outcomeSchema = z
  .strictObject({
    version: z.literal(rules.version),
    metric: z.literal(rules.metric),
    unit: z.literal(rules.unit),
    direction: z.literal(rules.direction),
    threshold: z.literal(rules.threshold),
    size: z.literal(size),
    queue: z.literal(COACHING_QUEUE_ID),
    role: trainingRoleSchema,
    champion: z.string().nullable(),
    started: stamp,
    baseline: sampleSchema,
    startRequest: z.string().min(1),
    reviews: z.array(reviewSchema),
  })
  .refine((value) => {
    const base = value.baseline.points;
    if (
      base.length !== size ||
      new Set(base.map((p) => p.id)).size !== size ||
      base.some(
        (p, i) =>
          p.deaths === null ||
          p.start > value.started ||
          (i > 0 && order(base[i - 1], p) >= 0),
      )
    )
      return false;
    let since = value.started,
      last = since;
    const requests = new Set([value.startRequest]);
    let exercise: string | undefined;
    let closed = false;
    for (const review of value.reviews) {
      const [reference, first, second] = review.samples;
      const points = first.points.concat(second.points);
      if (
        closed ||
        (review.action === "adjust") !== (review.nextExercise !== undefined) ||
        (review.nextExercise !== undefined &&
          review.nextExercise.trim() === review.exercise.trim()) ||
        (exercise !== undefined && exercise !== review.exercise) ||
        requests.has(review.request) ||
        review.since !== since ||
        review.at < last ||
        reference.points.length !== size ||
        reference.points.some(
          (p, i) => p.id !== base[i].id || p.start !== base[i].start,
        ) ||
        (first.points.length < size && second.points.length > 0) ||
        new Set([...base, ...points].map((p) => p.id)).size !==
          size + points.length ||
        points.some(
          (p, i) =>
            p.start <= since ||
            p.start > review.at ||
            (i > 0 && order(points[i - 1], p) >= 0),
        )
      )
        return false;
      closed = review.action === "close";
      exercise = review.nextExercise ?? review.exercise;
      requests.add(review.request);
      last = review.at;
      if (review.action !== "record") since = last;
    }
    return true;
  });
export type Outcome = z.infer<typeof outcomeSchema>;

export function validOutcomeGoal(goal: Goal) {
  if (goal.agreement !== undefined) return false;
  const parsed = outcomeSchema.safeParse(goal.outcome);
  if (!parsed.success) return false;
  const outcome = parsed.data;
  const last = outcome.reviews.at(-1);
  return (
    (!goal.role || goal.role === outcome.role) &&
    (goal.champion || null) === outcome.champion &&
    (!last || (last.nextExercise ?? last.exercise) === (goal.exercise ?? "")) &&
    (last?.action === "close"
      ? goal.status === "completed"
      : ["active", "paused"].includes(goal.status))
  );
}

export function canTrackDeaths(goal: Goal) {
  if (goal.agreement !== undefined) return false;
  return (
    goal.skill === "survival" ||
    goalMetrics(goal).metrics.some((m) => m.id === "deaths")
  );
}

function cohort(
  matches: MatchSummary[],
  role: TrainingRole,
  champion: string | null,
) {
  const rows = new Map<string, Point & { eligible: boolean }>();
  for (const match of matches) {
    if (
      match.role !== role ||
      (champion && match.champion !== champion) ||
      !isMatchTimestamp(match.game_start_timestamp)
    )
      continue;
    const value = metricValue(match, deaths);
    rows.set(match.match_id, {
      id: match.match_id,
      start: match.game_start_timestamp,
      eligible:
        isCoachingMatch(match) &&
        match.queue_id === COACHING_QUEUE_ID &&
        Number.isFinite(match.game_duration_seconds) &&
        match.game_duration_seconds > 0,
      deaths: value !== null && Number.isSafeInteger(value) ? value : null,
      champion: match.champion,
      patch: match.patch,
      source: match.evidence_version ?? null,
    });
  }
  return rows;
}

function sample(
  rows: Iterable<Point & { eligible: boolean }>,
  limit: number,
): Sample {
  const points: Point[] = [];
  let excluded = 0;
  for (const { eligible, ...point } of rows) {
    if (!eligible) {
      excluded++;
      continue;
    }
    points.push(point);
    if (points.length === limit) break;
  }
  return { points, excluded };
}

export function startOutcome(
  goal: Goal,
  matches: MatchSummary[],
  role: TrainingRole,
  started: number,
  startRequest: string,
): Outcome | null {
  if (
    !canTrackDeaths(goal) ||
    goal.status !== "active" ||
    (goal.role && goal.role !== role)
  )
    return null;
  const champion = goal.champion || null;
  const rows = cohort(matches, role, champion);
  const baseline = sample(
    [...rows.values()]
      .filter((p) => p.start <= started)
      .sort(order)
      .reverse(),
    size,
  );
  if (
    baseline.points.length < size ||
    baseline.points.some((p) => p.deaths === null)
  )
    return null;
  baseline.points.reverse();
  return {
    ...rules,
    role,
    champion,
    started,
    baseline,
    startRequest,
    reviews: [],
  };
}

export function outcomeSince(outcome: Outcome) {
  return (
    outcome.reviews.findLast((r) => r.action !== "record")?.at ??
    outcome.started
  );
}

export function currentSamples(
  outcome: Outcome,
  matches: MatchSummary[],
  now = Date.now(),
): OutcomeReview["samples"] {
  const rows = cohort(matches, outcome.role, outcome.champion);
  const baseline = {
    excluded: outcome.baseline.excluded,
    points: outcome.baseline.points.map((original) => {
      const match = rows.get(original.id);
      rows.delete(original.id);
      if (!match?.eligible || match.start !== original.start)
        return { ...original, deaths: null, source: null };
      const { eligible: _, ...point } = match;
      return point;
    }),
  };
  const since = outcomeSince(outcome);
  const ordered = [...rows.values()]
    .filter((p) => p.start > since && p.start <= now)
    .sort(order);
  const first = sample(ordered, size);
  const second = sample(
    ordered.slice(first.points.length + first.excluded),
    size,
  );
  return [baseline, first, second];
}

function block({ points, excluded }: Sample) {
  const values = points.flatMap((p) => (p.deaths === null ? [] : [p.deaths]));
  const total = values.reduce((sum, n) => sum + n, 0);
  return {
    games: points.length,
    valid: values.length,
    excluded,
    total: values.length ? total : null,
    mean: values.length ? total / values.length : null,
    sessions: points.filter(
      (p, i) => i === 0 || p.start - points[i - 1].start >= sessionGap,
    ).length,
    from: points[0]?.start ?? null,
    to: points.at(-1)?.start ?? null,
    champions: [...new Set(points.map((p) => p.champion))],
    patches: [...new Set(points.map((p) => p.patch))],
    citations: points.map((p) => ({
      match_id: p.id,
      version: p.source,
      valid: p.deaths !== null,
    })),
  };
}

export function outcomeReport([
  baseline,
  first,
  second,
]: OutcomeReview["samples"]) {
  const blocks = [block(baseline), block(first), block(second)];
  const complete = blocks.every((b) => b.valid === size);
  const sharedSession = blocks
    .slice(1)
    .some(
      (b, i) =>
        b.from !== null &&
        blocks[i].to !== null &&
        b.from - blocks[i].to! < sessionGap,
    );
  const reductions = blocks
    .slice(1)
    .map((b) =>
      b.valid === size && blocks[0].valid === size
        ? (blocks[0].total! - b.total!) / size
        : null,
    );
  const enoughSessions = !sharedSession && blocks.every((b) => b.sessions >= 2);
  const reached = reductions.filter(
    (v) => v !== null && v >= rules.threshold,
  ).length;
  const result = !complete
    ? "insufficient"
    : !enoughSessions
      ? "dependent"
      : reached === 2
        ? "repeated"
        : reached === 1
          ? "mixed"
          : "below";
  return {
    ...rules,
    blocks,
    reductions,
    sharedSession,
    result,
    guidance: {
      insufficient:
        "Comprueba los marcadores y completa las partidas pendientes antes de cambiar el ejercicio.",
      dependent:
        "Separa las sesiones de práctica y revisa la comparación en sesiones distintas.",
      below:
        "Revisa una pelea del segundo bloque y anota qué salida tenías antes de cambiar el ejercicio.",
      mixed:
        "Compara una partida de cada bloque y comprueba si cambió el campeón o el parche.",
      repeated:
        "Contrasta el resultado con una reflexión de cada bloque antes de decidir si mantienes el ejercicio.",
    }[result],
    uncertainty:
      "Descriptivo, sin intervalo validado. Pueden influir campeón, parche, sesiones y regresión a la media. No demuestra el efecto del ejercicio.",
  } as const;
}

export const outcomeActionSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("start") }),
  z.strictObject({ action: z.literal("record") }),
  z.strictObject({ action: z.literal("continue") }),
  z.strictObject({
    action: z.literal("adjust"),
    nextExercise: exerciseSchema,
  }),
  z.strictObject({ action: z.literal("close") }),
]);
export type OutcomeAction = z.infer<typeof outcomeActionSchema>;

// The server recalculates the preview from the profile's own rows before committing.
export async function outcomeConfirmation(
  profile: string,
  goal: Goal,
  role: TrainingRole,
  matches: MatchSummary[],
  choice: OutcomeAction,
  now: number,
) {
  const samples = goal.outcome
    ? currentSamples(goal.outcome, matches, now)
    : startOutcome(goal, matches, role, now, "preview")?.baseline;
  const bytes = new TextEncoder().encode(
    JSON.stringify([profile, role, goal, samples, choice]),
  );
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}

export function outcomeReading(goal: Goal, matches: MatchSummary[]) {
  const outcome = goal.outcome;
  if (!outcome) return null;
  const last = outcome.reviews.at(-1);
  const closed = last?.action === "close";
  const samples = closed ? last.samples : currentSamples(outcome, matches);
  const changed =
    last?.action === "record" &&
    JSON.stringify(last.samples) !== JSON.stringify(samples);
  return {
    goal_id: goal.id,
    role: outcome.role,
    champion: outcome.champion,
    since: closed ? last.since : outcomeSince(outcome),
    revision: outcome.reviews.length,
    changed: !!changed,
    ...outcomeReport(samples),
  };
}

export function outcomeReadings(
  goals: Goal[],
  matches: MatchSummary[],
  role: TrainingRole,
) {
  return goals.flatMap((goal) => {
    if (goal.outcome?.role !== role) return [];
    const report = outcomeReading(goal, matches);
    return report ? [report] : [];
  });
}
