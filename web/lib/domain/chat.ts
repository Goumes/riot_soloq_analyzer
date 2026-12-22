import { agreementInputSchema } from "./training-agreement.ts";
import {
  coachAssessmentInputSchema,
  reviewDefinitionSchema,
} from "./training-review.ts";
import { z } from "zod";
import { TRAINING_SKILLS, trainingMetric } from "./training-metrics.ts";
import { evolutionScopeSchema } from "./evolution-scope.ts";

export const coachModelId = z
  .string()
  .regex(/^[A-Za-z0-9@][A-Za-z0-9._:/-]{0,119}$/);
const effortId = z.string().regex(/^[a-z][a-z0-9_-]{0,31}$/);
export const coachChoiceSchema = z
  .object({ model: coachModelId.optional(), effort: effortId.optional() })
  .strict()
  .refine(({ model, effort }) => !effort || Boolean(model));
const inferenceSchema = z.object({
  model: coachModelId,
  effort: effortId.nullable(),
});
export const coachModelSchema = z.object({
  model: coachModelId,
  display_name: z.string().trim().min(1).max(120),
  efforts: z.array(effortId).max(20),
  default_effort: effortId.nullable(),
  is_default: z.boolean(),
  image_input: z.boolean().nullable().optional().catch(null),
});
export type CoachModel = z.infer<typeof coachModelSchema>;
export type CoachChoice = z.infer<typeof coachChoiceSchema>;
export type CoachInference = z.infer<typeof inferenceSchema>;

export function resolveCoachModel(
  models: CoachModel[],
  choice: CoachChoice = {},
) {
  const model = choice.model
    ? models.find((entry) => entry.model === choice.model)
    : (models.find((entry) => entry.is_default) ?? models[0]);
  if (!model || (choice.effort && !model.efforts.includes(choice.effort)))
    return null;
  return { model, effort: choice.effort ?? model.default_effort };
}
const identifier = z.string().min(1).max(150);
export const coachToolRequestSchema = z.strictObject({
  thread_id: identifier,
  run_id: identifier,
  name: z.string().min(1).max(100),
  arguments: z.record(z.string(), z.unknown()),
});
export const coachCompletionSchema = z.strictObject({
  thread_id: identifier,
  status: z.enum(["completed", "failed", "interrupted"]),
  text: z.string().max(500000),
  provider_thread_id: z.string().max(300).optional(),
  code: z.string().max(100).optional(),
  error: z.string().max(1000).optional(),
  usage: z.record(z.string(), z.unknown()).optional(),
});
export type CoachCompletion = z.infer<typeof coachCompletionSchema>;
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
export const reviewPointSchema = z.strictObject({
  version: z.literal(1),
  match_id: identifier,
  seconds: z.number().int().nonnegative(),
  event_id: identifier.optional(),
  annotation_id: identifier.optional(),
  exercise: z
    .strictObject({ goal_id: identifier, agreement_id: identifier })
    .optional(),
});
export type ReviewPoint = z.infer<typeof reviewPointSchema>;
export const chatThreadInputSchema = chatSelectionSchema
  .extend({
    review: reviewPointSchema.optional(),
    title: z.string().trim().min(1).max(120).optional(),
  })
  .strict();
export const chatMessageInputSchema = chatSelectionSchema
  .extend({
    content: z.string().trim().min(1).max(20000),
    decision: z
      .strictObject({
        phase: z.enum(["initial", "contrast"]),
        method: z.enum(["explain", "question", "hint", "direct", "practice"]),
      })
      .optional(),
    suggest_moments: z
      .enum(["all", "player_deaths", "late_player_deaths", "objective_events"])
      .optional(),
    client_request_id: z.string().min(8).max(150),
    evolution_scope: evolutionScopeSchema.optional(),
    training_turn: z
      .strictObject({
        mode: z.enum(["discover", "brief", "session", "prepare"]),
        agreementId: identifier.optional(),
      })
      .optional(),
    inference: coachChoiceSchema.optional(),
  })
  .strict();
