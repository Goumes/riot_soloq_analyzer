import { z } from "zod";
import type { evolutionModel } from "./evolution.ts";
import { trainingRoleSchema } from "./profiles.ts";

const identifier = z.string().min(1).max(150);
const filter = z.string().max(100);
export const evolutionFiltersSchema = z
  .object({
    champion: filter,
    patch: filter,
    size: z.union([z.literal(5), z.literal(10), z.literal(20)]),
    metric: z.string().regex(/^[a-z][a-z0-9_]{0,99}$/),
    mode: z.enum(["mean", "median"]),
  })
  .strict();
export type EvolutionFilters = z.infer<typeof evolutionFiltersSchema>;

export const evolutionScopeSchema = z
  .object({
    goal_id: identifier.nullable(),
    role: trainingRoleSchema,
    filters: evolutionFiltersSchema,
    example_ids: z.tuple([identifier, identifier]).refine(([a, b]) => a !== b),
    previous_match_ids: z.array(identifier).max(20),
    current_match_ids: z.array(identifier).max(20),
  })
  .strict();
export type EvolutionScope = z.infer<typeof evolutionScopeSchema>;

export const evolutionDraftSchema = z
  .object({ scope: evolutionScopeSchema, prompt: z.string().min(1).max(2000) })
  .strict();

export function prepareEvolutionScope(
  model: ReturnType<typeof evolutionModel>,
  filters: EvolutionFilters,
): EvolutionScope | null {
  const { goal, role, champion, patch, selected, comparison } = model;
  const { previous, current } = comparison.examples;
  if (!previous || !current) return null;
  return {
    goal_id: goal?.id ?? null,
    role,
    filters: { ...filters, champion, patch, metric: selected.id },
    example_ids: [previous.match.match_id, current.match.match_id],
    previous_match_ids: comparison.previousMatches.map(
      (match) => match.match_id,
    ),
    current_match_ids: comparison.currentMatches.map((match) => match.match_id),
  };
}

function sameMatchIds(left: readonly string[], right: readonly string[]) {
  return (
    left.length === right.length &&
    left.every((id, index) => id === right[index])
  );
}

export function evolutionSelectionMatches(
  scope: EvolutionScope,
  matchIds: string[],
  goalIds: string[],
) {
  return (
    matchIds.length === scope.example_ids.length &&
    scope.example_ids.every((id) => matchIds.includes(id)) &&
    sameMatchIds(scope.goal_id === null ? [] : [scope.goal_id], goalIds)
  );
}

export function sameEvolutionScope(
  left: EvolutionScope,
  right: EvolutionScope,
) {
  return (
    left.goal_id === right.goal_id &&
    left.role === right.role &&
    left.filters.champion === right.filters.champion &&
    left.filters.patch === right.filters.patch &&
    left.filters.metric === right.filters.metric &&
    left.filters.size === right.filters.size &&
    left.filters.mode === right.filters.mode &&
    sameMatchIds(left.example_ids, right.example_ids) &&
    sameMatchIds(left.previous_match_ids, right.previous_match_ids) &&
    sameMatchIds(left.current_match_ids, right.current_match_ids)
  );
}

export function evolutionBlockDates(
  matches: { game_start_timestamp: number }[],
) {
  if (!matches.length) return null;
  const dates = matches.map((match) => match.game_start_timestamp);
  return { from: Math.min(...dates), through: Math.max(...dates) };
}
