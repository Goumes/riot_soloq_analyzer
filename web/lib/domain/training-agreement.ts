import { z } from "zod";
import { COACHING_QUEUE_ID, isMatchTimestamp } from "./analytics.ts";
import { trainingRoleSchema } from "./profiles.ts";
import { trainingMetric } from "./training-metrics.ts";
import type { Goal } from "./types.ts";

const text = z.string().trim().min(1).max(500);
const id = z.string().trim().min(1).max(150);
const games = z.number().int().positive();
const event = z
  .strictObject({
    type: z.enum(["CHAMPION_KILL", "ELITE_MONSTER_KILL"]),
    team: z.enum(["ally", "enemy"]),
    monster: z
      .enum(["DRAGON", "BARON_NASHOR", "RIFTHERALD", "HORDE"])
      .optional(),
  })
  .refine(
    (e) => !e.monster || e.type === "ELITE_MONSTER_KILL",
    "Solo las capturas admiten filtro de monstruo.",
  );
const comparison = z.strictObject({
  operator: z.enum(["lt", "lte", "eq", "gte", "gt"]),
  value: z.number(),
  unit: text,
});
export const ruleSchema = z.discriminatedUnion("source", [
  z
    .strictObject({
      source: z.literal("metric"),
      metric: id,
      aggregate: z.enum(["mean", "count", "proportion"]),
      condition: comparison.optional(),
    })
    .superRefine((rule, ctx) => {
      const metric = trainingMetric(rule.metric);
      if (!metric)
        ctx.addIssue({
          code: "custom",
          message: "El indicador no está disponible.",
        });
      if (rule.condition && metric?.unit !== rule.condition.unit)
        ctx.addIssue({
          code: "custom",
          message: "La unidad no coincide con el indicador.",
        });
      if ((rule.aggregate === "mean") !== !rule.condition)
        ctx.addIssue({
          code: "custom",
          message:
            "Los conteos y proporciones requieren una condición. La media usa el valor observado.",
        });
    }),
  z
    .strictObject({
      source: z.literal("events"),
      reference: event,
      aggregate: z.enum(["count", "proportion"]),
      exists: z
        .strictObject({
          event,
          from: z.number().int(),
          through: z.number().int(),
          includeFrom: z.boolean(),
          includeThrough: z.boolean(),
        })
        .refine(
          (w) => w.from < w.through,
          "El intervalo temporal debe ser creciente.",
        )
        .optional(),
    })
    .refine(
      (r) => r.aggregate === "count" || r.exists,
      "Falta el evento que define el acierto.",
    ),
]);
export type Rule = z.infer<typeof ruleSchema>;
export function ruleUnit(rule: Rule) {
  if (rule.aggregate === "proportion") return "%";
  if (rule.aggregate === "count")
    return rule.source === "events" ? "eventos" : "partidas";
  return rule.source === "metric"
    ? trainingMetric(rule.metric)?.unit
    : undefined;
}
const measure = z
  .strictObject({
    rule: ruleSchema,
    unit: text,
    reference: z.number(),
    target: z.union([
      z.strictObject({
        direction: z.enum(["up", "down"]),
        threshold: z.number().positive(),
      }),
      z
        .strictObject({
          direction: z.literal("range"),
          min: z.number(),
          max: z.number(),
        })
        .refine((t) => t.min <= t.max, "Rango invertido."),
    ]),
    minimumGames: games,
    windowGames: games.optional(),
  })
  .superRefine((m, ctx) => {
    if (m.unit !== ruleUnit(m.rule))
      ctx.addIssue({
        code: "custom",
        message: "La unidad del resultado no coincide con la operación.",
      });
    if (m.windowGames && m.minimumGames > m.windowGames)
      ctx.addIssue({
        code: "custom",
        message: "La ventana no alcanza la cobertura requerida.",
      });
  });
export const agreementInputSchema = z
  .strictObject({
    priority: text,
    reason: text,
    situation: text,
    exercise: text,
    success: text,
    reviewWhen: text,
    reviewAfterGames: games.optional(),
    adjustWhen: text,
    closeWhen: text,
    population: z.strictObject({
      queue: z.literal(COACHING_QUEUE_ID),
      role: trainingRoleSchema.optional(),
      champion: id.optional(),
      patch: id.optional(),
    }),
    question: text.optional(),
    measure: measure.optional(),
  })
  .refine(
    (a) => a.question || a.measure,
    "Acuerda una pregunta o una medida verificable.",
  );
export type AgreementInput = z.infer<typeof agreementInputSchema>;
export const agreementSchema = z
  .strictObject({
    version: z.literal(2),
    id,
    previous: id.nullable(),
    effective: z.number().refine(isMatchTimestamp),
    terms: agreementInputSchema,
  })
  .refine((a) => a.previous !== a.id, "La versión anterior debe ser distinta.");
export type Agreement = z.infer<typeof agreementSchema>;

export function personalGoal(goalId: string, agreement: Agreement): Goal {
  const current = agreementSchema.parse(agreement);
  const t = current.terms;
  return {
    id: id.parse(goalId),
    agreement: current,
    status: "active",
    focus: t.priority,
    exercise: t.exercise,
    success_criterion: t.success,
    role: t.population.role,
    champion: t.population.champion,
    after_game_start_timestamp: current.effective,
    review_after_games: t.reviewAfterGames,
  };
}
