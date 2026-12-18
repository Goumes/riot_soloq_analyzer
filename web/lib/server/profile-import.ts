import {
  preserveMatchEvidence,
  ValidationError,
  type ImportDocument,
} from "../domain/importer.ts";
import type {
  CoachingContext,
  JsonRecord,
  MatchDetail,
  Player,
} from "../domain/types.ts";

function mergeContextRecords<T extends JsonRecord>(current: T[], backup: T[]) {
  const known = new Set(current.map((record) => record.id));
  const added = backup.filter((record) => !known.has(record.id));
  return added.length ? [...current, ...added] : current;
}

export function retainPublishedEvidence(
  previous: MatchDetail | null | undefined,
  incoming: MatchDetail,
  referencedEvents: ReadonlySet<string> | undefined,
) {
  const merged = preserveMatchEvidence(previous, incoming);
  if (!previous) return merged;
  const validTimeline = previous.timeline?.data_quality.valid_for_event_metrics;
  if (
    (previous.data_quality.eligible_for_coaching &&
      !merged.data_quality.eligible_for_coaching) ||
    (validTimeline && !merged.timeline?.data_quality.valid_for_event_metrics)
  )
    return previous;
  const retainedEvents = new Set(
    merged.timeline?.events.map((event) => event.event_id),
  );
  if (
    (validTimeline &&
      previous.timeline!.events.some(
        (event) => !retainedEvents.has(event.event_id),
      )) ||
    [...(referencedEvents ?? [])].some((id) => !retainedEvents.has(id))
  )
    return previous;
  return merged;
}

export function validateImportReferences(
  doc: ImportDocument,
  availableIds: ReadonlySet<string>,
  goalIds: ReadonlySet<string>,
  hasEvent: (matchId: string, eventId: string) => boolean,
) {
  for (const note of doc.annotations ?? []) {
    if (
      !availableIds.has(note.match_id) ||
      (note.goal_id && !goalIds.has(note.goal_id))
    )
      throw new ValidationError(
        "Una nota de la copia referencia una partida u objetivo inexistente.",
      );
    if (note.event_id && !hasEvent(note.match_id, note.event_id))
      throw new ValidationError("Una nota referencia un evento inexistente.");
  }
  for (const session of doc.sessions ?? []) {
    if (
      session.match_ids.some((id) => !availableIds.has(id)) ||
      session.goal_ids.some((id) => !goalIds.has(id))
    )
      throw new ValidationError(
        "Una sesión referencia partidas u objetivos inexistentes.",
      );
  }
}

export function resolveImportIdentity(
  doc: ImportDocument,
  existing: Player | null,
) {
  if (
    existing?.platform === doc.player.platform &&
    existing.previous_puuids?.includes(doc.player.puuid)
  )
    doc = {
      ...doc,
      player: {
        ...doc.player,
        puuid: existing.puuid,
        previous_puuids: existing.previous_puuids,
      },
    };
  else if (
    existing?.puuid === doc.player.puuid &&
    existing.previous_puuids?.length
  )
    doc = {
      ...doc,
      player: {
        ...doc.player,
        previous_puuids: [
          ...new Set([
            ...existing.previous_puuids,
            ...(doc.player.previous_puuids || []),
          ]),
        ].slice(-32),
      },
    };
  if (
    existing &&
    (existing.puuid !== doc.player.puuid ||
      existing.platform !== doc.player.platform)
  )
    throw new ValidationError(
      "Este perfil ya pertenece a otra cuenta. Añade o selecciona su perfil para importar sin mezclar jugadores.",
    );
  return doc;
}

export function mergeImportContext(
  existingContext: CoachingContext | null,
  doc: ImportDocument,
) {
  const backupContext = doc.context;
  const fullBackup = doc.source === "full_analysis";
  const contextForNotes =
    existingContext && backupContext
      ? {
          ...existingContext,
          active_goals: mergeContextRecords(
            existingContext.active_goals,
            backupContext.active_goals,
          ),
          ...(fullBackup && {
            hypotheses: mergeContextRecords(
              existingContext.hypotheses,
              backupContext.hypotheses,
            ),
            coaching_history: mergeContextRecords(
              existingContext.coaching_history,
              backupContext.coaching_history,
            ),
            player_feedback: mergeContextRecords(
              existingContext.player_feedback,
              backupContext.player_feedback,
            ),
          }),
        }
      : existingContext || backupContext;
  return contextForNotes;
}

export function resolveImportReferences(
  doc: ImportDocument,
  incoming: ReadonlyMap<string, MatchDetail>,
  previousDetails: ReadonlyMap<string, MatchDetail>,
  references: ReadonlyMap<string, Set<string>>,
  availableIds: ReadonlySet<string>,
  goalIds: ReadonlySet<string>,
) {
  const matches = new Map(
    [...incoming].map(([id, match]) => [
      id,
      retainPublishedEvidence(
        previousDetails.get(id),
        match,
        references.get(id),
      ),
    ]),
  );
  for (const [id, events] of references) {
    const eventIds = new Set(
      matches.get(id)?.timeline?.events.map((event) => event.event_id),
    );
    if (
      !previousDetails.has(id) &&
      [...events].some((event) => !eventIds.has(event))
    )
      throw new ValidationError(
        "La copia no incluye los eventos referenciados de la partida guardada.",
      );
  }
  validateImportReferences(
    doc,
    availableIds,
    goalIds,
    (id, eventId) =>
      (matches.get(id) ?? previousDetails.get(id))?.timeline?.events.some(
        (event) => event.event_id === eventId,
      ) ?? false,
  );
  const reviewedIds = new Set(
    (doc.annotations ?? [])
      .filter((note) => note.kind === "review")
      .map((note) => note.match_id),
  );
  return { matches, reviewedIds };
}
