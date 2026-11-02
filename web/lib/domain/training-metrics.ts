import type { Goal, MatchSummary } from "./types.ts";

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
    "Súbditos de línea y jungla divididos entre la duración de la partida.",
    "up",
  ),
  metric(
    "damage_per_min",
    "Daño a campeones por minuto",
    "daño/min",
    "Daño a campeones dividido entre la duración. Un aumento no demuestra mejores decisiones ni tiene el mismo significado en todos los campeones.",
    "context",
  ),
  metric(
    "deaths",
    "Muertes por partida",
    "muertes",
    "Muertes totales. Revisa las jugadas para distinguir un riesgo evitable de un intercambio útil.",
    "down",
  ),
  metric(
    "kill_participation_percent",
    "Participación en bajas",
    "%",
    "Porcentaje de bajas de tu equipo en las que conseguiste una baja o asistencia. No mide por sí solo tu aportación.",
    "context",
  ),
  metric(
    "gold_per_min",
    "Oro por minuto",
    "oro/min",
    "Oro obtenido dividido entre la duración. Depende del rol, campeón y desarrollo de la partida.",
    "context",
  ),
  metric(
    "turret_damage",
    "Daño a torres",
    "daño",
    "Daño total a torres. Las partidas más largas ofrecen más oportunidades; no es una medida directa de control de oleadas.",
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
    { timeline: true, phaseStart: 1200 },
  ),
  metric(
    "deaths_per_10min_after_14",
    "Riesgo después del minuto 14",
    "muertes / 10 min",
    "Muertes de la fase por cada diez minutos disponibles. La tasa conjunta pondera por tiempo de juego e incluye el tiempo de reaparición. No acredita que una muerte fuera evitable.",
    "down",
    { timeline: true, phaseStart: 840, numerator: "deaths_after_14" },
  ),
  metric(
    "deaths_per_10min_after_20",
    "Riesgo desde el minuto 20",
    "muertes / 10 min",
    "Muertes de la fase por cada diez minutos disponibles. Se excluyen partidas sin cronología comprobada o que terminaron antes. Incluye el tiempo de reaparición.",
    "down",
    { timeline: true, phaseStart: 1200, numerator: "deaths_at_or_after_20" },
  ),
  metric(
    "short_death_intervals_under_120s",
    "Muertes separadas por menos de dos minutos",
    "intervalos",
    "Intervalos cortos entre tus muertes en la cronología. Requieren revisar la situación antes de valorar la decisión.",
    "down",
    { timeline: true },
  ),
  metric(
    "vision_score_per_min",
    "Puntuación de visión por minuto",
    "puntos/min",
    "Puntuación de visión de Riot dividida entre la duración. No confirma que un guardián aportara información útil en una decisión.",
    "context",
    { field: "vision_score", perMinute: true },
  ),
  metric(
    "wards_placed_per_min",
    "Guardianes colocados por minuto",
    "guardianes/min",
    "Guardianes colocados divididos entre la duración. La cantidad no mide su ubicación ni su utilidad.",
    "context",
    { field: "wards_placed", perMinute: true },
  ),
  metric(
    "wards_killed_per_min",
    "Guardianes destruidos por minuto",
    "guardianes/min",
    "Guardianes enemigos destruidos divididos entre la duración. Interprétalo junto a tu rol y las jugadas.",
    "context",
    { field: "wards_killed", perMinute: true },
  ),
  metric(
    "control_wards",
    "Guardianes de control comprados",
    "guardianes",
    "Compras de guardianes de control registradas por Riot; no equivale a guardianes colocados ni a visión efectiva.",
    "context",
  ),
  ...([10, 14] as const).flatMap((minute) => [
    metric(
      `gold_delta_at_${minute}`,
      `Oro frente al rival al minuto ${minute}`,
      "oro",
      "Diferencia con el rival del mismo rol en una medición a un máximo de quince segundos del minuto indicado. No atribuye la ventaja sólo a la fase de líneas.",
      "up",
      { timeline: true, checkpoint: minute, field: "gold" },
    ),
    metric(
      `cs_delta_at_${minute}`,
      `Súbditos frente al rival al minuto ${minute}`,
      "CS",
      "Diferencia de súbditos con el rival del mismo rol. Una medición ausente o demasiado alejada del minuto se omite.",
      "up",
      { timeline: true, checkpoint: minute, field: "cs" },
    ),
    metric(
      `xp_delta_at_${minute}`,
      `Experiencia frente al rival al minuto ${minute}`,
      "EXP",
      "Diferencia de experiencia con el rival del mismo rol en una medición cercana al minuto indicado.",
      "up",
      { timeline: true, checkpoint: minute, field: "xp" },
    ),
  ]),
];
const byId = new Map(TRAINING_METRICS.map((value) => [value.id, value]));
export const trainingMetric = (id: string) => byId.get(id);
export const TRAINING_SKILLS = [
  { id: "custom", label: "Decisiones y revisión de jugadas", metrics: [] },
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

/** Older summaries have reconciled death counters but no explicit flag; mere timeline presence is insufficient. */
export function hasReliableTimeline(match: MatchSummary) {
  if (typeof match.timeline_valid_for_events === "boolean")
    return match.timeline_valid_for_events;
  return (
    match.timeline_available &&
    ["deaths_before_or_at_14", "deaths_after_14", "deaths_at_or_after_20"].some(
      (key) => number(match.metrics[key]),
    )
  );
}
export function metricValue(
  match: MatchSummary,
  definition: TrainingMetric,
): number | null {
  if (definition.timeline && !hasReliableTimeline(match)) return null;
  if (
    definition.phaseStart !== undefined &&
    match.game_duration_seconds <= definition.phaseStart
  )
    return null;
  if (definition.checkpoint) {
    const sample = match.checkpoint_deltas?.[definition.checkpoint];
    if (
      !sample ||
      !number(sample.offset_seconds) ||
      Math.abs(sample.offset_seconds) > 15
    )
      return null;
    const value = sample[definition.field as "gold" | "cs" | "xp"];
    return number(value) ? value : null;
  }
  const key = definition.numerator || definition.field || definition.id;
  const raw = match.metrics[key] ?? match[key];
  if (!number(raw) || raw < 0) return null;
  if (definition.numerator)
    return (raw * 600) / (match.game_duration_seconds - definition.phaseStart!);
  if (definition.perMinute)
    return match.game_duration_seconds > 0
      ? (raw * 60) / match.game_duration_seconds
      : null;
  return raw;
}

const aliases: Record<string, string> = {
  vision_score: "vision_score_per_min",
  wards_placed: "wards_placed_per_min",
  wards_killed: "wards_killed_per_min",
  death_rate_post14: "deaths_per_10min_after_14",
  death_rate_post20: "deaths_per_10min_after_20",
};
export function goalMetrics(goal: Goal) {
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
  const inferred = skill
    ? skill.id
    : /vision|guardian|ward/.test(text)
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
                : "custom";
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
      inferred === "positioning" ||
      inferred === "waves" ||
      metrics.length === 0 ||
      goal.monitor_metrics?.includes("review_sequences") === true,
  };
}
