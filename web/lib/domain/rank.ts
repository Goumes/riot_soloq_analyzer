import type { JsonRecord, MatchSummary } from "./types.ts";

export const RANK_SOURCE = "league-v4_current_observation";
export const RANK_QUEUES = {
  RANKED_SOLO_5x5: { label: "Solo/Dúo", matchQueue: 420 },
  RANKED_FLEX_SR: { label: "Flexible", matchQueue: 440 },
} as const;
export type RankQueue = keyof typeof RANK_QUEUES;
export type RankRange = "30d" | "90d" | "all";
export type RankFilters = {
  queue: RankQueue;
  range: RankRange;
  season: string;
};

const tiers = [
  ["IRON", "Hierro"],
  ["BRONZE", "Bronce"],
  ["SILVER", "Plata"],
  ["GOLD", "Oro"],
  ["PLATINUM", "Platino"],
  ["EMERALD", "Esmeralda"],
  ["DIAMOND", "Diamante"],
  ["MASTER", "Maestro"],
  ["GRANDMASTER", "Gran Maestro"],
  ["CHALLENGER", "Retador"],
] as const;
const divisions = ["IV", "III", "II", "I"] as const;
type Tier = (typeof tiers)[number][0];
type Division = (typeof divisions)[number];
const tiersWithDivisions = 7;
export const rankLadder = tiers.flatMap<{
  tier: Tier;
  division: Division | null;
  label: string;
}>(([tier, label], index) =>
  index < tiersWithDivisions
    ? divisions.map((division) => ({
        tier,
        division,
        label: `${label} ${division}`,
      }))
    : [{ tier, division: null, label }],
);

export interface RankEntry {
  queueType: RankQueue;
  tier: Tier;
  rank: Division | null;
  leaguePoints: number;
  wins: number | null;
  losses: number | null;
}
export interface RankSnapshot extends JsonRecord {
  observed_at: string;
  source: typeof RANK_SOURCE;
  entries: RankEntry[];
}
export type RankBreak =
  "gap" | "rank_missing" | "riot_reset" | "counters_changed";
export interface RankPoint {
  at: number;
  position: RankEntry | null;
  status: "ranked" | "unranked" | "unknown";
  level: number | null;
  season: string | null;
  breakBefore: RankBreak | null;
  source: "riot" | "backup";
  hasMixedSources?: true;
}

const day = 86_400_000;
export const RANK_GAP_DAYS = 14;
const datePattern =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const timestamp = (value: unknown) =>
  typeof value === "string" &&
  datePattern.test(value) &&
  Number.isFinite(Date.parse(value))
    ? Date.parse(value)
    : null;
const object = (value: unknown): JsonRecord | null =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonRecord)
    : null;
const count = (value: unknown) =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;
const knownQueue = (value: unknown): value is RankQueue =>
  typeof value === "string" && Object.hasOwn(RANK_QUEUES, value);
const isApex = (value: Tier) =>
  value === "MASTER" || value === "GRANDMASTER" || value === "CHALLENGER";

function rankEntry(row: JsonRecord): RankEntry | null {
  const tier = tiers.find(([value]) => value === row.tier)?.[0];
  const lp = count(row.leaguePoints);
  if (!knownQueue(row.queueType) || !tier || lp === null) return null;
  const rank = isApex(tier)
    ? null
    : (divisions.find((division) => division === row.rank) ?? null);
  if (!rank && !isApex(tier)) return null;
  return {
    queueType: row.queueType,
    tier,
    rank,
    leaguePoints: lp,
    wins: count(row.wins),
    losses: count(row.losses),
  };
}

/** A successful empty League-V4 response is an observed absence of rank. */
export function normalizeRankSnapshot(
  entries: unknown,
  observedAt: string,
): RankSnapshot | null {
  const at = timestamp(observedAt);
  if (at === null || !Array.isArray(entries)) return null;
  const supported = new Map<RankQueue, RankEntry>();
  for (const item of entries) {
    const row = object(item);
    if (!row || typeof row.queueType !== "string") return null;
    if (!knownQueue(row.queueType)) continue;
    const rank = rankEntry(row);
    if (!rank || supported.has(rank.queueType)) return null;
    supported.set(rank.queueType, rank);
  }
  return {
    observed_at: new Date(at).toISOString(),
    source: RANK_SOURCE,
    entries: [...supported.values()].sort((a, b) =>
      a.queueType.localeCompare(b.queueType),
    ),
  };
}

