import { z } from "zod";
import { isMatchTimestamp } from "./analytics.ts";
import { agreementSchema, personalGoal } from "./training-agreement.ts";
import type { Goal, Annotation, MatchSummary } from "./types.ts";

const id = z.string().trim().min(1).max(150);
export const practiceSchema = z.strictObject({
  agreementId: id,
  response: z.enum(["tried", "skipped", "no-opportunity"]),
  request: id,
});
export const decisionSchema = z
  .strictObject({
    request: id,
    agreementId: id,
    action: z.enum(["keep", "adjust", "achieved", "abandoned", "resume"]),
    reason: z.string().trim().min(1).max(2000),
    at: z.number().refine(isMatchTimestamp),
    evidence: z.array(
      z.strictObject({
        matchId: id,
        source: id.nullable(),
        value: z.number().nullable(),
        response: practiceSchema.shape.response.optional(),
      }),
    ),
  })
  .refine(
    (d) => new Set(d.evidence.map((o) => o.matchId)).size === d.evidence.length,
    "Partida repetida en la revisión.",
  );
const historySchema = z.strictObject({
  versions: z.array(agreementSchema),
  decisions: z.array(decisionSchema),
});
export type PersonalHistory = z.infer<typeof historySchema>;
export type Practice = z.infer<typeof practiceSchema>;
export type Decision = z.infer<typeof decisionSchema>;

export function validPersonalGoal(goal: Goal) {
  const parsed = agreementSchema.safeParse(goal.agreement);
  const history = historySchema.safeParse(
    goal.personal_history ?? { versions: [], decisions: [] },
  );
  if (
    !parsed.success ||
    !history.success ||
    goal.outcome !== undefined ||
    !id.safeParse(goal.id).success
  )
    return false;
  const projection = personalGoal(goal.id, parsed.data);
  for (const key of [
    "focus",
    "exercise",
    "role",
    "champion",
    "success_criterion",
    "after_game_start_timestamp",
    "review_after_games",
  ]) {
    if ((goal[key] ?? null) !== (projection[key] ?? null)) return false;
  }
  const chain = [...history.data.versions, parsed.data];
  if (
    new Set(chain.map((a) => a.id)).size !== chain.length ||
    chain[0].previous !== null
  )
    return false;
  const requests = new Set<string>();
  let i = 0,
    at = chain[0].effective;
  let closed: "achieved" | "abandoned" | undefined;
  for (const d of history.data.decisions) {
    if (
      d.at < at ||
      requests.has(d.request) ||
      d.agreementId !== chain[i].id ||
      (d.action === "resume") !== !!closed
    )
      return false;
    requests.add(d.request);
    at = d.at;
    if (d.action === "adjust" || d.action === "resume") {
      const next = chain[i + 1];
      if (
        !next ||
        next.previous !== chain[i].id ||
        next.effective !== at ||
        next.effective <= chain[i].effective
      )
        return false;
      i++;
      closed = undefined;
    } else if (d.action !== "keep") closed = d.action;
  }
  return (
    i === chain.length - 1 &&
    (closed
      ? goal.status === (closed === "achieved" ? "completed" : "retired")
      : goal.status === "active" || goal.status === "paused")
  );
}

export function practiceKey(note: Annotation) {
  return JSON.stringify([
    note.goal_id,
    note.practice?.agreementId,
    note.match_id,
  ]);
}

export function acceptsPractice(goal: Goal | undefined, note: Annotation) {
  if (!note.practice) return true;
  return (
    !!goal?.agreement &&
    note.goal_id === goal.id &&
    [goal.agreement, ...(goal.personal_history?.versions ?? [])].some(
      (a) => a.id === note.practice!.agreementId,
    ) &&
    note.exercise_applied ===
      (note.practice.response === "no-opportunity"
        ? null
        : note.practice.response === "tried")
  );
}

export type PracticeMatch = Pick<
  MatchSummary,
  "game_start_timestamp" | "champion" | "role" | "patch"
> & { queue_id?: unknown };
export function inPracticePeriod(
  goal: Goal | undefined,
  agreementId: string,
  match: PracticeMatch | undefined,
  until = Infinity,
  resume = false,
) {
  if (!goal?.agreement || !match) return false;
  const a = [goal.agreement, ...(goal.personal_history?.versions ?? [])].find(
    (a) => a.id === agreementId,
  );
  if (!a) return false;
  const end =
    goal.personal_history?.decisions.find(
      (d) => d.agreementId === a.id && d.action !== "keep",
    )?.at ?? Infinity;
  const p = a.terms.population;
  return (
    match.game_start_timestamp > (resume ? end : a.effective) &&
    match.game_start_timestamp <= (resume ? until : Math.min(end, until)) &&
    match.queue_id === p.queue &&
    (!p.role || match.role === p.role) &&
    (!p.champion || match.champion === p.champion) &&
    (!p.patch || match.patch === p.patch)
  );
}
