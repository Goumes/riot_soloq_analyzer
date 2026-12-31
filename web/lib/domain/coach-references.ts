import type { MetricProvenanceSummary } from "./analysis-provenance.ts";
import type {
  Goal,
  MatchSummary,
  ReviewSequence,
  SampleState,
  TimelineEvent,
} from "./types.ts";
import { coachingSourceName } from "./coach-sources.ts";

type ReferenceLabel = {
  id: string;
  label: string;
};
export type HistoricalCoachReference = ReferenceLabel &
  (
    | { kind: "match"; match: MatchSummary }
    | { kind: "event"; match: MatchSummary; event: TimelineEvent }
    | { kind: "snapshot"; match: MatchSummary; snapshot: SampleState }
    | { kind: "sequence"; match: MatchSummary; sequence: ReviewSequence }
    | { kind: "goal"; goal: Goal }
  );
export interface CoachEvidenceSample {
  label: string;
  value: number | null;
  n: number;
  total: number;
  match_ids: string[];
  exposure_minutes?: number | null;
  from?: number | null;
  through?: number | null;
}
export interface CoachEvidenceSource extends ReferenceLabel {
  type: "riot" | "metric" | "player" | "public" | "replay";
  version: string;
  path: (string | number)[];
  context?: Record<string, unknown>;
  unit?: string;
  definition?: string;
  provenance?: MetricProvenanceSummary;
  samples?: CoachEvidenceSample[];
  coverage?: string;
  record?: HistoricalCoachReference | string;
  match_ids?: string[];
  url?: string;
}
/** IDs remain machine-readable in storage and links; displayed labels come from the server. */
export type CoachReference =
  | HistoricalCoachReference
  | (ReferenceLabel & {
      kind: "source";
      source: CoachEvidenceSource;
      freshness: "current" | "changed" | "unknown";
    })
  | (ReferenceLabel & { kind: "unavailable" })
  | (ReferenceLabel & { kind: "unverified" });
export type ReferenceMap = Record<string, CoachReference>;
const prefix = "soloq://reference/";
export const unverifiedSourceId = "unverified-source";
export const unverifiedSource = (id = unverifiedSourceId): CoachReference => ({
  id,
  kind: "unverified",
  label: "Respaldo sin verificar",
});
export const referenceHref = (id: string) => prefix + encodeURIComponent(id);
export function referenceId(href: string): string | null {
  if (!href.startsWith(prefix)) return null;
  try {
    const id = decodeURIComponent(href.slice(prefix.length));
    return id.length > 0 &&
      id.length <= 200 &&
      // eslint-disable-next-line no-control-regex -- Reference IDs cannot contain ASCII control characters.
      !/[\s<>/\\?#\u0000-\u001f]/.test(id)
      ? id
      : null;
  } catch {
    return null;
  }
}
export const momentTime = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
export function matchReferenceLabel(
  match: Pick<MatchSummary, "game_start_timestamp" | "champion" | "win">,
) {
  const date = new Date(match.game_start_timestamp).toLocaleString("es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Madrid",
  });
  return `${match.champion} · ${match.win ? "victoria" : "derrota"} · ${date}`;
}
const eventLabels: Record<string, string> = {
  BUILDING_KILL: "Estructura destruida",
  TURRET_PLATE_DESTROYED: "Placa destruida",
  WARD_PLACED: "Guardián colocado",
  WARD_KILL: "Guardián destruido",
  ITEM_PURCHASED: "Compra de objeto",
  ITEM_SOLD: "Venta de objeto",
  ITEM_UNDO: "Compra deshecha",
  LEVEL_UP: "Subida de nivel",
  SKILL_LEVEL_UP: "Mejora de habilidad",
  DRAGON: "Dragón",
  BARON_NASHOR: "Barón",
  RIFTHERALD: "Heraldo",
  HORDE: "Larvas",
  TOWER_BUILDING: "Torre destruida",
  INHIBITOR_BUILDING: "Inhibidor destruido",
};
export function gameEventLabel(event: TimelineEvent, match: MatchSummary) {
  if (event.type === "CHAMPION_KILL") {
    if (event.victim_participant_id === match.participant_id)
      return event.killer_champion
        ? `Tu muerte ante ${event.killer_champion}`
        : "Tu muerte";
    if (event.killer_participant_id === match.participant_id)
      return event.victim_champion
        ? `Tu baja de ${event.victim_champion}`
        : "Tu baja";
    return event.killer_champion && event.victim_champion
      ? `${event.killer_champion} elimina a ${event.victim_champion}`
      : "Baja de campeón";
  }
  const key = [event.monster_type, event.building_type, event.type].find(
    (value) => value && Object.hasOwn(eventLabels, value),
  );
  return key ? eventLabels[key] : "Evento de la partida";
}
export const unresolvedReference = (id: string): CoachReference => ({
  id,
  kind: "unavailable",
  label: "Referencia no disponible",
});

