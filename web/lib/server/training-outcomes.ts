import { z } from "zod";
import { trainingRole } from "../domain/profiles.ts";
import {
  currentSamples,
  outcomeActionSchema,
  outcomeConfirmation,
  outcomeSince,
  startOutcome,
  type OutcomeReview,
} from "../domain/training-outcomes.ts";
import { validateContext } from "../domain/importer.ts";
import type { CoachingContext, Goal } from "../domain/types.ts";
import { HttpError } from "./http.ts";
import type { Repository } from "./repository.ts";
import type { ChatRepository } from "./chat-repository.ts";

const command = z.strictObject({
  profile: z.string().min(1),
  goal: z.string().min(1),
  choice: outcomeActionSchema,
  confirmed: z.literal(true),
  version: z.string().regex(/^[a-f0-9]{64}$/),
});
function conflict(): never {
  throw new HttpError(
    409,
    "Han cambiado el perfil, el objetivo o las partidas. Vuelve a revisar la comparación.",
  );
}

// Generic edits must not fabricate or silently replace a confirmed series.
export function checkOutcomeEdits(
  previous: CoachingContext | null,
  next: CoachingContext,
) {
  const tracked = (context: CoachingContext | null) =>
    context?.active_goals
      .filter((g) => g.outcome || g.agreement)
      .map((g) => [
        g.id,
        g.role,
        g.champion,
        g.exercise,
        g.status === "paused" ? "active" : g.status,
        g.outcome,
        g.agreement,
        g.personal_history,
      ]) ?? [];
  if (JSON.stringify(tracked(previous)) !== JSON.stringify(tracked(next)))
    conflict();
}

export async function confirmOutcome(
  repo: Repository,
  chats: ChatRepository,
  input: unknown,
  now = Date.now(),
) {
  const parsed = command.safeParse(input);
  if (!parsed.success)
    throw new HttpError(
      400,
      "Confirma una operación válida sobre el seguimiento.",
    );
  const { profile, goal: id, choice, version } = parsed.data;
  if (profile !== repo.profileId || profile !== chats.profileId) conflict();
  const previous = await repo.context();
  const goal = previous?.active_goals.find((g) => g.id === id);
  if (!previous || !goal) conflict();
  const outcome = goal.outcome;
  const prior = outcome?.reviews.find((r) => r.request === version);
  if (prior) {
    if (
      prior.action !== choice.action ||
      prior.nextExercise !==
        (choice.action === "adjust" ? choice.nextExercise : undefined)
    )
      conflict();
    return { ok: true };
  }
  if (outcome?.startRequest === version && choice.action === "start")
    return { ok: true };
  const role = trainingRole(previous);
  if (
    goal.status !== "active" ||
    (goal.role && goal.role !== role) ||
    (outcome && outcome.role !== role)
  )
    conflict();
  const { matches, sources } = await repo.assessmentEvidence(role, [id]);
  if (
    (await outcomeConfirmation(profile, goal, role, matches, choice, now)) !==
    version
  )
    conflict();
  let next: Goal;
  if (choice.action === "start") {
    if (outcome) conflict();
    const started = startOutcome(goal, matches, role, now, version);
    if (!started)
      throw new HttpError(
        400,
        "Necesitas diez partidas válidas del mismo rol para fijar la referencia.",
      );
    next = { ...goal, outcome: started };
  } else {
    if (!outcome || outcome.reviews.at(-1)?.action === "close") conflict();
    const samples = currentSamples(outcome, matches, now);
    if (
      choice.action === "adjust" &&
      choice.nextExercise === goal.exercise?.trim()
    )
      throw new HttpError(400, "Indica qué cambiarás del ejercicio.");
    const review: OutcomeReview = {
      at: now,
      since: outcomeSince(outcome),
      samples,
      exercise: goal.exercise ?? "",
      request: version,
      ...choice,
    };
    next = {
      ...goal,
      outcome: { ...outcome, reviews: [...outcome.reviews, review] },
    };
    if (choice.action === "adjust") next.exercise = choice.nextExercise;
    if (choice.action === "close") next.status = "completed";
  }
  const context = {
    ...previous,
    active_goals: previous.active_goals.map((g) => (g.id === id ? next : g)),
  };
  const player = await repo.player();
  if (!player) conflict();
  validateContext(context, player);
  await chats.applyGoals([], previous, context, { assessmentSources: sources });
  return { ok: true };
}
