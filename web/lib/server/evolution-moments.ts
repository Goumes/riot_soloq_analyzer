import { z } from "zod";
import { goalProgress } from "../domain/analytics.ts";
import { activeTrainingGoals } from "../domain/evolution.ts";
import { trainingRole } from "../domain/profiles.ts";
import {
  reviewDefinition,
  trainingMoments,
  type TrainingMomentsResult,
} from "../domain/training-review.ts";
import type { MatchDetail } from "../domain/types.ts";
import { HttpError } from "./http.ts";
import type { Repository } from "./repository.ts";

const identifier = z.string().min(1).max(150);
const inputSchema = z
  .object({
    goal_id: identifier,
    match_ids: z.array(identifier).min(1).max(5),
  })
  .strict();

export async function evolutionMoments(
  repo: Pick<Repository, "context" | "match">,
  input: unknown,
): Promise<TrainingMomentsResult> {
  const validation = inputSchema.safeParse(input);
  if (!validation.success)
    throw new HttpError(400, "La selección de partidas no es válida.");
  const ids = [...new Set(validation.data.match_ids)];
  const context = await repo.context();
  const goal = activeTrainingGoals({ context }).find(
    (candidate) => candidate.id === validation.data.goal_id,
  );
  if (!goal)
    throw new HttpError(404, "Este objetivo no está activo en la cuenta.");
  const moments = reviewDefinition(goal).sections.find(
    (section) => section.kind === "moments",
  );
  if (!moments)
    throw new HttpError(
      409,
      "El objetivo ya no tiene una sección de momentos. Actualiza la revisión.",
    );
  const results = await Promise.allSettled(ids.map((id) => repo.match(id)));
  const matches = results.flatMap<MatchDetail>((result) =>
    result.status === "fulfilled" && result.value ? [result.value] : [],
  );
  const { match_ids } = goalProgress(goal, matches);
  if (
    match_ids.length !== matches.length ||
    matches.some((match) => match.role !== trainingRole(context))
  )
    throw new HttpError(
      409,
      "Estas partidas ya no pertenecen al objetivo. Actualiza la revisión.",
    );
  return {
    moments: matches
      .flatMap((detail) => trainingMoments(detail, moments.sources))
      .slice(0, 6),
    reliableTimelines: matches.filter(
      (match) => match.timeline?.data_quality.valid_for_event_metrics,
    ).length,
    failed: matches.length !== ids.length,
  };
}
