import { cachedMetricValue, versionedMetric } from "./analysis-provenance.ts";
import type { Goal, MatchSummary } from "./types.ts";

export const LATE_GAME_START_SECONDS = 20 * 60;
export const MATCH_CHECKPOINT_MINUTES = [5, 10, 14, 15, 20] as const;
export const MATCH_CHECKPOINT_FIELDS = ["gold", "cs", "xp"] as const;

export interface TrainingMetric {
  id: string;
  label: string;
  unit: string;
  description: string;
  direction: "up" | "down" | "context";
  timeline?: boolean;
  phaseStart?: number;
  numerator?: string;
  checkpoint?: number;
  field?: string;
  perMinute?: boolean;
}
const metric = (
  id: string,
  label: string,
  unit: string,
  description: string,
  direction: TrainingMetric["direction"],
  options: Partial<TrainingMetric> = {},
): TrainingMetric => ({ id, label, unit, description, direction, ...options });

/** Product vocabulary maps to data we actually store. No account-specific targets or benchmark ranks. */
export const TRAINING_METRICS: TrainingMetric[] = [
  metric(
    "cs_per_min",
    "Súbditos por minuto",
    "CS/min",
    "Cuántos súbditos de línea y monstruos de jungla consigues por minuto.",
    "up",
  ),
  metric(
    "damage_per_min",
    "Daño a campeones por minuto",
    "daño/min",
    "Daño que haces a campeones por minuto. Depende del campeón y de cómo haya ido la partida; hacer más daño no siempre significa jugar mejor.",
    "context",
  ),
  metric(
    "deaths",
    "Muertes por partida",
    "muertes",
    "Cuántas veces mueres. Abre las jugadas para ver cuáles podías evitar y en cuáles tu equipo consiguió algo a cambio.",
    "down",
  ),
  metric(
    "kill_participation_percent",
    "Participación en bajas",
    "%",
    "En qué porcentaje de las bajas de tu equipo participaste con una baja o asistencia.",
    "context",
  ),
  metric(
    "gold_per_min",
    "Oro por minuto",
    "oro/min",
    "Cuánto oro consigues por minuto. Compáralo con partidas del mismo rol y campeón.",
    "context",
  ),
  metric(
    "turret_damage",
    "Daño a torres",
    "daño",
    "Daño que haces a las torres. Ten en cuenta que una partida larga suele dar más oportunidades de golpearlas.",
    "context",
  ),
  metric(
    "deaths_before_or_at_14",
    "Muertes hasta el minuto 14",
    "muertes",
    "Muertes registradas hasta el minuto 14 incluido. Sólo se comparan partidas que llegaron a ese minuto y tienen una cronología comprobada.",
    "down",
    { timeline: true, phaseStart: 840 },
  ),
  metric(
    "deaths_after_14",
    "Muertes después del minuto 14",
    "muertes",
    "Recuento de muertes posteriores al minuto 14. Ten en cuenta que una partida larga aporta más tiempo de juego.",
    "down",
    { timeline: true, phaseStart: 840 },
  ),
  metric(
    "deaths_at_or_after_20",
    "Muertes desde el minuto 20",
    "muertes",
    "Recuento de muertes desde el minuto 20. Las partidas que terminan antes no cuentan como cero muertes.",
    "down",
    { timeline: true, phaseStart: LATE_GAME_START_SECONDS },
  ),
  metric(
    "deaths_per_10min_after_14",
    "Riesgo después del minuto 14",
    "muertes / 10 min",
    "Cuántas veces mueres por cada diez minutos después del minuto 14. El cálculo cuenta también el tiempo que pasas muerto; para saber si podías evitarlo hay que ver la jugada.",
    "down",
    { timeline: true, phaseStart: 840, numerator: "deaths_after_14" },
  ),
  metric(
    "deaths_per_10min_after_20",
    "Riesgo desde el minuto 20",
    "muertes / 10 min",
    "Cuántas veces mueres por cada diez minutos desde el minuto 20. Cuenta también el tiempo que pasas muerto. Sólo usamos partidas que llegaron a ese minuto y tienen datos fiables.",
    "down",
    {
      timeline: true,
      phaseStart: LATE_GAME_START_SECONDS,
      numerator: "deaths_at_or_after_20",
    },
  ),
  metric(
    "short_death_intervals_under_120s",
    "Muertes separadas por menos de dos minutos",
    "intervalos",
    "Cuántas veces vuelves a morir antes de que pasen dos minutos desde tu muerte anterior. Abre la partida para ver qué pasó.",
    "down",
    { timeline: true },
  ),
  metric(
    "vision_score_per_min",
    "Puntuación de visión por minuto",
    "puntos/min",
    "Puntos de visión que te da Riot por minuto. Para saber si tus guardianes ayudaron, revisa dónde estaban y qué te permitieron ver.",
    "context",
    { field: "vision_score", perMinute: true },
  ),
  metric(
    "wards_placed_per_min",
    "Guardianes colocados por minuto",
    "guardianes/min",
    "Cuántos guardianes colocas por minuto. Revisa también dónde los pusiste y para qué te sirvieron.",
    "context",
    { field: "wards_placed", perMinute: true },
  ),
  metric(
    "wards_killed_per_min",
    "Guardianes destruidos por minuto",
    "guardianes/min",
    "Cuántos guardianes enemigos destruyes por minuto.",
    "context",
    { field: "wards_killed", perMinute: true },
  ),
  metric(
    "control_wards",
    "Guardianes de control comprados",
    "guardianes",
    "Cuántos guardianes de control compras. Este dato no nos dice dónde los colocaste ni si te ayudaron.",
    "context",
  ),
  ...([10, 14] as const).flatMap((minute) => [
    metric(
      `gold_delta_at_${minute}`,
      `Oro frente al rival al minuto ${minute}`,
      "oro",
      "Cuánto oro llevas de más o de menos respecto al rival de tu rol. Usamos el dato más cercano al minuto indicado, con un margen máximo de quince segundos.",
      "up",
      { timeline: true, checkpoint: minute, field: "gold" },
    ),
    metric(
      `cs_delta_at_${minute}`,
      `Súbditos frente al rival al minuto ${minute}`,
      "CS",
      "Cuántos súbditos llevas de más o de menos respecto al rival de tu rol. Si falta ese dato o se registró demasiado tarde o pronto, no lo usamos.",
      "up",
      { timeline: true, checkpoint: minute, field: "cs" },
    ),
    metric(
      `xp_delta_at_${minute}`,
      `Experiencia frente al rival al minuto ${minute}`,
      "EXP",
      "Cuánta experiencia llevas de más o de menos respecto al rival de tu rol en ese momento.",
      "up",
      { timeline: true, checkpoint: minute, field: "xp" },
    ),
  ]),
];
const byId = new Map(TRAINING_METRICS.map((value) => [value.id, value]));
export const trainingMetric = (id: string) => byId.get(id);
export const TRAINING_SKILLS = [
  { id: "custom", label: "Decisiones y revisión de jugadas", metrics: [] },
  { id: "fight_selection", label: "Elección de peleas", metrics: [] },
  {
    id: "late_survival",
    label: "Supervivencia en juego tardío",
    metrics: ["deaths_per_10min_after_20", "deaths_at_or_after_20"],
  },
  {
    id: "survival",
    label: "Supervivencia y gestión del riesgo",
    metrics: [
      "deaths_per_10min_after_14",
      "deaths_per_10min_after_20",
      "deaths",
      "short_death_intervals_under_120s",
    ],
  },
  {
    id: "laning",
    label: "Fase de líneas",
    metrics: [
      "gold_delta_at_10",
      "cs_delta_at_10",
      "xp_delta_at_10",
      "deaths_before_or_at_14",
    ],
  },
  {
    id: "farming",
    label: "Farmeo y economía",
    metrics: ["cs_per_min", "cs_delta_at_10", "gold_per_min"],
  },
  {
    id: "vision",
    label: "Visión y control de información",
    metrics: [
      "vision_score_per_min",
      "wards_placed_per_min",
      "wards_killed_per_min",
      "control_wards",
    ],
  },
  {
    id: "positioning",
    label: "Posicionamiento",
    metrics: ["deaths", "damage_per_min"],
  },
  {
    id: "waves",
    label: "Control de oleadas",
    metrics: ["cs_delta_at_10", "gold_delta_at_10", "cs_per_min"],
  },
] as const;
export type TrainingSkill = (typeof TRAINING_SKILLS)[number]["id"];
const number = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