/** Old documents can have distinct records for the same instant and unknown extra fields. */
export function mergeRankHistory(
  current: JsonRecord[],
  incoming: JsonRecord[],
) {
  const unique = new Map(
    [...current, ...incoming].map((record) => [
      JSON.stringify(record, (_key, value) =>
        object(value)
          ? Object.fromEntries(
              Object.entries(value).sort(([a], [b]) => a.localeCompare(b)),
            )
          : value,
      ),
      record,
    ]),
  );
  return [...unique.values()].sort(
    (a, b) => (timestamp(a.observed_at) ?? 0) - (timestamp(b.observed_at) ?? 0),
  );
}

export function rankLevel(position: RankEntry) {
  return rankLadder.findIndex(
    ({ tier, division }) =>
      tier === position.tier && division === position.rank,
  );
}
export function rankLabel(position: RankEntry) {
  return rankLadder[rankLevel(position)]?.label ?? position.tier;
}

// Riot publishes server-local dates rather than UTC cuts for every shard.
// Leave both transition dates unclassified. The observations still appear in full history.
const seasons = [
  {
    id: "2026-1",
    label: "2026 · Temporada 1",
    start: Date.UTC(2026, 0, 8),
    reset: "all",
  },
  {
    id: "2026-2",
    label: "2026 · Temporada 2",
    start: Date.UTC(2026, 3, 29),
    reset: "apex",
  },
  {
    id: "2026-3",
    label: "2026 · Temporada 3",
    start: Date.UTC(2026, 6, 29),
    reset: null,
  },
] as const;
const apexResetShards = new Set(["na1", "euw1", "eun1", "br1", "la1", "tr1"]);
function rankSeason(at: number) {
  const season = seasons.find(
    (value, index) =>
      at >= value.start + day &&
      at < (seasons[index + 1]?.start ?? Date.UTC(2027, 0, 2)) - day,
  );
  return season?.id ?? null;
}

function discontinuity(
  previous: RankPoint,
  current: RankPoint,
  platform?: string,
): RankBreak | null {
  if (!previous.position || !current.position) return "rank_missing";
  if (
    seasons.some(
      ({ start, reset }) =>
        previous.at < start + day &&
        current.at >= start - day &&
        (reset === "all" ||
          (reset === "apex" &&
            apexResetShards.has(platform ?? "") &&
            isApex(previous.position!.tier))),
    )
  )
    return "riot_reset";
  if (current.at - previous.at > RANK_GAP_DAYS * day) return "gap";
  const reduced = (before: number | null, after: number | null) =>
    before !== null && after !== null && after < before;
  if (
    reduced(previous.position.wins, current.position.wins) ||
    reduced(previous.position.losses, current.position.losses)
  )
    return "counters_changed";
  return null;
}

function pointsForQueue(
  history: JsonRecord[],
  queue: RankQueue,
  platform?: string,
) {
  const points = new Map<number, RankPoint>();
  for (const record of history) {
    const at = timestamp(record.observed_at);
    if (at === null) continue;
    const source = record.source === RANK_SOURCE ? "riot" : "backup";
    const entries = Array.isArray(record.entries) ? record.entries : [record];
    const rows = entries
      .map(object)
      .filter((entry) => entry?.queueType === queue);
    if (!rows.length && !(source === "riot" && Array.isArray(record.entries)))
      continue;
    const position = rows.length === 1 ? rankEntry(rows[0]!) : null;
    const status = position ? "ranked" : rows.length ? "unknown" : "unranked";
    const existing = points.get(at);
    // A split backup may carry two queues in separate records with the same date.
    if (existing?.position && status === "unranked") continue;
    if (existing?.status === "unknown") {
      if (existing.source !== source && !existing.hasMixedSources)
        points.set(at, { ...existing, hasMixedSources: true });
      continue;
    }
    const conflicting =
      !!existing?.position &&
      status === "ranked" &&
      (existing.position.tier !== position?.tier ||
        existing.position.rank !== position?.rank ||
        existing.position.leaguePoints !== position?.leaguePoints);
    if (
      existing?.source === "riot" &&
      source === "backup" &&
      position &&
      existing.position &&
      !conflicting
    )
      continue;
    points.set(at, {
      at,
      source,
      ...(existing &&
        (conflicting || status === "unknown") &&
        existing.source !== source && { hasMixedSources: true }),
      status: conflicting ? "unknown" : status,
      position: conflicting ? null : position,
      level: position && !conflicting ? rankLevel(position) : null,
      season: rankSeason(at),
      breakBefore: null,
    });
  }
  return [...points.values()]
    .sort((a, b) => a.at - b.at)
    .map((point, index, ordered) => ({
      ...point,
      breakBefore: index
        ? discontinuity(ordered[index - 1], point, platform)
        : null,
    }));
}

