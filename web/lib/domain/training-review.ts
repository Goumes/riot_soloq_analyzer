import { z } from "zod";
import { reviewEventEvidence } from "./event-evidence.ts";
import {
  goalMetrics,
  goalReviewFocus,
  LATE_GAME_START_SECONDS,
  trainingMetric,
} from "./training-metrics.ts";
import type { Annotation, Goal, MatchDetail, MatchSummary } from "./types.ts";

const words = z.string().trim().min(3).max(240);
const base = {
  title: words,
  explanation: z.string().trim().max(500).optional(),
};
export const reviewDefinitionSchema = z
  .object({
    version: z.literal(1).default(1),
    sections: z
      .array(
        z.discriminatedUnion("kind", [
          z
            .object({
              ...base,
              kind: z.literal("metrics"),
              metric_ids: z
                .array(z.string().refine((id) => !!trainingMetric(id)))
                .min(1)
                .max(4),
            })
            .strict(),
          z
            .object({
              ...base,
              kind: z.literal("reflections"),
              questions: z.array(words).min(1).max(3),
            })
            .strict(),
          z
            .object({
              ...base,
              kind: z.literal("moments"),
              sources: z
                .array(
                  z.enum([
                    "advantage_followups",
                    "player_deaths",
                    "late_player_deaths",
                    "objective_events",
                  ]),
                )
                .min(1)
                .max(2),
            })
            .strict(),
        ]),
      )
      .min(1)
      .max(3),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (
      new Set(value.sections.map((s) => s.kind)).size !== value.sections.length
    )
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Usa una sola sección de cada tipo.",
      });
    for (const section of value.sections) {
      const entries =
        section.kind === "metrics"
          ? section.metric_ids
          : section.kind === "reflections"
            ? section.questions
            : section.sources;
      if (new Set(entries).size !== entries.length)
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "No repitas indicadores, preguntas ni fuentes.",
        });
    }
  });
export const coachAssessmentInputSchema = z
  .object({
    source_version: z.string().regex(/^[a-f0-9]{64}$/),
    summary: z.string().trim().min(3).max(1200),
    recommendation: z.string().trim().min(3).max(1000),
    match_ids: z.array(z.string().min(1).max(150)).max(10),
  })
  .strict();
export const coachAssessmentSchema = coachAssessmentInputSchema.extend({
  created_at: z.string().datetime({ offset: true }),
});
export type TrainingReviewDefinition = z.infer<typeof reviewDefinitionSchema>;
export type CoachAssessment = z.infer<typeof coachAssessmentSchema>;

/** Presentation definitions do not change activation, status or the exercise itself. */
export function goalReviewBasis(goal: Goal) {
  return JSON.stringify([
    goal.id,
    goal.focus,
    goal.exercise ?? null,
    goal.success_criterion ?? null,
    goal.role ?? null,
    goal.champion ?? null,
    goal.after_game_start_timestamp ?? null,
    goal.monitor_metrics ?? null,
    goal.skill ?? null,
    ...(goal.agreement ? [goal.agreement] : []),
  ]);
}
export function currentReviewDefinition(
  goal: Goal,
): TrainingReviewDefinition | null {
  const value = reviewDefinitionSchema.safeParse(goal.evolution_definition);
  return value.success && goal.evolution_basis === goalReviewBasis(goal)
    ? value.data
    : null;
}
type PersonalReview = {
  version: 2;
  agreement: NonNullable<Goal["agreement"]>;
  sections: TrainingReviewDefinition["sections"];
};
export function reviewDefinition(
  goal: Goal,
): TrainingReviewDefinition | PersonalReview {
  if (goal.agreement) {
    const { question, situation, measure } = goal.agreement.terms;
    const sections: TrainingReviewDefinition["sections"] = [];
    if (question)
      sections.push({
        kind: "reflections",
        title: situation,
        questions: [question],
      });
    if (measure?.rule.source === "metric" && measure.rule.aggregate === "mean")
      sections.push({
        kind: "metrics",
        title: goal.focus,
        metric_ids: [measure.rule.metric],
      });
    return { version: 2, agreement: goal.agreement, sections };
  }
  const saved = currentReviewDefinition(goal);
  if (saved) return saved;
  const focus = goalReviewFocus(goal);
  const metrics = goalMetrics(goal)
    .metrics.map((m) => m.id)
    .slice(0, 4);
  const reflections = {
    kind: "reflections" as const,
    title:
      focus === "fight_selection"
        ? "Por qué entraste o decidiste esperar"
        : "Lo que intentaste en tus partidas",
    questions: [
      goal.success_criterion ||
        (focus === "fight_selection"
          ? "Antes de entrar, ¿qué sabías de tus aliados, rivales y del objetivo en juego?"
          : focus === "late_survival"
            ? "Después del minuto 20, ¿qué amenaza viste y qué ruta o posición alternativa tenías?"
            : "¿En qué momento pudiste probar el ejercicio, qué decidiste y qué ocurrió?"),
    ],
  };
  const sections: TrainingReviewDefinition["sections"] = [];
  if (focus !== "late_survival") sections.push(reflections);
  if (metrics.length)
    sections.push({
      kind: "metrics",
      title:
        focus === "late_survival"
          ? "Supervivencia en juego tardío"
          : "Indicadores relacionados con tu objetivo",
      explanation:
        "Aportan contexto; no demuestran por sí solos que hayas aplicado el ejercicio.",
      metric_ids: metrics,
    });
  if (focus === "fight_selection")
    sections.push({
      kind: "moments",
      title: "Decisiones alrededor de objetivos y ventajas",
      explanation:
        "Usa la cronología para encontrar una decisión que puedas revisar. La repetición y tus notas aportan la información que tenías al elegir.",
      sources: ["advantage_followups", "objective_events"],
    });
  if (focus === "late_survival")
    sections.push(
      {
        kind: "moments",
        title: "Muertes registradas desde el minuto 20",
        sources: ["late_player_deaths"],
      },
      reflections,
    );
  return { version: 1, sections };
}

