import { z } from "zod";
import {
  agreementInputSchema,
  personalGoal,
} from "../domain/training-agreement.ts";
import { validateContext } from "../domain/importer.ts";
import { decisionSchema, practiceSchema } from "../domain/personal-records.ts";
import { personalReading } from "../domain/training-reading.ts";
import type { Annotation, Goal } from "../domain/types.ts";
import { HttpError } from "./http.ts";
import type { Repository } from "./repository.ts";
import { personalReports } from "./personal-training.ts";

const id = z.string().trim().min(1).max(150);
const base = { profile: id, request: id };
const existing = { ...base, goalId: id, agreementId: id };
const command = z.discriminatedUnion("action", [
  z.strictObject({
    ...base,
    action: z.literal("start"),
    terms: agreementInputSchema,
    confirmed: z.literal(true),
  }),
  z.strictObject({
    ...existing,
    action: z.literal("practice"),
    matchId: id,
    response: practiceSchema.shape.response,
    note: z.string().trim().max(1200).optional(),
    previousRequest: id.nullable(),
  }),
  z.strictObject({
    ...existing,
    action: decisionSchema.shape.action,
    reason: decisionSchema.shape.reason,
    matchIds: z.array(id).max(30),
    terms: agreementInputSchema.optional(),
    confirmed: z.literal(true),
  }),
]);
function stale(): never {
  throw new HttpError(
    409,
    "El perfil o el ejercicio ha cambiado. Revisa la versión actual.",
  );
}
export async function savePersonalRecord(
  repo: Repository,
  input: unknown,
  now = Date.now(),
) {
  const result = command.safeParse(input);
  if (!result.success) throw new HttpError(400, result.error.issues[0].message);
  const cmd = result.data;
  if (cmd.profile !== repo.profileId) stale();
  const context = await repo.context();
  const player = await repo.player();
  if (!context || !player) stale();
  const goals = context.active_goals;
  const prior = goals.find(
    (g) =>
      g.id === cmd.request ||
      g.personal_history?.decisions.some((d) => d.request === cmd.request),
  );
  if (prior) {
    if (
      cmd.action === "start" &&
      prior.id === cmd.request &&
      JSON.stringify(
        (prior.personal_history?.versions[0] ?? prior.agreement)?.terms,
      ) === JSON.stringify(cmd.terms)
    )
      return prior;
    if (
      cmd.action !== "start" &&
      cmd.action !== "practice" &&
      cmd.goalId === prior.id
    ) {
      const decision = prior.personal_history?.decisions.find(
        (d) => d.request === cmd.request,
      );
      if (
        decision &&
        decision.agreementId === cmd.agreementId &&
        decision.action === cmd.action &&
        decision.reason === cmd.reason &&
        JSON.stringify(decision.evidence.map((e) => e.matchId)) ===
          JSON.stringify(cmd.matchIds) &&
        JSON.stringify(
          [...(prior.personal_history?.versions ?? []), prior.agreement].find(
            (a) => a?.id === cmd.request,
          )?.terms,
        ) === JSON.stringify(cmd.terms)
      )
        return prior;
    }
    stale();
  }
  let next: Goal;
  let guard:
    | Awaited<ReturnType<Repository["assessmentEvidence"]>>["sources"]
    | undefined;
  if (cmd.action === "start") {
    next = personalGoal(cmd.request, {
      id: cmd.request,
      version: 2,
      effective: now,
      previous: null,
      terms: cmd.terms,
    });
  } else {
    const goal = goals.find((g) => g.id === cmd.goalId);
    if (!goal?.agreement || goal.agreement.id !== cmd.agreementId) stale();
    const current = goal.agreement;
    const history = goal.personal_history ?? { versions: [], decisions: [] };
    const snapshot =
      cmd.action === "practice"
        ? null
        : await repo.assessmentEvidence(goal.role ?? "", [goal.id]);
    guard = snapshot?.sources;
    const notes = (snapshot?.notes ?? (await repo.listAnnotations())).filter(
      (n) => n.goal_id === goal.id && n.practice?.agreementId === current.id,
    );
    if (cmd.action === "practice") {
      if (goal.status !== "active") stale();
      const old = notes.find((n) => n.match_id === cmd.matchId);
      const body = cmd.note ?? old?.body ?? "";
      if (old?.practice?.request === cmd.request) {
        if (old.practice.response !== cmd.response || old.body !== body)
          stale();
        return old;
      }
      if ((old?.practice?.request ?? null) !== cmd.previousRequest) stale();
      const match = (await repo.listMatches()).find(
        (m) => m.match_id === cmd.matchId,
      );
      if (!match || !personalReading(current, [match]).total) stale();
      const stamp = new Date(now).toISOString();
      const record: Annotation = {
        id: old?.id ?? crypto.randomUUID(),
        match_id: cmd.matchId,
        goal_id: goal.id,
        kind: "reflection",
        body,
        exercise_applied:
          cmd.response === "no-opportunity" ? null : cmd.response === "tried",
        event_id: null,
        timestamp_seconds: null,
        vod_url: null,
        vod_offset_seconds: 0,
        created_at: old?.created_at ?? stamp,
        updated_at: stamp,
        practice: {
          request: cmd.request,
          agreementId: current.id,
          response: cmd.response,
        },
      };
      await repo.savePractice(record, context, old);
      return record;
    }
    const renew = cmd.action === "adjust" || cmd.action === "resume";
    if (
      renew !== !!cmd.terms ||
      (cmd.action === "resume"
        ? !["completed", "retired"].includes(goal.status)
        : goal.status !== "active")
    )
      stale();
    const ids = new Set(cmd.matchIds);
    const rows = snapshot!.matches.filter((m) => ids.has(m.match_id));
    const [report] = await personalReports(
      repo,
      [{ ...goal, status: "active" }],
      rows,
    );
    const evidence = cmd.matchIds.map((matchId) => {
      const o = report.reading.observations.find((o) => o.matchId === matchId);
      if (
        !o ||
        o.started > now ||
        (cmd.action === "resume" &&
          o.started <= (history.decisions.at(-1)?.at ?? Infinity))
      )
        stale();
      return {
        matchId,
        source: o.source,
        value: o.value,
        response: notes.find((n) => n.match_id === matchId)?.practice?.response,
      };
    });
    const decision = decisionSchema.parse({
      request: cmd.request,
      agreementId: current.id,
      action: cmd.action,
      reason: cmd.reason,
      at: now,
      evidence,
    });
    next = cmd.terms
      ? personalGoal(goal.id, {
          version: 2,
          id: cmd.request,
          previous: current.id,
          effective: now,
          terms: cmd.terms,
        })
      : {
          ...goal,
          status:
            cmd.action === "achieved"
              ? "completed"
              : cmd.action === "abandoned"
                ? "retired"
                : "active",
        };
    next.personal_history = {
      versions: renew ? [...history.versions, current] : history.versions,
      decisions: [...history.decisions, decision],
    };
  }
  const updated = {
    ...context,
    active_goals:
      cmd.action === "start"
        ? [...goals, next]
        : goals.map((g) => (g.id === next.id ? next : g)),
  };
  validateContext(updated, player);
  await repo.saveContextRecord(updated, undefined, context, guard);
  return next;
}
