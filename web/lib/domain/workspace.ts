import { z } from "zod";

const ids = z.array(z.string().min(1).max(150)).max(30);
const filter = z.string().max(100);
const evolutionFilters = z
  .object({
    champion: filter,
    patch: filter,
    size: z.union([z.literal(5), z.literal(10), z.literal(20)]),
    metric: z.string().regex(/^[a-z][a-z0-9_]{0,99}$/),
    mode: z.enum(["mean", "median"]),
  })
  .strict();
export const workspaceSchema = z
  .object({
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
    "evolution.filters": evolutionFilters,
    "evolution.goalId": z.string().min(1).max(150),
    "evolution.trainingGoalId": z.string().min(1).max(150),
    "evolution.filtersByView": z
      .record(z.string().min(1).max(150), evolutionFilters)
      .refine((value) => Object.keys(value).length <= 100),
    "coach.mode": z.enum(["chat", "manual"]),
    "coach.chatDraft": z.string().max(20000),
    "coach.selectedThread": z.string().max(150).nullable(),
    "coach.matchIds": ids,
    "coach.goalIds": ids,
    "coach.threadWorkspace": z
      .record(
        z.string().min(1).max(150),
        z
          .object({ draft: z.string().max(20000), matchIds: ids, goalIds: ids })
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
        z.string().max(180),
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