const deathCounters = [
  "deaths_before_or_at_14",
  "deaths_after_14",
  "deaths_at_or_after_20",
  "short_death_intervals_under_120s",
];
export function isDeathCounter(key: string) {
  return deathCounters.includes(key);
}
export function observedDeathCounter(match: MatchSummary, key: string) {
  const value = match.metrics[key];
  return match.timeline_valid_for_events !== false &&
    match.timeline_available &&
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= match.deaths
    ? value
    : null;
}

/** Older summaries have reconciled death counters but no explicit flag; mere timeline presence is insufficient. */
export function hasReliableTimeline(match: MatchSummary) {
  if (!match.timeline_available) return false;
  if (typeof match.timeline_valid_for_events === "boolean")
    return match.timeline_valid_for_events;
  return deathCounters.some((key) => observedDeathCounter(match, key) !== null);
}
type CheckpointField = (typeof MATCH_CHECKPOINT_FIELDS)[number];

export function eligibleCheckpoint(match: MatchSummary, minute: number) {
  const sample = match.checkpoint_deltas?.[minute];
  return sample &&
    number(sample.offset_seconds) &&
    Math.abs(sample.offset_seconds) <= 15 &&
    hasReliableTimeline(match)
    ? sample
    : null;
}

function checkpointMetricValue(
  match: MatchSummary,
  minute: number,
  field: CheckpointField,
) {
  const value = eligibleCheckpoint(match, minute)?.[field];
  return number(value) ? value : null;
}
export function metricValue(
  match: MatchSummary,
  definition: TrainingMetric,
): number | null {
  const versioned = versionedMetric(definition.id);
  if (versioned && trainingMetric(versioned) === definition)
    return cachedMetricValue(match, versioned, () =>
      readMetricValue(match, definition),
    );
  return readMetricValue(match, definition);
}

