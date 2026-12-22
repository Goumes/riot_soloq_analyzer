import { z } from "zod";
import { coachChoiceSchema, chatMessageInputSchema } from "./chat.ts";
import {
  evolutionDraftSchema,
  evolutionFiltersSchema,
} from "./evolution-scope.ts";

const ids = z.array(z.string().min(1).max(150)).max(30);
const filter = z.string().max(100);
export const workspaceSchema = z
  .object({
    "matches.onReturn": z.boolean(),
    // Legacy setting does not opt a profile into checks on return.
    "matches.afterGame": z.boolean(),
    "matches.filters": z
      .object({
        champion: filter,
        patch: filter,
        result: z.enum(["all", "win", "loss"]),
        review: z.enum(["all", "reviewed", "pending"]),
        query: z.string().max(300),
        onlyEligible: z.boolean(),
      })
      .strict(),
    "evolution.filters": evolutionFiltersSchema,
    "evolution.goalId": z.string().min(1).max(150),
    "evolution.trainingGoalId": z.string().min(1).max(150),
    "evolution.filtersByView": z
      .record(z.string().min(1).max(150), evolutionFiltersSchema)
      .refine((value) => Object.keys(value).length <= 100),
    "training.attempts": z.record(
      z.string().max(350),
      z.strictObject({ key: z.string().max(10000), id: z.string().max(150) }),
    ),
    "training.last": z.record(z.string().max(150), ids),
    "training.thread": z.string().min(1).max(150).nullable(),
    "training.reviewed": z.record(
      z.string().max(150),
      z.array(z.string().max(150)).max(1500),
    ),
    "training.omitted": z.record(
      z.string().max(320),
      z.array(z.string().min(1).max(150)).max(1500),
    ),
    "coach.replayModes": z.record(
      z.string().min(1).max(150),
      chatMessageInputSchema.shape.decision.unwrap().nullable(),
    ),
    "coach.pending": z.record(
      z.string().max(150),
      z.strictObject({
        id: z.string().max(150),
        content: z.string().max(20000),
      }),
    ),
    "coach.contexts": z.record(
      z.string().max(16000),
      z.strictObject({
        thread: z.string().max(150).optional(),
        context: z.strictObject({
          label: z.string().max(1000),
          match_ids: ids,
          goal_ids: ids,
          training_turn: chatMessageInputSchema.shape.training_turn,
          evolution_scope: chatMessageInputSchema.shape.evolution_scope,
        }),
        draft: z.string().max(20000),
      }),
    ),
    "coach.replayDrafts": z.record(
      z.string().min(1).max(150),
      z.string().max(20000),
    ),
    "coach.guides": z.record(
      z.string().min(1).max(320),
      z.strictObject({
        version: z.literal(1),
        prepared: z.boolean().optional(),
        focus: z.enum(["all", "survival", "objectives", "rotations"]),
        steps: z
          .array(
            z.strictObject({
              hidden: z.boolean().optional(),
              seconds: z.number().int().nonnegative(),
              event: z.string().min(1).max(150).optional(),
              thread: z.string().min(1).max(150).optional(),
            }),
          )
          .max(1500),
        pending: z.string().min(1).max(150).optional(),
        free: z.string().min(1).max(150).optional(),
      }),
    ),
    "coach.mode": z.enum(["chat", "manual"]),
    "coach.inference": coachChoiceSchema,
    "coach.chatDraft": z.string().max(20000),
    "coach.selectedThread": z.string().max(150).nullable(),
    "coach.matchIds": ids,
    "coach.goalIds": ids,
    "coach.evolutionDraft": z.union([evolutionDraftSchema, z.literal(false)]),
    "coach.threadWorkspace": z
      .record(
        z.string().min(1).max(150),
        z
          .object({
            draft: z.string().max(20000),
            matchIds: ids,
            goalIds: ids,
            evolutionDraft: evolutionDraftSchema.optional(),
          })
          .strict(),
      )
      .refine((value) => Object.keys(value).length <= 40),
    "coach.manualQuestion": z.string().max(5000),
    "coach.manualTitle": z.string().max(160),
    "coach.manualResponse": z.string().max(200000),
    "coach.manualMatches": ids,
    "coach.manualGoals": ids,
    "goals.showArchived": z.boolean(),
    "goals.showOtherRoles": z.boolean(),
    "forms.drafts": z
      .record(
        z.string().max(320),
        z.record(z.string().max(50), z.string().max(10000)),
      )
      .refine((value) => Object.keys(value).length <= 100),
  })
  .partial()
  .strict();
export type Workspace = z.infer<typeof workspaceSchema>;
export type WorkspaceKey = keyof Workspace;
export const workspaceEntrySchema = z
  .object({ key: workspaceSchema.keyof(), value: z.unknown() })
  .strict()
  .superRefine((entry, ctx) => {
    if (
      entry.value === undefined ||
      !workspaceSchema.shape[entry.key].safeParse(entry.value).success
    )
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "El valor de la preferencia no es válido.",
      });
  });