const EVOLUTION_COMPARISON_VERSION = 2;

/** Hash the calculation and its sources so a changed comparison expires old readings. */
export async function evolutionSourceVersion(
  goal: Goal,
  matches: MatchSummary[],
  notes: Annotation[],
  role = goal.role ?? matches[0]?.role ?? null,
) {
  const records = matches
    .filter(
      (m) =>
        (!goal.role || m.role === goal.role) &&
        (!goal.champion || m.champion === goal.champion),
    )
    .map(({ note_count: _noteCount, ...match }) => match)
    .sort((a, b) => a.match_id.localeCompare(b.match_id));
  const annotations = notes
    .filter((n) => n.goal_id === goal.id)
    .sort((a, b) => a.id.localeCompare(b.id));
  const bytes = new TextEncoder().encode(
    JSON.stringify(
      [
        EVOLUTION_COMPARISON_VERSION,
        goalReviewBasis(goal),
        role,
        records,
        annotations,
      ],
      (_key, value) =>
        value && typeof value === "object" && !Array.isArray(value)
          ? Object.fromEntries(
              Object.entries(value).sort(([a], [b]) => a.localeCompare(b)),
            )
          : value,
    ),
  );
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
}

export interface TrainingMoment {
  match_id: string;
  reference_id: string;
  seconds: number;
  label: string;
  source: "recorded_event";
}
export interface TrainingMomentsResult {
  moments: TrainingMoment[];
  reliableTimelines: number;
  failed: boolean;
}
export function trainingMoments(
  detail: MatchDetail,
  sources: string[],
  limit = 3,
): TrainingMoment[] {
  const { timeline } = reviewEventEvidence(detail);
  if (!timeline) return [];
  const items: TrainingMoment[] = [];
  if (sources.includes("advantage_followups"))
    for (const sequence of timeline.review_sequences)
      if (sequence.category === "death_after_advantage_event")
        items.push({
          match_id: detail.match_id,
          reference_id: sequence.sequence_id,
          seconds: sequence.start_seconds,
          label: "Una ventaja seguida de una muerte",
          source: "recorded_event",
        });
  const allDeaths = sources.includes("player_deaths");
  if (allDeaths || sources.includes("late_player_deaths"))
    for (const death of timeline.player_deaths) {
      if (!allDeaths && death.timestamp_seconds < LATE_GAME_START_SECONDS)
        continue;
      items.push({
        match_id: detail.match_id,
        reference_id: death.event_id,
        seconds: death.timestamp_seconds,
        label: "Muerte registrada, revisa qué opciones tenías",
        source: "recorded_event",
      });
    }
  if (sources.includes("objective_events"))
    for (const event of timeline.events)
      if (["ELITE_MONSTER_KILL", "BUILDING_KILL"].includes(event.type))
        items.push({
          match_id: detail.match_id,
          reference_id: event.event_id,
          seconds: event.timestamp_seconds,
          label:
            event.type === "BUILDING_KILL"
              ? "Estructura destruida"
              : "Objetivo neutral registrado",
          source: "recorded_event",
        });
  return [...new Map(items.map((m) => [m.reference_id, m])).values()]
    .sort((a, b) => b.seconds - a.seconds)
    .slice(0, limit);
}