function readMetricValue(
  match: MatchSummary,
  definition: TrainingMetric,
): number | null {
  if (
    definition.phaseStart !== undefined &&
    match.game_duration_seconds <= definition.phaseStart
  )
    return null;
  if (definition.checkpoint) {
    return checkpointMetricValue(
      match,
      definition.checkpoint,
      definition.field as CheckpointField,
    );
  }
  if (definition.timeline && !hasReliableTimeline(match)) return null;
  const key = definition.numerator || definition.field || definition.id;
  const raw = isDeathCounter(key)
    ? observedDeathCounter(match, key)
    : (match.metrics[key] ?? match[key]);
  if (!number(raw) || raw < 0) return null;
  if (definition.id === "kill_participation_percent" && raw > 100) return null;
  if (definition.numerator)
    return (raw * 600) / (match.game_duration_seconds - definition.phaseStart!);
  if (definition.perMinute)
    return match.game_duration_seconds > 0
      ? (raw * 60) / match.game_duration_seconds
      : null;
  return raw;
}

const checkpointReaders = new Map<
  string,
  (match: MatchSummary) => number | null
>(
  MATCH_CHECKPOINT_MINUTES.flatMap((minute) =>
    MATCH_CHECKPOINT_FIELDS.map(
      (field) =>
        [
          `${field}_delta_at_${minute}`,
          (match: MatchSummary) => checkpointMetricValue(match, minute, field),
        ] as const,
    ),
  ),
);

const nonNegativeStoredMetrics = new Set(
  TRAINING_METRICS.flatMap(({ perMinute, field }) =>
    perMinute && field ? [field] : [],
  ),
);