export const chatThreadSchema = z.object({
  review: reviewPointSchema
    .extend({ confirmed_message_id: identifier.optional() })
    .optional(),
  id: identifier,
  title: z.string().min(1).max(120),
  title_source: z.enum(["automatic", "manual"]).optional(),
  title_revision: z.number().int().min(0).optional(),
  title_auto_updates: z.number().int().min(0).max(2).optional(),
  title_auto_turn: z.number().int().min(0).optional(),
  model: coachModelId.nullable(),
  effort: effortId.nullable(),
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
  review_links: z
    .array(
      z.strictObject({
        thread_id: identifier,
        match_id: identifier,
        seconds: z.number().int().nonnegative(),
      }),
    )
    .max(2)
    .optional(),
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
  source_inventory_version: z.literal(1).optional(),
  error_code: z.string().max(100).optional(),
  error_message: z.string().max(1000).optional(),
  usage: z.record(z.string(), z.unknown()).optional(),
  inference: inferenceSchema.optional(),
});
export const proposedGoalSchema = z
  .object({
    evolution_definition: reviewDefinitionSchema.optional(),
    focus: z.string().trim().min(3).max(300),
    exercise: z.string().trim().min(3).max(2000),
    champion: z.string().trim().min(1).max(60).optional(),
    terms: agreementInputSchema.optional(),
    review_after_games: z.number().int().min(1).max(30).optional(),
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
export const coachingWorkspaceSchema = z
  .object({
    conversation_title: z.string().trim().min(3).max(80).optional(),
    evolution_reviews: z
      .array(
        z
          .object({
            goal_id: identifier,
            definition: reviewDefinitionSchema.optional(),
            assessment: coachAssessmentInputSchema.optional(),
          })
          .strict()
          .refine((item) => !!item.definition || !!item.assessment),
      )
      .min(1)
      .max(2)
      .optional(),
  })
  .strict()
  .refine((item) => !!item.conversation_title || !!item.evolution_reviews);
const proposalState = {
  id: identifier,
  thread_id: identifier,
  run_id: identifier,
  status: z.enum(["pending", "applied", "rejected"]),
  created_at: timestamp,
  applied_at: timestamp.optional(),
  rejected_at: timestamp.optional(),
  context_version: z
    .string()
    .regex(/^[0-9a-f]{64}$/)
    .optional(),
  title_revision: z.number().int().nonnegative().optional(),
};
const goalProposalSchema = z.object({
  ...proposalState,
  kind: z.literal("goal"),
  goal: proposedGoalSchema.omit({ reason: true }).extend({ id: identifier }),
  reason: z.string().max(2000).optional(),
  goal_id: identifier.optional(),
});
export const chatProposalSchema = z.discriminatedUnion("kind", [
  goalProposalSchema,
  z.object({
    ...proposalState,
    kind: z.literal("plan"),
    plan: trainingPlanSchema,
    replaces: z.array(z.object({ id: identifier, focus: z.string() })).max(2),
    goal_ids: z.array(identifier).max(2).optional(),
  }),
  z.object({
    ...proposalState,
    kind: z.literal("workspace"),
    workspace: coachingWorkspaceSchema,
  }),
  z.object({
    ...proposalState,
    kind: z.literal("followup"),
    followup: coachingFollowupSchema.nullable(),
    previous_followup: coachingFollowupSchema.nullable(),
  }),
]);
export const chatBackupSchema = z
  .object({
    version: z.union([z.literal(1), z.literal(2)]),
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
  .strict()
  .refine((b) => b.version === 2 || !b.threads.some((t) => t.review));
export type ChatThread = z.infer<typeof chatThreadSchema>;
export type ChatMessage = z.infer<typeof chatMessageSchema>;
export type ChatProposal = z.infer<typeof chatProposalSchema>;
export type GoalProposal = z.infer<typeof goalProposalSchema>;
export type ChatBackup = z.infer<typeof chatBackupSchema>;
export type ChatSelection = z.infer<typeof chatSelectionSchema>;
export type ChatMessageInput = z.infer<typeof chatMessageInputSchema>;
export function canAttachReplayImages(
  status: CoachStatus,
  choice: CoachChoice,
) {
  return (
    status.connected &&
    status.authenticated &&
    status.replay_image_transport === true &&
    resolveCoachModel(status.models, choice)?.model.image_input === true
  );
}

export interface CoachStatus {
  replay_image_transport?: boolean;
  connected: boolean;
  authenticated: boolean;
  auth_mode?: string | null;
  models: CoachModel[];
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
