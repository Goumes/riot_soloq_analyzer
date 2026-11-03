import {
  gameEventLabel,
  coachTextParts,
  readableCoachText,
  matchReferenceLabel,
  momentTime,
  referenceHref,
  unresolvedReference,
  type CoachReference,
} from "../domain/coach-references.ts";
import type { Goal, MatchDetail, MatchSummary } from "../domain/types.ts";
import type { Repository } from "./repository.ts";
import type { TrainingReviewDefinition } from "../domain/training-review.ts";

/** Reuse the same reference labels in saved UI text and chat messages. */
export async function readableCoachFields(
  repository: Repository,
  texts: string[],
  knownIds: string[] = [],
) {
  const ids = texts.flatMap((text) =>
    coachTextParts(text, knownIds).flatMap((part) =>
      part.referenceId ? [part.referenceId] : [],
    ),
  );
  const references = Object.fromEntries(
    (await resolveCoachReferences(repository, [...new Set(ids)])).map((ref) => [
      ref.id,
      ref,
    ]),
  );
  return texts.map((text) => readableCoachText(text, references, knownIds));
}
export async function readableReviewDefinition(
  repository: Repository,
  definition: TrainingReviewDefinition,
  knownIds: string[],
) {
  const texts = definition.sections.flatMap((section) => [
    section.title,
    section.explanation ?? "",
    ...(section.kind === "reflections" ? section.questions : []),
  ]);
  const readable = await readableCoachFields(repository, texts, knownIds);
  const clean = (text: string) => readable[texts.indexOf(text)];
  return {
    ...definition,
    sections: definition.sections.map((section) => ({
      ...section,
      title: clean(section.title),
      ...(section.explanation
        ? { explanation: clean(section.explanation) }
        : {}),
      ...(section.kind === "reflections"
        ? { questions: section.questions.map(clean) }
        : {}),
    })),
  };
}

export function matchReferences(
  match: MatchSummary,
  detail?: MatchDetail,
): CoachReference[] {
  const label = matchReferenceLabel(match);
  const references: CoachReference[] = [
    { id: match.match_id, kind: "match", label, match },
  ];
  for (const event of detail?.timeline?.events ?? [])
    references.push({
      id: event.event_id,
      kind: "event",
      label: `${gameEventLabel(event, match)} a ${momentTime(event.timestamp_seconds)} · ${label}`,
      match,
      event,
    });
  for (const snapshot of detail?.timeline?.snapshots ?? [])
    references.push({
      id: snapshot.snapshot_id,
      kind: "snapshot",
      label: `Situación a ${momentTime(snapshot.timestamp_seconds)} · ${label}`,
      match,
      snapshot,
    });
  for (const sequence of detail?.timeline?.review_sequences ?? [])
    references.push({
      id: sequence.sequence_id,
      kind: "sequence",
      label: `Jugada de ${momentTime(sequence.start_seconds)} a ${momentTime(sequence.end_seconds)} · ${label}`,
      match,
      sequence,
    });
  return references;
}
export function goalReference(goal: Goal): CoachReference {
  return { id: goal.id, kind: "goal", label: goal.focus, goal };
}
export function citationCatalog(references: CoachReference[]) {
  return references
    .filter((ref) => ref.kind !== "unavailable")
    .map((ref) => ({
      id: ref.id,
      label: ref.label,
      href: referenceHref(ref.id),
    }));
}
/** Repository is already scoped to the requesting training account. Never fetch an unowned payload. */
export async function resolveCoachReferences(
  repo: Repository,
  ids: string[],
): Promise<CoachReference[]> {
  if (!ids.length) return [];
  const [matches, context] = await Promise.all([
    repo.listMatches(),
    repo.context(),
  ]);
  const goals = new Map(
    context?.active_goals.map((goal) => [goal.id, goalReference(goal)]),
  );
  const knownMatches = new Map(matches.map((match) => [match.match_id, match]));
  const wanted = [...new Set(ids)];
  const cache = new Map<string, Map<string, CoachReference>>();
  for (const id of wanted) {
    if (goals.has(id) || knownMatches.has(id)) continue;
    const matchId = id.split(":")[0];
    const match = knownMatches.get(matchId);
    if (!match || cache.has(matchId)) continue;
    const detail = await repo.match(matchId);
    cache.set(
      matchId,
      new Map(
        matchReferences(match, detail ?? undefined).map((ref) => [ref.id, ref]),
      ),
    );
  }
  return wanted.map(
    (id) =>
      goals.get(id) ||
      (knownMatches.has(id)
        ? matchReferences(knownMatches.get(id)!)[0]
        : cache.get(id.split(":")[0])?.get(id)) ||
      unresolvedReference(id),
  );
}