export function summaryMetricReader(key: string) {
  const definition = trainingMetric(key);
  if (definition)
    return (match: MatchSummary) => metricValue(match, definition);
  const nonNegative = nonNegativeStoredMetrics.has(key);
  return (
    checkpointReaders.get(key) ??
    ((match: MatchSummary) => {
      const value = nonNegative
        ? (match.metrics[key] ?? match[key])
        : match.metrics[key];
      return number(value) && (!nonNegative || value >= 0) ? value : null;
    })
  );
}

const aliases: Record<string, string> = {
  vision_score: "vision_score_per_min",
  wards_placed: "wards_placed_per_min",
  wards_killed: "wards_killed_per_min",
  death_rate_post14: "deaths_per_10min_after_14",
  death_rate_post20: "deaths_per_10min_after_20",
};

export function goalReviewFocus(goal: Goal) {
  if (goal.agreement) return null;
  const text = `${goal.focus} ${goal.exercise || ""}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (
    goal.skill === "fight_selection" ||
    ((!goal.skill || goal.skill === "custom") &&
      /(?:que|cuando|elegir|escoger|decidir|aceptar|evitar)[^.!?]{0,48}\bpelea|\bpelea[^.!?]{0,36}(?:elegir|evitar|aceptar)|(?:when to|whether to|choos\w*)[^.!?]{0,30}\bfight/.test(
        text,
      ))
  )
    return "fight_selection";
  if (
    goal.skill === "late_survival" ||
    ((!goal.skill || goal.skill === "custom" || goal.skill === "survival") &&
      /superviv|sobreviv|morir|muerte|riesgo|surviv|death/.test(text) &&
      /tardi|late.game|min(?:uto)?\.?\s*20|fase final/.test(text))
  )
    return "late_survival";
  return null;
}

export function goalMetrics(goal: Goal) {
  if (goal.agreement) {
    const { measure, question } = goal.agreement.terms;
    const metric =
      measure?.rule.source === "metric" && measure.rule.aggregate === "mean"
        ? trainingMetric(measure.rule.metric)
        : null;
    return {
      metrics: metric ? [metric] : [],
      inferred: false,
      manualReview: !!question,
    };
  }
  const explicit = (
    Array.isArray(goal.monitor_metrics) ? goal.monitor_metrics : []
  )
    .filter((key): key is string => typeof key === "string")
    .map(
      (key) =>
        byId.get(key) ||
        byId.get(Object.hasOwn(aliases, key) ? aliases[key] : ""),
    )
    .filter((value): value is TrainingMetric => !!value);
  const skill = TRAINING_SKILLS.find((skill) => skill.id === goal.skill);
  // Legacy goals can have no structured skill. These hints select possible indicators, never diagnose a weakness.
  const text = `${goal.focus} ${goal.exercise || ""}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  const inferred =
    goalReviewFocus(goal) ??
    skill?.id ??
    (/vision|guardian|ward/.test(text)
      ? "vision"
      : /superviv|morir|muert|sobreviv|surviv|death|riesgo/.test(text)
        ? "survival"
        : /fase de lineas|early lane/.test(text)
          ? "laning"
          : /farme|farm|subdit/.test(text)
            ? "farming"
            : /oleada|wave/.test(text)
              ? "waves"
              : /posicion/.test(text)
                ? "positioning"
                : "custom");
  const related = TRAINING_SKILLS.find(
    (skill) => skill.id === inferred,
  )!.metrics.map((key) => byId.get(key)!);
  const configured = Array.isArray(goal.monitor_metrics);
  const metrics = [
    ...new Map(
      (configured ? explicit : related).map((metric) => [metric.id, metric]),
    ).values(),
  ];
  return {
    metrics,
    inferred: !configured && !skill && related.length > 0,
    manualReview:
      inferred === "custom" ||
      inferred === "fight_selection" ||
      inferred === "positioning" ||
      inferred === "waves" ||
      metrics.length === 0 ||
      goal.monitor_metrics?.includes("review_sequences") === true,
  };
}
