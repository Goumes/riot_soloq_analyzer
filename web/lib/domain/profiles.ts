import { z } from "zod";
import type { CoachingContext, Player } from "./types.ts";

export const DEFAULT_PROFILE_ID = "default";
export const GLOBAL_PROFILE_ID = "global";
export const PROFILE_HEADER = "X-SoloQ-Profile";
export const trainingRoleSchema = z.enum([
  "TOP",
  "JUNGLE",
  "MIDDLE",
  "BOTTOM",
  "UTILITY",
]);
export type TrainingRole = z.infer<typeof trainingRoleSchema>;
export const ROLE_LABELS: Record<TrainingRole, string> = {
  TOP: "Top",
  JUNGLE: "Jungla",
  MIDDLE: "Mid",
  BOTTOM: "ADC",
  UTILITY: "Support",
};
export function trainingRole(context?: CoachingContext | null): TrainingRole {
  return trainingRoleSchema
    .catch("BOTTOM")
    .parse(context?.player_profile.main_role);
}
export function roleLabel(role: string) {
  return ROLE_LABELS[role as TrainingRole] || role;
}
export const profileIdSchema = z.union([
  z.literal(DEFAULT_PROFILE_ID),
  z.string().uuid(),
]);
export const profileDetailsSchema = z
  .object({
    label: z.string().trim().min(1).max(80),
    role: trainingRoleSchema,
  })
  .strict();
export const newProfileSchema = profileDetailsSchema
  .extend({
    riot_id: z
      .string()
      .trim()
      .min(3)
      .max(150)
      .regex(/^[^#\s][^#]*#[^#\s]+$/)
      .optional(),
    platform: z.string().min(2).max(4).optional(),
    document: z.unknown().optional(),
  })
  .strict();
export interface TrainingProfile {
  id: string;
  label: string;
  role: TrainingRole;
  player: Player | null;
  created_at: string;
}
