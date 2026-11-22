import { z } from "zod";
import { coachModelId } from "./chat.ts";

const percent = z.number().finite().min(0).max(100).nullable();
const timestamp = z.string().datetime({ offset: true }).nullable();
const windowSchema = z.object({
  remaining_percent: percent,
  window_minutes: z.number().finite().int().positive().nullable(),
  resets_at: timestamp,
});

/** Only quota fields cross the private bridge. Account identity and credits balances do not. */
export const coachUsageSchema = z.object({
  status: z.enum(["available", "unavailable", "auth_required"]),
  scope: z.literal("codex"),
  fetched_at: timestamp,
  stale: z.boolean(),
  ordinary_usage_allowed: z.boolean().nullable(),
  buckets: z
    .array(
      z.object({
        id: z.string().regex(/^bucket-\d+$/),
        name: z.string().trim().min(1).max(120),
        model: coachModelId.nullable().optional(),
        applies_to_coach: z.literal(true).nullable(),
        primary: windowSchema.nullable(),
        secondary: windowSchema.nullable(),
        credits: z
          .object({ has_credits: z.boolean(), unlimited: z.boolean() })
          .nullable(),
        individual_limit: z
          .object({ remaining_percent: percent, resets_at: timestamp })
          .nullable(),
        spend_control_reached: z.boolean().nullable(),
      }),
    )
    .max(30),
});

export type CoachUsage = z.infer<typeof coachUsageSchema>;
export type UsageWindow = z.infer<typeof windowSchema>;

export function unavailableCoachUsage(): CoachUsage {
  return {
    status: "unavailable",
    scope: "codex",
    fetched_at: null,
    stale: false,
    ordinary_usage_allowed: null,
    buckets: [],
  };
}

export function usageWindowLabel(
  minutes: number | null,
  secondary = false,
): string {
  if (minutes === null)
    return secondary ? "Ventana secundaria" : "Ventana principal";
  if (minutes === 10080) return "Semanal";
  if (minutes % 1440 === 0)
    return `${minutes / 1440} ${minutes === 1440 ? "día" : "días"}`;
  if (minutes % 60 === 0) return `${minutes / 60} h`;
  return `${minutes} min`;
}
