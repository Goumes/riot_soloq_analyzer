import type { MatchSummary, Player, RefreshAction } from "../domain/types.ts";
import type { TrainingRole } from "../domain/profiles.ts";
import type { Repository } from "./repository.ts";
import type { RiotGateway } from "./riot.ts";
import { HttpError } from "./http.ts";

export const historyLimit = 1000;
export interface HistoryState {
  version: 1;
  queue: 420;
  platform: string;
  puuid: string;
  // Each run is contiguous, newest first. Only the first has a known offset.
  runs: string[][];
  pending: string[];
  end?: "exhausted" | "limit";
  confirmed?: string;
  lastRepair?: string;
  offset: number;
}
export async function readHistory(
  repo: Repository,
  player: Player,
): Promise<HistoryState> {
  const saved = await repo.meta<HistoryState>("history_v1");
  if (
    saved?.version === 1 &&
    saved.queue === 420 &&
    saved.platform === player.platform &&
    (saved.puuid === player.puuid ||
      player.previous_puuids?.includes(saved.puuid))
  )
    return { ...saved, puuid: player.puuid };
  return {
    version: 1,
    queue: 420,
    platform: player.platform,
    puuid: player.puuid,
    runs: [],
    pending: [],
    offset: 0,
  };
}

export function repairable(match: MatchSummary, role: TrainingRole) {
  return (
    match.role === role &&
    match.data_quality.eligible_for_coaching &&
    !match.timeline_valid_for_events
  );
}

export async function planHistory(
  state: HistoryState,
  action: RefreshAction,
  known: Map<string, MatchSummary>,
  role: TrainingRole,
  player: Player,
  client: Pick<RiotGateway, "recent">,
) {
  state.pending = [...new Set(state.pending)].filter((id) => !known.has(id));
  if (action === "repair") {
    const eligible = [...known.values()]
      .filter((m) => repairable(m, role))
      .map((m) => m.match_id);
    const cursor = eligible.findIndex((id) => id === state.lastRepair) + 1;
    const ids = [...eligible.slice(cursor), ...eligible.slice(0, cursor)].slice(
      0,
      10,
    );
    state.lastRepair = ids.at(-1);
    return { ids, scanned: 0, boundary: false };
  }
  if (action === "continue" && state.pending.length)
    return { ids: state.pending.slice(0, 50), scanned: 0, boundary: false };
  const back = action === "older" || action === "continue";
  if (back && state.end)
    throw new HttpError(
      409,
      "Se alcanzó el final disponible. Actualiza las novedades.",
    );
  const first = state.runs[0] ?? [];
  const anchor = back ? first.at(-1) : undefined;
  const start = anchor ? state.offset : 0;
  const count = Math.min(action === "signal" ? 10 : 50, historyLimit - start);
  const page = await client.recent(player, count, start);
  const overlap = anchor ? page.indexOf(anchor) : -1;
  if (anchor && overlap < 0) {
    // Rebuild continuity from the head on the next explicit action.
    state.offset = 0;
    state.runs.unshift([]);
    return {
      ids: [],
      scanned: page.length,
      boundary: false,
      message:
        "El historial se desplazó. Pulsa Continuar para volver a enlazarlo.",
    };
  }
  const seen = new Set(state.runs.flat());
  const pending = new Set(state.pending);
  const boundary = page.findIndex(
    (id) => seen.has(id) || known.has(id) || pending.has(id),
  );
  const candidates = anchor ? page.slice(overlap + 1) : page;
  const fresh = [...new Set(candidates)].filter(
    (id) => !pending.has(id) && !known.has(id) && !seen.has(id),
  );
  const prefix = anchor ? first : [];
  const runs = state.runs.slice(anchor || !first.length ? 1 : 0);
  const joined = [...prefix, ...candidates];
  // Join only on a real ID, never on a sparse local backup or on an offset.
  while (runs.length) {
    const next = runs[0];
    const index = joined.findLastIndex((id) => next.includes(id));
    if (index < 0) break;
    joined.push(...next.slice(next.indexOf(joined[index]) + 1));
    runs.shift();
  }
  if (joined.length) {
    const run = [...new Set(joined)];
    state.runs = [run, ...runs];
    state.offset =
      start +
      page.length -
      1 +
      Math.max(0, joined.length - prefix.length - candidates.length);
    if (state.offset >= historyLimit - 1) state.end = "limit";
    else if (page.length < count && !runs.length && run.at(-1) === page.at(-1))
      state.end = "exhausted";
    else if (runs.length || run.at(-1) === page.at(-1) || state.end === "limit")
      state.end = undefined;
  } else if (!seen.size) state.end = "exhausted";
  state.pending.push(...fresh);
  const budget = action === "open" || action === "signal" ? 10 : 50;
  // With only an imported reference, older holes require an explicit action.
  const allowed = !back && boundary >= 0 ? page.slice(0, boundary) : candidates;
  return {
    ids: fresh.filter((id) => allowed.includes(id)).slice(0, budget),
    scanned: page.length,
    boundary: boundary >= 0,
  };
}
