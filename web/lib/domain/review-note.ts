import type { Annotation } from "./types.ts";

// Keep literal first-person statements. A question is not a declared action.
export function readReviewNote(body: string) {
  const statements = body
    .split(
      /(?<=[.!?;])\s+|\n+|,\s*(?=(?:pero\s+)?(?:podría|debería|habría|la próxima vez)\s)/iu,
    )
    .map((text) => text.trim())
    .filter((text) => text.length <= 5000 && !/[¿?]/.test(text));
  return {
    kind: /[¿?]/.test(body) ? "question" : "reflection",
    decision:
      statements.find((s) =>
        /^(?:quería|mi intención era|mi idea era|intenté|decidí|buscaba)\s+\S/iu.test(
          s,
        ),
      ) ?? "",
    alternative:
      statements.find((s) =>
        /^(?:pero\s+)?(?:podría haber|debería haber|habría sido mejor|la próxima vez|otra opción era|en vez de)\s+\S/iu.test(
          s,
        ),
      ) ?? "",
  } as const;
}

// Only propose automatic values for fields that were not filled in separately.
export function noteOverrides(note: Annotation | null) {
  if (!note) return {};
  const derived = readReviewNote(note.body);
  return {
    kind: note.kind === derived.kind ? "" : note.kind,
    decision: note.decision === derived.decision ? "" : note.decision,
    alternative:
      note.alternative === derived.alternative ? "" : note.alternative,
  };
}

// Imported identifiers can coincide with a new note's draft scope.
// Retain existing editing drafts except where their key is ambiguous.
export function editNoteKey(match: string, id: string) {
  const ambiguous =
    id === "new" || id.startsWith("thread:") || id.startsWith("[");
  return `${ambiguous ? "edit-note" : "note"}:${match}:${id}`;
}