export type CoachTextPart = {
  text: string;
  referenceId?: string;
  sourceUrl?: string;
};
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// This is a compatibility layer for old transcripts, not a replacement for the coach's language instructions.
function readableLegacyText(text: string) {
  // Decode whitespace in text only; links and stored history retain their original contents.
  text = text.replace(/&(?:nbsp|#0*32|#0*160|#x0*20|#x0*a0);/gi, " ");
  const words: [RegExp, string][] = [
    [/\bget_coaching_context\b/g, "tu historial y tu plan"],
    [/\bcompare_recent_matches\b/g, "la comparación de tus últimas partidas"],
    [/\bget_match_evidence\b/g, "los momentos de la partida"],
    [/\bget_match\b/g, "el detalle de la partida"],
    [/\blist_matches\b/g, "tu historial de partidas"],
    [/\bpropose_goal\b/g, "la propuesta de entrenamiento"],
    [/\bsave_training_plan\b/g, "tu plan de entrenamiento"],
    [/\bupdate_coaching_workspace\b/g, "tu revisión guardada"],
    [/\bBOTTOM\b/g, "ADC"],
    [/\bUTILITY\b/g, "Support"],
    [/\bMIDDLE\b/g, "Mid"],
    [/\bJUNGLE\b/g, "Jungla"],
    [/\bpost-?14\b/gi, "después del minuto 14"],
    [/\bpost-?20\b/gi, "a partir del minuto 20"],
    [/\bbloque elegible\b/gi, "bloque de entrenamiento"],
    [/\bpartidas elegibles\b/gi, "partidas que cuentan para tu entrenamiento"],
    [
      /\b(?:el )?cumplimiento (?:sigue )?sin verificar\b/gi,
      "todavía falta confirmar si aplicaste el ejercicio",
    ],
    [
      /\b(?:el )?cumplimiento no verificado\b/gi,
      "todavía falta confirmar si aplicaste el ejercicio",
    ],
    [/\bproducción ofensiva alta\b/gi, "mucho daño a campeones"],
    [/\bn=(\d+)\b/g, "$1 partidas"],
  ];
  return words.reduce(
    (value, [pattern, replacement]) => value.replace(pattern, replacement),
    text,
  );
}

/** Internal references and the coaching source catalog create interactive links. */
export function coachTextParts(
  text: string,
  knownIds: string[] = [],
  streaming = false,
): CoachTextPart[] {
  // A streamed ID/link can arrive in several chunks. Withhold the unfinished token, never flash its hash.
  if (streaming)
    text = text.replace(
      /\[[^\]\n]*\]\([^\n)]*$|\[[^\]\n]*$|\b[A-Z][A-Z0-9]*_\d*(?::[A-Za-z0-9:_-]*)?$|soloq:\/\/reference\/[^\s]*$/g,
      "",
    );
  const ids = [...new Set(knownIds)]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  const raw = `\\b[A-Z][A-Z0-9]*_\\d+(?::(?:event|snapshot|sequence):[A-Za-z0-9_-]+)?\\b`;
  const known = ids.length
    ? `|(?<![\\w:-])(?:${ids.map(escaped).join("|")})(?![\\w:-])`
    : "";
  const pattern = new RegExp(
    `\\[[^\\]\\n]*\\]\\([^\\s)]*\\)|${raw}${known}|soloq:\\/\\/reference\\/[^\\s)]+`,
    "g",
  );
  const parts: CoachTextPart[] = [];
  let offset = 0;
  for (const match of text.matchAll(pattern)) {
    const token = match[0],
      start = match.index!;
    let before = text.slice(offset, start);
    let end = start + token.length;
    // Old responses often wrapped IDs in inline code. Do not expose formatting debris.
    if (before.endsWith("`") && text[end] === "`") {
      before = before.slice(0, -1);
      end++;
    }
    if (before) parts.push({ text: readableLegacyText(before) });
    const link = token.match(/^\[([^\]]*)\]\(([^)]*)\)$/);
    const id = link
      ? referenceId(link[2])
      : token.startsWith(prefix)
        ? referenceId(token)
        : token;
    const source = link && coachingSourceName(link[2]);
    if (id) parts.push({ text: "Referencia", referenceId: id });
    else if (source) parts.push({ text: source, sourceUrl: link![2] });
    else
      parts.push({
        text: readableLegacyText(link?.[1] || "Referencia no disponible"),
      });
    offset = end;
  }
  if (offset < text.length)
    parts.push({ text: readableLegacyText(text.slice(offset)) });
  return parts;
}
export function readableCoachText(
  text: string,
  references: ReferenceMap,
  knownIds: string[] = [],
) {
  return coachTextParts(text, knownIds)
    .map((part, i, parts) => {
      if (!part.referenceId) return part.text;
      const ref = references[part.referenceId];
      if (part.referenceId === unverifiedSourceId || ref?.kind === "unverified")
        return unverifiedLabel(parts[i - 1]?.text ?? "");
      return ref
        ? inlineEvidenceLabel(ref, parts[i - 1]?.text ?? "")
        : "Referencia no disponible";
    })
    .join("");
}

export function unverifiedLabel(before: string) {
  return /\ben (tu|su|mi)\s*$/i.test(before)
    ? "ejemplo sin verificar"
    : "[sin fuente]";
}

// Keep the verified caption available in the detail and accessible name.
export function inlineEvidenceLabel(ref: CoachReference, before: string) {
  const record = ref.kind === "source" ? ref.source.record : ref;
  if (!record || typeof record === "string" || record.kind !== "event")
    return ref.label;
  const event = record.event;
  const at = momentTime(event.timestamp_seconds);
  if (event.victim_champion && /(?:mató|eliminó|elimina) a\s*$/i.test(before))
    return event.victim_champion + " · " + at;
  return gameEventLabel(event, record.match) + " · " + at;
}
