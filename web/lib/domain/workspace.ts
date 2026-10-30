import { z } from "zod";

const ids = z.array(z.string().min(1).max(150)).max(30);
const filter = z.string().max(100);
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
    "evolution.filters": z
      .object({
        champion: filter,
        patch: filter,
        size: z.union([z.literal(5), z.literal(10), z.literal(20)]),
        metric: z.enum([
          "cs_per_min",
          "damage_per_min",
          "deaths",
          "kill_participation_percent",
          "gold_per_min",
        ]),
        mode: z.enum(["mean", "median"]),
      })
      .strict(),
    "coach.mode": z.enum(["chat", "manual"]),
    "coach.chatDraft": z.string().max(20000),
    "coach.selectedThread": z.string().max(150).nullable(),
    "coach.matchIds": ids,
    "coach.goalIds": ids,
    "coach.manualQuestion": z.string().max(5000),
    "coach.manualTitle": z.string().max(160),
    "coach.manualResponse": z.string().max(200000),
    "coach.manualMatches": ids,
    "coach.manualGoals": ids,
    "goals.showArchived": z.boolean(),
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
