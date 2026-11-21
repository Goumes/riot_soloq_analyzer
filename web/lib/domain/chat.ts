import { reviewDefinitionSchema } from "./training-review.ts";
import { z } from "zod";
import { TRAINING_SKILLS, trainingMetric } from "./training-metrics.ts";
import { evolutionScopeSchema } from "./evolution-scope.ts";

export const COACH_MODEL = "gpt-6.2-sol" as const;
export const COACH_MODEL_LABEL = "GPT‑6.2 Sol";
export const COACH_EFFORT = "high" as const;
const identifier = z.string().min(1).max(150);
const timestamp = z.string().datetime({ offset: true });
export const coachingFollowupSchema = z
  .object({
    phase: z.enum(["diagnosis", "practice", "review"]),
    topic: z.string().trim().min(3).max(100),
    checkpoint: z.string().trim().min(3).max(440),
    question: z.string().trim().min(3).max(260),
  })
  .strict();
export type CoachingFollowup = z.infer<typeof coachingFollowupSchema>;
export const chatSelectionSchema = z.object({
  match_ids: z.array(identifier).max(30).optional(),
  goal_ids: z.array(identifier).max(30).optional(),
});
export const chatThreadInputSchema = chatSelectionSchema
  .extend({
    title: z.string().trim().min(1).max(120).optional(),
  })
  .strict();
export const chatMessageInputSchema = chatSelectionSchema
  .extend({
    content: z.string().trim().min(1).max(20000),
    client_request_id: z.string().min(8).max(150),
    evolution_scope: evolutionScopeSchema.optional(),
  })
  .strict();
export const chatThreadSchema = z.object({
  id: identifier,
  title: z.string().min(1).max(120),
  title_source: z.enum(["automatic", "manual"]).optional(),
  title_revision: z.number().int().min(0).optional(),
  title_auto_updates: z.number().int().min(0).max(2).optional(),
  title_auto_turn: z.number().int().min(0).optional(),
  model: z.enum([COACH_MODEL, "gpt-6.1-sol"]),
  effort: z.literal(COACH_EFFORT),
  match_ids: z.array(identifier).max(30),
  goal_ids: z.array(identifier).max(30),
  created_at: timestamp,
  updated_at: timestamp,
  provider_thread_id: z.string().max(300).optional(),
  active_run_id: identifier.nullish(),
  coaching_followup: coachingFollowupSchema.optional(),
});
/** Stream completions can arrive after a manual rename response. */
export function mergeChatThread(
  previous: ChatThread | undefined | null,
  incoming: ChatThread,
): ChatThread {
  if (
    previous?.id !== incoming.id ||
    (previous.title_revision ?? 0) <= (incoming.title_revision ?? 0)
  )
    return incoming;
  return {
    ...incoming,
    title: previous.title,
    title_source: previous.title_source,
    title_revision: previous.title_revision,
    title_auto_updates: previous.title_auto_updates,
    title_auto_turn: previous.title_auto_turn,
  };
}
export const chatMessageSchema = z.object({
  id: identifier,
  thread_id: identifier,
  role: z.enum(["user", "assistant"]),
  content: z.string().max(500000),
  status: z.enum([
    "pending",
    "streaming",
    "completed",
    "failed",
    "interrupted",
  ]),
  created_at: timestamp,
  updated_at: timestamp,
  run_id: identifier.optional(),
  client_request_id: z.string().max(150).optional(),
  context_snapshot_id: identifier.optional(),
  error_code: z.string().max(100).optional(),
  error_message: z.string().max(1000).optional(),
  usage: z.record(z.unknown()).optional(),
});
export const proposedGoalSchema = z
  .object({
    evolution_definition: reviewDefinitionSchema.optional(),
    focus: z.string().trim().min(3).max(300),
    exercise: z.string().trim().min(3).max(2000),
    champion: z.string().trim().min(1).max(60).optional(),
    review_after_games: z.number().int().min(1).max(30).default(5),
    reason: z.string().trim().max(2000).optional(),
    skill: z
      .string()
      .refine((id) => TRAINING_SKILLS.some((skill) => skill.id === id))
      .optional(),
    success_criterion: z.string().trim().min(3).max(2000).optional(),
    monitor_metrics: z
      .array(z.string().refine((id) => !!trainingMetric(id)))
      .max(24)
      .optional(),
  })
  .strict();
export const trainingPlanSchema = z
  .object({
    goals: z.array(proposedGoalSchema).min(1).max(2),
    replace_goal_ids: z.array(identifier).max(2).default([]),
    conversation_title: z.string().trim().min(3).max(80).optional(),
  })
  .strict();
export const chatProposalSchema = z.object({
  id: identifier,
  thread_id: identifier,
  run_id: identifier,
  kind: z.literal("goal"),
  status: z.enum(["pending", "applied"]),
  goal: proposedGoalSchema.omit({ reason: true }).extend({ id: identifier }),
  reason: z.string().max(2000).optional(),
  created_at: timestamp,
  applied_at: timestamp.optional(),
  goal_id: identifier.optional(),
});
export const chatBackupSchema = z
  .object({
    version: z.literal(1),
    threads: z.array(chatThreadSchema).max(500),
    messages: z.array(chatMessageSchema).max(10000),
    proposals: z.array(chatProposalSchema).max(2000),
    snapshots: z
      .array(
        z.object({
          id: identifier,
          thread_id: identifier,
          run_id: identifier,
          created_at: timestamp,
          data: z.unknown(),
        }),
      )
      .max(1000)
      .default([]),
  })
  .strict();
export type ChatThread = z.infer<typeof chatThreadSchema>;
export type ChatMessage = z.infer<typeof chatMessageSchema>;
export type ChatProposal = z.infer<typeof chatProposalSchema>;
export type ChatBackup = z.infer<typeof chatBackupSchema>;
export type ChatSelection = z.infer<typeof chatSelectionSchema>;
export type ChatMessageInput = z.infer<typeof chatMessageInputSchema>;
export interface CoachStatus {
  connected: boolean;
  authenticated: boolean;
  auth_mode?: string | null;
  model_available: boolean;
  high_available: boolean;
  model: typeof COACH_MODEL;
  effort: typeof COACH_EFFORT;
  message?: string;
  setup_required?: boolean;
  state?: "ready" | "auth_required" | "model_unavailable" | "unavailable";
  code?: string;
  can_logout?: boolean;
  login?: { status: string };
  account?: { plan_type?: string | null };
}
export type ChatStreamEvent =
  | { type: "start"; message_id: string; run_id: string }
  | { type: "delta"; text: string }
  | { type: "tool"; name: string }
  | { type: "done"; message: ChatMessage; thread: ChatThread }
  | { type: "error"; message: string; code?: string };