export type RankChange =
  | { kind: "lp"; value: number }
  | { kind: "position"; direction: "up" | "down"; from: string; to: string }
  | { kind: "unavailable"; reason: "few" | RankBreak };
type RankedPoint = RankPoint & { level: number; position: RankEntry };

export function rankTrajectory(
  history: JsonRecord[],
  platform: string | undefined,
  filters: RankFilters,
  now = Date.now(),
) {
  const all = pointsForQueue(history, filters.queue, platform).filter(
    (point) => point.at <= now,
  );
  const start =
    filters.range === "all"
      ? -Infinity
      : now - (filters.range === "30d" ? 30 : 90) * day;
  const points = all
    .filter(
      (point) =>
        point.at >= start &&
        (filters.season === "all" || point.season === filters.season),
    )
    .map((point, index) =>
      index === 0 && point.breakBefore
        ? { ...point, breakBefore: null }
        : point,
    );
  const coverageBreaks = points.flatMap((point, index) =>
    point.breakBefore
      ? [
          {
            from: points[index - 1].at,
            through: point.at,
            reason: point.breakBefore,
          },
        ]
      : [],
  );
  const ranked = points.filter(
    (point): point is RankedPoint => !!point.position && point.level !== null,
  );
  const first = ranked[0] ?? null;
  const last = ranked.at(-1) ?? null;
  const peak = ranked.reduce<RankedPoint | null>(
    (best, point) =>
      !best ||
      point.level > best.level ||
      (point.level === best.level &&
        point.position.leaguePoints > best.position.leaguePoints)
        ? point
        : best,
    null,
  );
  const discontinuous =
    first &&
    last &&
    coverageBreaks.find(
      ({ through }) => through > first.at && through <= last.at,
    )?.reason;
  let change: RankChange = { kind: "unavailable", reason: "few" };
  if (last && last !== points.at(-1)) {
    change = { kind: "unavailable", reason: "rank_missing" };
  } else if (first && last && first !== last) {
    change = discontinuous
      ? { kind: "unavailable", reason: discontinuous }
      : first.level === last.level
        ? {
            kind: "lp",
            value: last.position.leaguePoints - first.position.leaguePoints,
          }
        : {
            kind: "position",
            direction: last.level > first.level ? "up" : "down",
            from: rankLabel(first.position),
            to: rankLabel(last.position),
          };
  }
  return {
    latest: all.at(-1) ?? null,
    first,
    last,
    peak,
    points,
    coverageBreaks,
    change,
    total: all.length,
    seasons: seasons
      .filter((season) => all.some((point) => point.season === season.id))
      .map(({ id, label }) => ({ id, label })),
  };
}

/** Evidence for an interval comes from known matches of that queue, with no LP assigned to a match. */
export function rankIntervalMatches<
  T extends Pick<
    MatchSummary,
    "match_id" | "game_start_timestamp" | "game_duration_seconds"
  > & { queue_id?: unknown; game_end_timestamp?: unknown },
>(matches: T[], queue: RankQueue, after: number, through: number) {
  const result = new Map<string, { match: T; ended: number }>();
  for (const match of matches) {
    if (match.queue_id !== RANK_QUEUES[queue].matchQueue) continue;
    const started = count(match.game_start_timestamp);
    if (
      !started ||
      !Number.isFinite(match.game_duration_seconds) ||
      match.game_duration_seconds <= 0
    )
      continue;
    const ended =
      count(match.game_end_timestamp) ??
      started + match.game_duration_seconds * 1000;
    if (ended > started && ended > after && ended <= through)
      result.set(match.match_id, { match, ended });
  }
  return [...result.values()]
    .sort((a, b) => b.ended - a.ended)
    .map(({ match }) => match);
}
