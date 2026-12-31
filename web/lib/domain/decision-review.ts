import { reviewEventEvidence } from "./event-evidence.ts";
import type { ReviewPoint } from "./chat.ts";
import type { MatchDetail, SampleState, TimelineEvent } from "./types.ts";

export const teaching = {
  explain: "Explica la señal con un ejemplo y cómo cambia la decisión.",
  question:
    "Antes de dar la solución, haz una sola pregunta sobre la señal que cambiaría la decisión. Si no la recuerda, razona por escenarios.",
  hint: "Da una pista concreta sobre qué observar y deja que el jugador elija.",
  direct:
    "Responde directamente, sin preguntas previas. Compara dos opciones, sus costes y cuándo elegir cada una.",
  practice:
    "Si ya comprende la señal, propone cómo ensayar la ejecución y comprobarla en una ocasión nueva.",
};

function numeric(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
function category(value: unknown) {
  return typeof value === "string" && /^[A-Z_]{1,50}$/.test(value)
    ? value
    : undefined;
}

// Imported events and samples are extensible. Never spread them into a blind turn.
function eventFacts(e: TimelineEvent) {
  return {
    timestamp_seconds: e.timestamp_seconds,
    type: category(e.type),
    killer_participant_id: numeric(e.killer_participant_id) ?? undefined,
    victim_participant_id: numeric(e.victim_participant_id) ?? undefined,
    assisting_participant_ids:
      Array.isArray(e.assisting_participant_ids) &&
      e.assisting_participant_ids.every(Number.isInteger)
        ? e.assisting_participant_ids
        : undefined,
    participant_id: numeric(e.participant_id) ?? undefined,
    killer_team_id: numeric(e.killer_team_id) ?? undefined,
    monster_type: category(e.monster_type),
    building_type: category(e.building_type),
    item_id: numeric(e.item_id) ?? undefined,
  };
}

function sampleFacts(s: SampleState | undefined, seconds: number) {
  if (!s) return null;
  function actor(p: SampleState["player"] | undefined) {
    if (!p) return null;
    const { x, y, cs, xp, total_gold, current_gold } = p;
    return {
      x: numeric(x),
      y: numeric(y),
      cs: numeric(cs),
      xp: numeric(xp),
      total_gold: numeric(total_gold),
      current_gold: numeric(current_gold),
    };
  }
  return {
    timestamp_seconds: s.timestamp_seconds,
    offset_seconds: s.timestamp_seconds - seconds,
    player: actor(s.player),
    lane_opponent: actor(s.lane_opponent),
    gold_diff: numeric(s.team_state?.gold_diff),
  };
}

export function decisionWindow(
  match: MatchDetail,
  point: Pick<ReviewPoint, "seconds" | "event_id">,
  reveal: boolean,
  page = 0,
) {
  const { timeline, reason } = reviewEventEvidence(match);
  const { seconds } = point;
  const samples = (timeline?.snapshots ?? []).toSorted(
    (a, b) => a.timestamp_seconds - b.timestamp_seconds,
  );
  const events = (timeline?.events ?? [])
    .filter(
      (e) =>
        Math.abs(e.timestamp_seconds - seconds) <= 90 &&
        (reveal || e.timestamp_seconds < seconds),
    )
    .sort((a, b) => a.timestamp_seconds - b.timestamp_seconds);
  const selected =
    reveal && point.event_id
      ? events.find(
          (e) =>
            e.event_id === point.event_id &&
            Math.floor(e.timestamp_seconds) === seconds,
        )
      : undefined;
  const size = 12;
  // Keep the anchor and evidence on both sides of the decision on page one.
  if (events.length > size) {
    const priority = (e: TimelineEvent) =>
      /^(CHAMPION_KILL|BUILDING_KILL|ELITE_MONSTER_KILL)$/.test(e.type)
        ? 2
        : category(e.type)?.startsWith("ITEM_")
          ? 0
          : 1;
    const ranked = events.toSorted(
      (a, b) =>
        priority(b) - priority(a) ||
        Math.abs(a.timestamp_seconds - seconds) -
          Math.abs(b.timestamp_seconds - seconds),
    );
    const retained = new Set<TimelineEvent>();
    if (selected) retained.add(selected);
    if (reveal) {
      const before = ranked.find((e) => e.timestamp_seconds < seconds);
      const after = ranked.find((e) => e.timestamp_seconds >= seconds + 1);
      if (before) retained.add(before);
      if (after) retained.add(after);
    }
    for (const event of ranked) {
      if (retained.size === size) break;
      retained.add(event);
    }
    events.sort((a, b) => Number(retained.has(b)) - Number(retained.has(a)));
  }
  const start = page * size;
  const visible = events.slice(start, start + size);
  return {
    source: "Match-V5",
    seconds,
    coverage: reason ?? ("verified" as const),
    champion: match.champion,
    role: match.role,
    patch: match.patch,
    participant_id: match.participant_id,
    team_id: match.team_id,
    before: sampleFacts(
      samples.findLast((s) => s.timestamp_seconds < seconds),
      seconds,
    ),
    ...(reveal
      ? {
          same_second: sampleFacts(
            samples.find((s) => Math.floor(s.timestamp_seconds) === seconds),
            seconds,
          ),
          after: sampleFacts(
            samples.find((s) => s.timestamp_seconds >= seconds + 1),
            seconds,
          ),
          selected_unavailable: Boolean(point.event_id && !selected),
        }
      : {}),
    events: visible.map((e) => ({
      ...eventFacts(e),
      phase:
        e.timestamp_seconds < seconds
          ? "before"
          : e.timestamp_seconds < seconds + 1
            ? "uncertain"
            : "after",
      selected: e === selected,
    })),
    omitted: timeline ? Math.max(0, events.length - size) : null,
    pages: timeline ? Math.ceil(events.length / size) : null,
  };
}

// A request to reveal the outcome applies to this message only.
export function reviewIntent(text: string) {
  const request = text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ")
    .replace(/^[¿¡]+|[?!.]+$/g, "")
    .trim();
  // Accept polite introductions and a follow-up about improving the same play.
  // Keep the entire request anchored so a negation or condition never opts in.
  const outcome = request
    .replace(/^(?:por favor,? )?(?:ahora,? )?/, "")
    .replace(/,? por favor$/, "")
    .replace(
      /,? y que (?:practicarias|(?:podria|deberia) haber hecho (?:mejor|diferente)|puedo mejorar)$/,
      "",
    );
  const reveal =
    /^(?:veamos que paso(?: despues)?|que (?:paso|ocurrio|sucedio) despues|(?:muestrame|dime|cuentame) (?:que paso despues|el desenlace|las consecuencias)|(?:contrasta|contrastemos) (?:el resultado|las consecuencias))$/.test(
      outcome,
    );
  return {
    phase: reveal ? "contrast" : "initial",
    method:
      /(?:no (?:me acuerdo|(?:lo |la )?recuerdo)|explicamelo tu|respuesta directa|directamente)/.test(
        request,
      )
        ? "direct"
        : /\bpista\b/.test(request)
          ? "hint"
          : /preguntame/.test(request)
            ? "question"
            : /practicar|entrenar/.test(request)
              ? "practice"
              : "explain",
  } as const;
}
