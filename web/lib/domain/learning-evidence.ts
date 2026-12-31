import type { MatchSummary } from "./types.ts";
import type { ChatMessageInput } from "./chat.ts";

type Finding = "yes" | "no" | "unknown";
type Context = Pick<MatchSummary, "champion" | "patch" | "role"> & {
  agreement: string;
  skill: string;
  situation: string;
};

export type Observation = Context & {
  version: 1;
  profile: string;
  match_id: string;
  seconds: number;
  kind: "first" | "correction" | "revisit";
  revision: number;
  source: string;
  declaration: string;
  justification: string;
  method: NonNullable<ChatMessageInput["decision"]>["method"];
  assistance: "none" | "hint" | "solution" | "unknown";
  knowledge: Finding;
  recognition: Finding;
  decision: Finding;
  execution: Finding;
};

function count(
  rows: Observation[],
  field: "knowledge" | "recognition" | "decision" | "execution",
) {
  const evaluated = rows.filter((row) => row[field] !== "unknown");
  const favorable = evaluated.filter((row) => row[field] === "yes").length;
  return {
    favorable: evaluated.length ? favorable : null,
    evaluated: evaluated.length,
    unknown: rows.length - evaluated.length,
  };
}

// Supply current summaries from the selected profile. Never use a saved assessment
// to justify a new one after a correction or a change to the match source.
export function learningEvidence(
  profile: string,
  context: Context,
  matches: readonly Pick<
    MatchSummary,
    | "champion"
    | "patch"
    | "role"
    | "match_id"
    | "game_duration_seconds"
    | "evidence_version"
  >[],
  observations: readonly Observation[],
) {
  const sources = new Map(matches.map((m) => [m.match_id, m]));
  const cases = new Map<string, Observation>();
  const conflicts = new Set<string>();
  const originals = new Set<string>();
  for (const row of observations) {
    if (row.profile !== profile || row.skill !== context.skill) continue;
    const key = JSON.stringify([row.match_id, row.seconds]);
    if (row.kind === "revisit") continue;
    if (row.kind === "first" && row.revision === 1) originals.add(key);
    const old = cases.get(key);
    if (!old || row.revision > old.revision) {
      cases.set(key, row);
      conflicts.delete(key);
    } else if (
      row.revision === old.revision &&
      (Object.keys(row) as (keyof Observation)[]).some((k) => row[k] !== old[k])
    ) {
      conflicts.add(key);
    }
  }
  const comparable: Observation[] = [];
  const excluded = { conflict: 0, unverified: 0, context: 0 };
  for (const [key, row] of cases) {
    const match = sources.get(row.match_id);
    if (conflicts.has(key)) excluded.conflict++;
    else if (
      !originals.has(key) ||
      !Number.isSafeInteger(row.revision) ||
      (row.kind === "first" ? row.revision !== 1 : row.revision < 2) ||
      !match?.evidence_version ||
      match.evidence_version !== row.source ||
      !Number.isInteger(row.seconds) ||
      row.seconds < 0 ||
      row.seconds > match.game_duration_seconds ||
      !row.justification.trim()
    )
      excluded.unverified++;
    else if (
      row.agreement !== context.agreement ||
      row.situation !== context.situation ||
      (["role", "champion", "patch"] as const).some(
        (k) => !context[k] || row[k] !== context[k] || match[k] !== context[k],
      )
    )
      excluded.context++;
    else comparable.push(row);
  }
  const autonomous = comparable.filter((r) => r.assistance === "none");
  const assisted = comparable.filter(
    (r) => r.assistance === "hint" || r.assistance === "solution",
  );
  const discrepancy = comparable.filter(
    (r) => r.recognition === "yes" && r.execution === "no",
  );
  return {
    comparable,
    excluded,
    knowledge: count(comparable, "knowledge"),
    recognition: count(comparable, "recognition"),
    decision: count(comparable, "decision"),
    execution: count(comparable, "execution"),
    autonomousRecognition: count(autonomous, "recognition"),
    assistedRecognition: count(assisted, "recognition"),
    unknownAssistance: comparable.length - assisted.length - autonomous.length,
    discrepancy,
    suggestion:
      new Set(discrepancy.map((r) => r.match_id)).size > 1
        ? "Reconociste la señal en revisión y la ejecución falló en varias partidas. Puedes ensayar la acción con una señal concreta. Estos casos no identifican la causa."
        : null,
  };
}
