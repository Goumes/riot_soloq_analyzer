/**
 * Runtime boundary for Riot Match-V5 responses. Mirrors the Python schema v3
 * extractor; descriptive event evidence never becomes a causal diagnosis.
 */
import type { Player } from "./types.ts";
import { MATCH_CHECKPOINT_MINUTES } from "./training-metrics.ts";
import { COACHING_QUEUE_ID } from "./analytics.ts";
import { trainingRoleSchema, type TrainingRole } from "./profiles.ts";

type Row = Record<string, unknown>;
type Numeric = number | null;
interface Sample extends Row {
  snapshot_id: string;
  timestamp_seconds: number;
  player: Row | null;
  lane_opponent: Row | null;
  team_state: Row;
  deltas_vs_lane_opponent: Row | null;
}
interface Event extends Row {
  event_id: string;
  type: string;
  timestamp_seconds: number;
}
interface Participant extends Row {
  participant_id: number;
  team_id: number;
  champion: unknown;
  role: unknown;
}
interface SampleRef {
  snapshot_id: string;
  offset_seconds: number;
  sample_quality: string;
}

const row = (value: unknown): Row =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Row)
    : {};
const rows = (value: unknown): Row[] =>
  Array.isArray(value)
    ? (value.filter(
        (v) => v !== null && typeof v === "object" && !Array.isArray(v),
      ) as Row[])
    : [];
const numbers = (value: unknown): number[] =>
  Array.isArray(value)
    ? value.filter(
        (v): v is number => typeof v === "number" && Number.isFinite(v),
      )
    : [];
const number = (value: unknown): Numeric =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
const valueOrNull = (value: unknown): unknown =>
  value === undefined ? null : value;
const rankPositions = new Set<unknown>(trainingRoleSchema.options);
export function riotMatchRole(participant: Row): TrainingRole | null {
  return (
    [participant.teamPosition, participant.individualPosition].find(
      (role): role is TrainingRole => rankPositions.has(role),
    ) ?? null
  );
}
const sum = (values: unknown[]): Numeric =>
  values.length && values.every((v) => number(v) !== null)
    ? (values as number[]).reduce((a, b) => a + b, 0)
    : null;
const difference = (a: unknown, b: unknown): Numeric =>
  number(a) !== null && number(b) !== null
    ? (a as number) - (b as number)
    : null;
// Python uses nearest-even for exact decimal ties; JavaScript toFixed rounds
// ties away from zero. Round the actual IEEE-754 rational, not a multiplied
// approximation (2.675 * 100 itself rounds to 267.5).
function round(value: number, digits = 3): number {
  if (!Number.isFinite(value) || value === 0) return value;
  const bits = new DataView(new ArrayBuffer(8));
  bits.setFloat64(0, Math.abs(value));
  const raw = bits.getBigUint64(0),
    exponentBits = Number((raw >> 52n) & 0x7ffn);
  const mantissa = (raw & ((1n << 52n) - 1n)) | (exponentBits ? 1n << 52n : 0n);
  const exponent = (exponentBits ? exponentBits - 1023 - 52 : -1074) + digits;
  const numerator = mantissa * 5n ** BigInt(digits);
  let rounded: bigint;
  if (exponent >= 0) rounded = numerator << BigInt(exponent);
  else {
    const divisor = 1n << BigInt(-exponent),
      quotient = numerator / divisor,
      remainder = numerator % divisor;
    rounded =
      quotient +
      (remainder * 2n > divisor ||
      (remainder * 2n === divisor && quotient % 2n !== 0n)
        ? 1n
        : 0n);
  }
  return (Math.sign(value) * Number(rounded)) / 10 ** digits;
}
const cs = (p: Row): Numeric =>
  sum([p.totalMinionsKilled, p.neutralMinionsKilled]);
const relation = (team: unknown, playerTeam: number): string =>
  team !== 100 && team !== 200
    ? "UNKNOWN"
    : team === playerTeam
      ? "ALLY"
      : "ENEMY";
const quality = (offset: Numeric): string =>
  offset === null
    ? "UNAVAILABLE"
    : Math.abs(offset) <= 5
      ? "HIGH"
      : Math.abs(offset) <= 15
        ? "MEDIUM"
        : "LOW";
const get = (p: Row, key: string): unknown => valueOrNull(p[key]);
const rate = (value: unknown, minutes: number): Numeric =>
  number(value) !== null && minutes > 0
    ? round((value as number) / minutes)
    : null;
const count = <T>(values: T[], predicate: (v: T) => boolean): number =>
  values.filter(predicate).length;

/** Python json.dumps(sort_keys=True, ensure_ascii=True, separators=(',', ':')). */
export function canonicalRiotJson(value: unknown): string {
  if (value === null) return "null";
  if (typeof value === "string")
    return JSON.stringify(value).replace(
      /[\u007f-\uffff]/g,
      (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`,
    );
  if (typeof value === "number") {
    if (!Number.isFinite(value))
      throw new Error("Riot devolvió un número no finito.");
    return JSON.stringify(value);
  }
  if (typeof value === "boolean") return String(value);
  if (Array.isArray(value))
    return `[${value.map(canonicalRiotJson).join(",")}]`;
  if (typeof value === "object") {
    const obj = row(value);
    // Unicode code point ordering matches Python rather than UTF-16 ordering.
    const keys = Object.keys(obj).sort((a, b) => {
      const left = Array.from(a, (c) => c.codePointAt(0)!);
      const right = Array.from(b, (c) => c.codePointAt(0)!);
      for (let i = 0; i < Math.min(left.length, right.length); i++)
        if (left[i] !== right[i]) return left[i] - right[i];
      return left.length - right.length;
    });
    return `{${keys.map((key) => `${canonicalRiotJson(key)}:${canonicalRiotJson(obj[key])}`).join(",")}}`;
  }
  throw new Error("Riot devolvió un valor JSON no válido.");
}

async function eventId(matchId: string, event: Row): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(canonicalRiotJson(event)),
  );
  const hex = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return `${matchId}:event:${hex.slice(0, 16)}`;
}

function compactParticipant(p: Row, minutes: number): Row {
  return {
    participant_id: get(p, "participantId"),
    champion: get(p, "championName"),
    team_id: get(p, "teamId"),
    role: riotMatchRole(p),
    win: get(p, "win"),
    kills: get(p, "kills"),
    deaths: get(p, "deaths"),
    assists: get(p, "assists"),
    level: get(p, "champLevel"),
    cs: cs(p),
    cs_per_min: rate(cs(p), minutes),
    gold: get(p, "goldEarned"),
    damage_to_champions: get(p, "totalDamageDealtToChampions"),
    damage_taken: get(p, "totalDamageTaken"),
    turret_damage: get(p, "damageDealtToTurrets"),
    vision_score: get(p, "visionScore"),
    items: Array.from({ length: 7 }, (_, i) => get(p, `item${i}`)),
    summoner_spells: [get(p, "summoner1Id"), get(p, "summoner2Id")],
  };
}

function teamSummary(participants: Row[], teamId: number): Row {
  const team = participants.filter((p) => p.teamId === teamId);
  const result: Row = {
    team_id: teamId,
    participants: team.length,
    cs: sum(team.map(cs)),
  };
  for (const [key, raw] of Object.entries({
    kills: "kills",
    deaths: "deaths",
    assists: "assists",
    gold: "goldEarned",
    damage_to_champions: "totalDamageDealtToChampions",
    turret_damage: "damageDealtToTurrets",
  }))
    result[key] = sum(team.map((p) => p[raw]));
  return result;
}

function compactFrame(frame: Row | undefined): Row | null {
  if (!frame || !Object.keys(frame).length) return null;
  const position = row(frame.position),
    damage = row(frame.damageStats),
    stats = row(frame.championStats);
  return {
    level: get(frame, "level"),
    current_gold: get(frame, "currentGold"),
    total_gold: get(frame, "totalGold"),
    xp: get(frame, "xp"),
    cs: sum([frame.minionsKilled, frame.jungleMinionsKilled]),
    minions_killed: get(frame, "minionsKilled"),
    jungle_minions_killed: get(frame, "jungleMinionsKilled"),
    damage_to_champions: get(damage, "totalDamageDoneToChampions"),
    health: get(stats, "health"),
    health_max: get(stats, "healthMax"),
    x: get(position, "x"),
    y: get(position, "y"),
  };
}

function makeSnapshot(
  frame: Row,
  teams: { label: "ally" | "enemy"; team: number; participantKeys: string[] }[],
  playerId: number,
  opponentId: Numeric,
  matchId: string,
  kills: Event[],
): Sample {
  const pframes = row(frame.participantFrames);
  const player = compactFrame(row(pframes[String(playerId)]));
  const opponent =
    opponentId === null ? null : compactFrame(row(pframes[String(opponentId)]));
  const timestamp = number(frame.timestamp)! / 1000;
  const totals: Row = {};
  for (const { label, team, participantKeys } of teams) {
    let sampled = 0;
    let gold: Numeric = participantKeys.length === 5 ? 0 : null;
    let xp: Numeric = gold;
    for (const key of participantKeys) {
      const raw = pframes[key];
      if (raw !== undefined) sampled++;
      const state = row(raw);
      const frameGold = number(state.totalGold);
      const frameXp = number(state.xp);
      gold = gold === null || frameGold === null ? null : gold + frameGold;
      xp = xp === null || frameXp === null ? null : xp + frameXp;
    }
    totals[`${label}_participants_sampled`] = sampled;
    totals[`${label}_gold`] = gold;
    totals[`${label}_xp`] = xp;
    totals[`${label}_kills`] = count(
      kills,
      (e) => e.killer_team_id === team && e.timestamp_seconds <= timestamp,
    );
  }
  for (const key of ["gold", "xp", "kills"])
    totals[`${key}_diff`] = difference(
      totals[`ally_${key}`],
      totals[`enemy_${key}`],
    );
  const deltas: Row = {};
  for (const [key, raw] of [
    ["gold", "total_gold"],
    ["cs", "cs"],
    ["xp", "xp"],
    ["level", "level"],
  ])
    deltas[key] = difference(player?.[raw], opponent?.[raw]);
  return {
    snapshot_id: `${matchId}:snapshot:${frame.timestamp}`,
    timestamp_seconds: timestamp,
    player,
    lane_opponent: opponent,
    deltas_vs_lane_opponent: player && opponent ? deltas : null,
    team_state: totals,
  };
}

class Samples {
  readonly required = new Set<string>();
  readonly snapshots: Sample[];
  constructor(snapshots: Sample[]) {
    this.snapshots = snapshots;
  }
  get times(): number[] {
    return this.snapshots.map((s) => s.timestamp_seconds);
  }
  before(seconds: number): Sample | null {
    return (
      this.snapshots.findLast((s) => s.timestamp_seconds < seconds) ?? null
    );
  }
  after(seconds: number): Sample | null {
    return this.snapshots.find((s) => s.timestamp_seconds > seconds) ?? null;
  }
  atOrBefore(seconds: number): Sample | null {
    return (
      this.snapshots.findLast((s) => s.timestamp_seconds <= seconds) ?? null
    );
  }
  atOrAfter(seconds: number): Sample | null {
    return this.snapshots.find((s) => s.timestamp_seconds >= seconds) ?? null;
  }
  nearest(seconds: number): Sample | null {
    let nearest: Sample | null = null;
    for (const sample of this.snapshots)
      if (
        nearest === null ||
        Math.abs(sample.timestamp_seconds - seconds) <
          Math.abs(nearest.timestamp_seconds - seconds)
      )
        nearest = sample;
    return nearest;
  }
  ref(sample: Sample | null, seconds: number): SampleRef | null {
    if (!sample) return null;
    this.required.add(sample.snapshot_id);
    const offset = round(sample.timestamp_seconds - seconds);
    return {
      snapshot_id: sample.snapshot_id,
      offset_seconds: offset,
      sample_quality: quality(offset),
    };
  }
}

async function extractEvents(
  frames: Row[],
  matchId: string,
  participants: Map<number, Participant>,
  playerId: number,
  playerTeam: number,
): Promise<{ events: Event[]; duplicates: number }> {
  const allowed = new Set([
    "CHAMPION_KILL",
    "ELITE_MONSTER_KILL",
    "BUILDING_KILL",
    "TURRET_PLATE_DESTROYED",
    "ITEM_PURCHASED",
    "ITEM_SOLD",
    "ITEM_DESTROYED",
    "ITEM_UNDO",
    "WARD_PLACED",
    "WARD_KILL",
  ]);
  const seen = new Set<string>(),
    events: Event[] = [];
  let duplicates = 0;
  const rawEvents = frames
    .flatMap((frame) => rows(frame.events))
    .filter(
      (raw) =>
        typeof raw.type === "string" &&
        allowed.has(raw.type) &&
        number(raw.timestamp) !== null,
    );
  // Hash in bounded groups to avoid one awaited crypto call per event on Workers.
  for (let index = 0; index < rawEvents.length; index += 64) {
    const batch = rawEvents.slice(index, index + 64);
    const ids = await Promise.all(batch.map((raw) => eventId(matchId, raw)));
    for (let i = 0; i < batch.length; i++) {
      const raw = batch[i],
        id = ids[i];
      if (seen.has(id)) {
        duplicates++;
        continue;
      }
      seen.add(id);
      const type = raw.type as string,
        killerId = number(raw.killerId);
      let killerTeam: unknown =
        killerId === null
          ? null
          : (participants.get(killerId)?.team_id ?? null);
      if (type === "ELITE_MONSTER_KILL")
        killerTeam = raw.killerTeamId || killerTeam;
      else if (type === "BUILDING_KILL" || type === "TURRET_PLATE_DESTROYED")
        killerTeam =
          raw.teamId === 100 || raw.teamId === 200
            ? 300 - raw.teamId
            : killerTeam;
      const event: Event = {
        event_id: id,
        type,
        timestamp_seconds: number(raw.timestamp)! / 1000,
      };
      if (type === "CHAMPION_KILL") {
        const victimId = number(raw.victimId);
        Object.assign(event, {
          killer_participant_id: killerId,
          killer_champion:
            killerId === null
              ? null
              : (participants.get(killerId)?.champion ?? null),
          killer_team_id: killerTeam,
          victim_participant_id: victimId,
          victim_champion:
            victimId === null
              ? null
              : (participants.get(victimId)?.champion ?? null),
          victim_team_id:
            victimId === null
              ? null
              : (participants.get(victimId)?.team_id ?? null),
          assisting_participant_ids: numbers(raw.assistingParticipantIds),
          position: get(raw, "position"),
          bounty: get(raw, "bounty"),
          shutdown_bounty: get(raw, "shutdownBounty"),
        });
        if (victimId === playerId)
          event.damage_details = {
            received: get(raw, "victimDamageReceived"),
            dealt: get(raw, "victimDamageDealt"),
            source: "riot_timeline_victim_damage_records",
          };
      } else if (
        [
          "ELITE_MONSTER_KILL",
          "BUILDING_KILL",
          "TURRET_PLATE_DESTROYED",
        ].includes(type)
      ) {
        Object.assign(event, {
          killer_participant_id: killerId,
          killer_team_id: killerTeam,
          relation: relation(killerTeam, playerTeam),
          monster_type: get(raw, "monsterType"),
          monster_sub_type: get(raw, "monsterSubType"),
          building_type: get(raw, "buildingType"),
          tower_type: get(raw, "towerType"),
          lane_type: get(raw, "laneType"),
          position: get(raw, "position"),
        });
      } else if (type.startsWith("ITEM_"))
        Object.assign(event, {
          participant_id: get(raw, "participantId"),
          item_id: get(raw, "itemId"),
          before_id: get(raw, "beforeId"),
          after_id: get(raw, "afterId"),
        });
      else
        Object.assign(event, {
          participant_id:
            type === "WARD_PLACED" ? get(raw, "creatorId") : killerId,
          ward_type: get(raw, "wardType"),
        });
      events.push(event);
    }
  }
  return {
    events: events.sort(
      (a, b) =>
        a.timestamp_seconds - b.timestamp_seconds ||
        a.event_id.localeCompare(b.event_id, "en"),
    ),
    duplicates,
  };
}

function proximity(
  death: Event,
  frames: Row[],
  participants: Map<number, Participant>,
  playerId: number,
  playerTeam: number,
): Row {
  const t = death.timestamp_seconds,
    frame = frames.findLast((f) => number(f.timestamp)! / 1000 < t);
  const position = row(death.position),
    timestamp = frame ? number(frame.timestamp)! / 1000 : null;
  const offset = timestamp === null ? null : round(timestamp - t);
  const allies: Row[] = [],
    enemies: Row[] = [],
    allAllies: Row[] = [];
  const result: Row = {
    method: "last_prior_positions_relative_to_death_location",
    radius_units: 2500,
    sample_timestamp_seconds: timestamp,
    offset_seconds: offset,
    sample_quality: quality(offset),
    allies_near_death_location: allies,
    enemies_near_death_location: enemies,
    nearest_ally: null,
    support: null,
    limitation:
      "Positions are sampled before death; proximity does not establish fight participation, vision or numerical advantage.",
  };
  if (!frame || number(position.x) === null || number(position.y) === null)
    return { ...result, sample_quality: "UNAVAILABLE" };
  const pframes = row(frame.participantFrames);
  for (const [pid, participant] of participants) {
    if (pid === playerId) continue;
    const pos = row(row(pframes[String(pid)]).position);
    if (number(pos.x) === null || number(pos.y) === null) continue;
    const distance = Math.round(
      Math.hypot(
        (pos.x as number) - (position.x as number),
        (pos.y as number) - (position.y as number),
      ),
    );
    const p = { ...participant, distance_units: distance };
    if (participant.team_id === playerTeam) allAllies.push(p);
    if (distance <= 2500)
      (participant.team_id === playerTeam ? allies : enemies).push(p);
  }
  allAllies.sort(
    (a, b) => (a.distance_units as number) - (b.distance_units as number),
  );
  result.nearest_ally = allAllies[0] ?? null;
  result.support = allAllies.find((p) => p.role === "UTILITY") ?? null;
  return result;
}

function phaseMetrics(samples: Samples, duration: number): Row[] {
  const result: Row[] = [];
  for (const [start, stop] of [
    [0, 600],
    [600, 840],
    [840, 1200],
    [1200, duration],
  ]) {
    const end = Math.min(stop, duration);
    if (end <= start) continue;
    const a = samples.nearest(start),
      b = samples.nearest(end);
    const valid =
      a !== null &&
      b !== null &&
      b.timestamp_seconds > a.timestamp_seconds &&
      Math.abs(a.timestamp_seconds - start) <= 60 &&
      Math.abs(b.timestamp_seconds - end) <= 60;
    const seconds = valid ? b!.timestamp_seconds - a!.timestamp_seconds : null;
    const values: Row = {};
    for (const key of ["cs", "total_gold", "damage_to_champions"]) {
      const delta = valid
        ? difference(b!.player?.[key], a!.player?.[key])
        : null;
      values[key] = {
        delta: delta !== null && delta >= 0 ? delta : null,
        per_minute:
          delta !== null && delta >= 0 && seconds
            ? round((delta * 60) / seconds)
            : null,
      };
    }
    result.push({
      requested_start_seconds: start,
      requested_end_seconds: end,
      sample_start: valid ? samples.ref(a, start) : null,
      sample_end: valid ? samples.ref(b, end) : null,
      sample_elapsed_seconds: seconds ? round(seconds) : null,
      status: valid ? "available" : "insufficient_samples",
      metrics: values,
    });
  }
  return result;
}

function purchaseSessions(items: Event[], matchId: string): Row[] {
  const groups: Event[][] = [];
  for (const event of items) {
    if (
      !groups.length ||
      event.timestamp_seconds - groups.at(-1)!.at(-1)!.timestamp_seconds > 10
    )
      groups.push([]);
    groups.at(-1)!.push(event);
  }
  return groups.map((group, i) => ({
    session_id: `${matchId}:shop:${i}`,
    start_seconds: group[0].timestamp_seconds,
    end_seconds: group.at(-1)!.timestamp_seconds,
    event_ids: group.map((e) => e.event_id),
    contains_undo: group.some((e) => e.type === "ITEM_UNDO"),
    method: "item_events_separated_by_at_most_10s_not_a_recall_detector",
  }));
}

function reviewSequences(
  events: Event[],
  samples: Samples,
  duration: number,
  playerId: number,
  playerTeam: number,
  matchId: string,
): Row[] {
  const anchors = events.filter(
    (e) =>
      ["BUILDING_KILL", "ELITE_MONSTER_KILL"].includes(e.type) &&
      e.relation === "ALLY",
  );
  const clusters: Event[][] = [];
  for (const event of events.filter((e) => e.type === "CHAMPION_KILL")) {
    const last = clusters.at(-1);
    if (
      !last ||
      event.timestamp_seconds - last.at(-1)!.timestamp_seconds > 15 ||
      event.timestamp_seconds - last[0].timestamp_seconds > 45
    )
      clusters.push([]);
    clusters.at(-1)!.push(event);
  }
  for (const cluster of clusters) {
    const won = count(cluster, (e) => e.killer_team_id === playerTeam),
      lost = count(cluster, (e) => e.victim_team_id === playerTeam);
    const involved = cluster.some(
      (e) =>
        e.killer_participant_id === playerId ||
        numbers(e.assisting_participant_ids).includes(playerId),
    );
    if (won - lost >= 2 && involved)
      anchors.push({
        ...cluster.at(-1)!,
        type: "FAVORABLE_KILL_SEQUENCE",
        cluster_event_ids: cluster.map((e) => e.event_id),
      });
  }
  const result: Row[] = [];
  for (const anchor of anchors.sort(
    (a, b) =>
      a.timestamp_seconds - b.timestamp_seconds ||
      a.event_id.localeCompare(b.event_id, "en"),
  )) {
    const start = anchor.timestamp_seconds;
    if (start > duration) continue;
    const end = Math.min(start + 120, duration),
      window = events.filter(
        (e) => start < e.timestamp_seconds && e.timestamp_seconds <= end,
      );
    const deaths = window.filter((e) => e.victim_participant_id === playerId),
      takedowns = window.filter(
        (e) =>
          e.type === "CHAMPION_KILL" &&
          (e.killer_participant_id === playerId ||
            numbers(e.assisting_participant_ids).includes(playerId)),
      );
    const before = samples.before(start),
      after = samples.atOrBefore(end),
      resourceStart = samples.atOrAfter(start),
      resourceEnd = samples.atOrBefore(end);
    const resourceValid =
      resourceStart !== null &&
      resourceEnd !== null &&
      start <= resourceStart.timestamp_seconds &&
      resourceStart.timestamp_seconds < resourceEnd.timestamp_seconds &&
      resourceEnd.timestamp_seconds <= end;
    const deltas: Row = {};
    for (const key of ["cs", "total_gold", "damage_to_champions"])
      deltas[key] = resourceValid
        ? difference(resourceEnd!.player?.[key], resourceStart!.player?.[key])
        : null;
    const complete =
      end - start >= 120 &&
      samples.snapshots.length > 0 &&
      samples.times.at(-1)! >= end - 5;
    const activity =
      takedowns.length > 0 ||
      (number(deltas.cs) !== null && (deltas.cs as number) > 0);
    result.push({
      sequence_id: `${matchId}:sequence:${anchor.event_id.split(":").at(-1)}`,
      anchor_type: anchor.type,
      anchor_event_ids: anchor.cluster_event_ids ?? [anchor.event_id],
      start_seconds: start,
      end_seconds: end,
      requested_window_seconds: 120,
      observed_window_seconds: round(end - start),
      window_complete: complete,
      category: deaths.length
        ? "death_after_advantage_event"
        : complete && activity
          ? "no_recorded_death_with_activity"
          : "context_only",
      player_death_event_ids: deaths.map((e) => e.event_id),
      player_takedown_event_ids: takedowns.map((e) => e.event_id),
      followup_event_ids: window
        .filter(
          (e) =>
            ["CHAMPION_KILL", "ELITE_MONSTER_KILL", "BUILDING_KILL"].includes(
              e.type,
            ) || e.participant_id === playerId,
        )
        .map((e) => e.event_id),
      state_before: samples.ref(before, start),
      state_at_window_end: samples.ref(after, end),
      sampled_resource_changes: deltas,
      resource_change_interval_seconds: resourceValid
        ? [resourceStart!.timestamp_seconds, resourceEnd!.timestamp_seconds]
        : null,
      resource_change_start: resourceValid
        ? samples.ref(resourceStart, start)
        : null,
      resource_change_end: resourceValid ? samples.ref(resourceEnd, end) : null,
      review_window_seconds: [
        Math.max(0, start - 30),
        Math.min(duration, end + 15),
      ],
      requires_replay_review: true,
      causality_established: false,
    });
  }
  return result;
}

async function extractTimeline(
  rawMatch: Row,
  rawTimeline: Row,
  participants: Row[],
  selected: Row,
  opponent: Row | null,
): Promise<Row> {
  const matchId = String(row(rawMatch.metadata).matchId);
  if (row(rawTimeline.metadata).matchId !== matchId)
    throw new Error("El timeline no corresponde al match_id solicitado.");
  const playerId = number(selected.participantId)!,
    playerTeam = number(selected.teamId)!,
    duration = number(row(rawMatch.info).gameDuration) ?? 0;
  const participantMap = new Map<number, Participant>(
    participants.map((p) => [
      number(p.participantId)!,
      {
        participant_id: number(p.participantId)!,
        champion: get(p, "championName"),
        team_id: number(p.teamId)!,
        role: riotMatchRole(p),
      },
    ]),
  );
  const rawFrames = rows(row(rawTimeline.info).frames),
    frames = rawFrames
      .filter((f) => number(f.timestamp) !== null)
      .sort((a, b) => (a.timestamp as number) - (b.timestamp as number));
  const { events, duplicates } = await extractEvents(
    frames,
    matchId,
    participantMap,
    playerId,
    playerTeam,
  );
  const kills = events.filter((e) => e.type === "CHAMPION_KILL");
  const teams = ([
    ["ally", playerTeam],
    ["enemy", 300 - playerTeam],
  ] as const).map(([label, team]) => ({
    label,
    team,
    participantKeys: Array.from(participantMap)
      .filter(([, participant]) => participant.team_id === team)
      .map(([id]) => String(id)),
  }));
  const snapshots = frames.map((frame) =>
    makeSnapshot(
      frame,
      teams,
      playerId,
      number(opponent?.participantId),
      matchId,
      kills,
    ),
  );
  const byTime = new Map<number, Sample>();
  for (const snapshot of snapshots) {
    const previous = byTime.get(snapshot.timestamp_seconds);
    if (!previous || (snapshot.player && !previous.player))
      byTime.set(snapshot.timestamp_seconds, snapshot);
  }
  const samples = new Samples(Array.from(byTime.values()));
  const playerKills = kills.filter((e) => e.killer_participant_id === playerId),
    playerAssists = kills.filter((e) =>
      numbers(e.assisting_participant_ids).includes(playerId),
    ),
    deaths = kills
      .filter((e) => e.victim_participant_id === playerId)
      .map((e) => ({ ...e }));
  const objectives = events.filter((e) => e.type === "ELITE_MONSTER_KILL"),
    structures = events.filter((e) => e.type === "BUILDING_KILL");
  const items = events.filter(
      (e) => e.type.startsWith("ITEM_") && e.participant_id === playerId,
    ),
    wards = events.filter(
      (e) =>
        ["WARD_PLACED", "WARD_KILL"].includes(e.type) &&
        e.participant_id === playerId,
    );
  const checkpoints: Row = {};
  for (const minute of MATCH_CHECKPOINT_MINUTES) {
    const target = minute * 60,
      sample = samples.nearest(target);
    const reason =
      duration < target
        ? "match_ended_before_checkpoint"
        : !sample ||
            Math.abs(sample.timestamp_seconds - target) > 60 ||
            !sample.player ||
            !sample.lane_opponent
          ? "insufficient_samples"
          : null;
    checkpoints[String(minute)] = {
      target_seconds: target,
      status: reason ?? "available",
      sample: reason === null ? samples.ref(sample, target) : null,
    };
  }
  for (let i = 0; i < deaths.length; i++) {
    const death = deaths[i],
      t = death.timestamp_seconds;
    const contributors = Array.from(
      new Set([
        number(death.killer_participant_id),
        ...numbers(death.assisting_participant_ids),
      ]),
    )
      .filter(
        (pid): pid is number =>
          pid !== null &&
          participantMap.has(pid) &&
          participantMap.get(pid)!.team_id !== playerTeam,
      )
      .sort((a, b) => a - b);
    const previous = deaths[i - 1],
      following = deaths[i + 1],
      gap = previous ? round(t - previous.timestamp_seconds) : null;
    Object.assign(death, {
      enemy_kill_contributor_ids: contributors,
      enemy_kill_contributor_count: contributors.length,
      state_before: samples.ref(samples.before(t), t),
      state_after: samples.ref(samples.after(t), t),
      position_context: proximity(
        death,
        frames,
        participantMap,
        playerId,
        playerTeam,
      ),
      seconds_since_previous_death: gap,
      short_death_interval_under_120s: gap !== null && gap < 120,
      next_death_event_id: following?.event_id ?? null,
      seconds_until_next_death_or_end: round(
        (following?.timestamp_seconds ?? duration) - t,
      ),
      next_death_observation_censored_by_game_end: !following,
      objective_context: {
        enemy_objective_event_ids_within_90s_after: objectives
          .filter(
            (e) =>
              e.relation === "ENEMY" &&
              0 < e.timestamp_seconds - t &&
              e.timestamp_seconds - t <= 90,
          )
          .map((e) => e.event_id),
        enemy_structure_event_ids_within_90s_after: structures
          .filter(
            (e) =>
              e.relation === "ENEMY" &&
              0 < e.timestamp_seconds - t &&
              e.timestamp_seconds - t <= 90,
          )
          .map((e) => e.event_id),
        causality_established: false,
      },
      review_window_seconds: [
        Math.max(0, t - 45),
        Math.min(
          duration,
          following && following.timestamp_seconds - t < 120
            ? following.timestamp_seconds + 20
            : t + 30,
        ),
      ],
    });
  }
  const counts = {
    kills: playerKills.length,
    deaths: deaths.length,
    assists: playerAssists.length,
  };
  const scoreboardMatches = Object.entries(counts).every(
      ([key, value]) => selected[key] === value,
    ),
    rosterMismatches: Row[] = [];
  for (const participant of participants) {
    const pid = participant.participantId;
    const observed = {
      kills: count(kills, (e) => e.killer_participant_id === pid),
      deaths: count(kills, (e) => e.victim_participant_id === pid),
      assists: count(kills, (e) =>
        numbers(e.assisting_participant_ids).includes(pid as number),
      ),
    };
    if (
      Object.entries(observed).some(
        ([key, value]) => participant[key] !== value,
      )
    )
      rosterMismatches.push({
        participant_id: pid,
        event_counts: observed,
        scoreboard_counts: Object.fromEntries(
          Object.keys(observed).map((key) => [key, get(participant, key)]),
        ),
      });
  }
  const times = samples.times,
    intervals = times.slice(1).map((t, i) => round(t - times[i]));
  const complete =
    times.length > 0 && times[0] <= 5 && times.at(-1)! >= duration - 5;
  const phases = phaseMetrics(samples, duration),
    sequences = reviewSequences(
      events,
      samples,
      duration,
      playerId,
      playerTeam,
      matchId,
    );
  const positionQuality: Row = {};
  for (const death of deaths) {
    const key = String(row(death.position_context).sample_quality);
    positionQuality[key] = (number(positionQuality[key]) ?? 0) + 1;
  }
  return {
    mode: "extended",
    derived: {
      first_death_seconds: deaths[0]?.timestamp_seconds ?? null,
      deaths_before_or_at_14: count(deaths, (d) => d.timestamp_seconds <= 840),
      deaths_after_14: count(deaths, (d) => d.timestamp_seconds > 840),
      deaths_at_or_after_20: count(deaths, (d) => d.timestamp_seconds >= 1200),
      short_death_intervals_under_120s: count(
        deaths,
        (d) => d.short_death_interval_under_120s === true,
      ),
      post_14_exposure_seconds: Math.max(0, duration - 840),
      post_20_exposure_seconds: Math.max(0, duration - 1200),
      single_enemy_contributor_deaths: count(
        deaths,
        (d) => d.enemy_kill_contributor_count === 1,
      ),
      multiple_enemy_contributor_deaths: count(
        deaths,
        (d) => (number(d.enemy_kill_contributor_count) ?? 0) >= 2,
      ),
    },
    checkpoints,
    data_quality: {
      event_counts: counts,
      scoreboard_counts: Object.fromEntries(
        Object.keys(counts).map((key) => [key, get(selected, key)]),
      ),
      event_counts_match_scoreboard: scoreboardMatches,
      all_participants_match_scoreboard: rosterMismatches.length === 0,
      participant_count_mismatches: rosterMismatches,
      timeline_match_id_matches: true,
      complete_time_coverage: complete,
      valid_for_event_metrics:
        scoreboardMatches && rosterMismatches.length === 0 && complete,
      source_frames_ordered: rawFrames
        .slice(1)
        .every(
          (f, i) =>
            number(rawFrames[i].timestamp) !== null &&
            number(f.timestamp) !== null &&
            (rawFrames[i].timestamp as number) <= (f.timestamp as number),
        ),
      source_frame_count: rawFrames.length,
      duplicate_events_removed: duplicates,
      duplicate_frame_timestamps_removed:
        snapshots.length - samples.snapshots.length,
      minimum_frame_interval_seconds: intervals.length
        ? Math.min(...intervals)
        : null,
      maximum_frame_interval_seconds: intervals.length
        ? Math.max(...intervals)
        : null,
      position_sample_quality_counts: positionQuality,
    },
    events,
    player_deaths: deaths,
    player_kill_event_ids: playerKills.map((e) => e.event_id),
    player_assist_event_ids: playerAssists.map((e) => e.event_id),
    player_ward_event_ids: wards.map((e) => e.event_id),
    purchase_sessions: purchaseSessions(items, matchId),
    phase_metrics: phases,
    review_sequences: sequences,
    snapshots: samples.snapshots,
  };
}

const CHALLENGES = [
  "laneMinionsFirst10Minutes",
  "maxCsAdvantageOnLaneOpponent",
  "maxLevelLeadLaneOpponent",
  "teamDamagePercentage",
  "killParticipation",
  "goldPerMinute",
  "damagePerMinute",
  "kda",
  "soloKills",
  "visionScorePerMinute",
  "turretPlatesTaken",
  "objectivesStolen",
  "skillshotsDodged",
  "skillshotsHit",
];

/** Convert a trusted server-fetched Match-V5 response; imports use a separate validator. */
export async function normalizeRiotMatch(
  rawMatch: unknown,
  rawTimeline: unknown | null,
  player: Player,
): Promise<Row> {
  const match = row(rawMatch),
    info = row(match.info),
    metadata = row(match.metadata),
    matchId = metadata.matchId;
  if (typeof matchId !== "string" || !/^[A-Z0-9]+_[1-9]\d{0,19}$/.test(matchId))
    throw new Error("La respuesta de Riot no contiene un match ID válido.");
  if (matchId.split("_")[0].toLowerCase() !== player.platform.toLowerCase())
    throw new Error("La partida pertenece a otra plataforma.");
  const participants = rows(info.participants),
    selectedPlayers = participants.filter((p) => p.puuid === player.puuid);
  if (selectedPlayers.length !== 1)
    throw new Error("No se encontró un participante único para este jugador.");
  const selected = selectedPlayers[0],
    playerTeam = number(selected.teamId),
    pid = number(selected.participantId);
  if (
    (playerTeam !== 100 && playerTeam !== 200) ||
    pid === null ||
    !Number.isInteger(pid) ||
    pid < 1 ||
    pid > 10
  )
    throw new Error("Identidad de participante no válida.");
  const ids = participants.map((p) => number(p.participantId));
  if (
    participants.some(
      (p) =>
        number(p.participantId) === null ||
        !Number.isInteger(p.participantId) ||
        (p.participantId as number) < 1 ||
        (p.participantId as number) > 10 ||
        (p.teamId !== 100 && p.teamId !== 200),
    ) ||
    new Set(ids).size !== participants.length
  )
    throw new Error(
      "El roster de Riot contiene identidades duplicadas o inválidas.",
    );
  const role = riotMatchRole(selected),
    opponents = participants.filter(
      (p) => p.teamId !== playerTeam && role && riotMatchRole(p) === role,
    ),
    opponent = opponents.length === 1 ? opponents[0] : null;
  const duration = Math.trunc(number(info.gameDuration) ?? 0),
    minutes = duration / 60,
    enemyTeam = 300 - playerTeam;
  const own = teamSummary(participants, playerTeam),
    enemy = teamSummary(participants, enemyTeam),
    kills = number(selected.kills),
    deaths = number(selected.deaths),
    assists = number(selected.assists),
    takedowns = sum([kills, assists]);
  const earlyEnd = selected.gameEndedInEarlySurrender === true,
    remake = earlyEnd && duration > 0 && duration <= 300,
    endResult = get(info, "endOfGameResult");
  const exclusions: string[] = [];
  if (
    duration <= 0 ||
    participants.length !== 10 ||
    count(participants, (p) => p.teamId === 100) !== 5 ||
    count(participants, (p) => p.teamId === 200) !== 5
  )
    exclusions.push("invalid_match");
  if (endResult && endResult !== "GameComplete")
    exclusions.push("incomplete_game");
  if (remake) exclusions.push("remake_candidate");
  if (typeof selected.win !== "boolean") exclusions.push("missing_result");
  if (info.queueId != null && info.queueId !== COACHING_QUEUE_ID)
    exclusions.push("outside_coaching_queue");
  const teams = rows(info.teams),
    challenges = row(selected.challenges);
  const objectives = (team: number): Row => {
    const source = row(teams.find((t) => t.teamId === team)?.objectives);
    return Object.fromEntries(
      Object.entries({
        baron: "baron",
        dragon: "dragon",
        rift_herald: "riftHerald",
        tower: "tower",
        inhibitor: "inhibitor",
        horde: "horde",
      }).map(([key, raw]) => [key, get(row(source[raw]), "kills")]),
    );
  };
  const opponentCompact = opponent
    ? compactParticipant(opponent, minutes)
    : null;
  const output: Row = {
    match_id: matchId,
    extractor_version: "web-3.0.0",
    normalization_provenance: {
      source: "riot_match_v5",
      implementation: "typescript_python_schema_v3_port",
      schema_version: 3,
      timeline_requested: rawTimeline !== null,
    },
    game_creation: get(info, "gameCreation"),
    game_start_timestamp: info.gameStartTimestamp || info.gameCreation || null,
    game_end_timestamp: get(info, "gameEndTimestamp"),
    game_duration_seconds: duration,
    game_duration_minutes: round(minutes, 4),
    game_version: get(info, "gameVersion"),
    patch:
      String(info.gameVersion || "")
        .split(".")
        .slice(0, 2)
        .join(".") || null,
    map_id: get(info, "mapId"),
    queue_id: get(info, "queueId"),
    game_mode: get(info, "gameMode"),
    game_type: get(info, "gameType"),
    win: get(selected, "win"),
    champion: get(selected, "championName"),
    champion_id: get(selected, "championId"),
    role: role ?? "UNKNOWN",
    role_source: role
      ? role === selected.teamPosition
        ? "teamPosition"
        : "individualPosition"
      : null,
    individual_position: get(selected, "individualPosition"),
    participant_id: pid,
    team_id: playerTeam,
    side: playerTeam === 100 ? "BLUE" : "RED",
    kills,
    deaths,
    assists,
    kda:
      takedowns !== null && deaths !== null
        ? round(takedowns / Math.max(deaths, 1))
        : null,
    kill_participation_percent:
      takedowns !== null && number(own.kills)
        ? round((takedowns / (own.kills as number)) * 100, 2)
        : null,
    team_kills: own.kills,
    enemy_kills: enemy.kills,
    level: get(selected, "champLevel"),
    profile_icon_id: get(selected, "profileIcon"),
    cs: cs(selected),
    cs_per_min: rate(cs(selected), minutes),
    gold: get(selected, "goldEarned"),
    gold_spent: get(selected, "goldSpent"),
    gold_per_min: rate(selected.goldEarned, minutes),
    damage_to_champions: get(selected, "totalDamageDealtToChampions"),
    damage_per_min: rate(selected.totalDamageDealtToChampions, minutes),
    damage_taken: get(selected, "totalDamageTaken"),
    damage_taken_per_min: rate(selected.totalDamageTaken, minutes),
    time_spent_dead_seconds: get(selected, "totalTimeSpentDead"),
    vision_score: get(selected, "visionScore"),
    wards_placed: get(selected, "wardsPlaced"),
    wards_killed: get(selected, "wardsKilled"),
    control_wards: get(selected, "visionWardsBoughtInGame"),
    turret_kills: get(selected, "turretKills"),
    turret_damage: get(selected, "damageDealtToTurrets"),
    first_blood_kill: get(selected, "firstBloodKill"),
    first_blood_assist: get(selected, "firstBloodAssist"),
    items: Array.from({ length: 7 }, (_, i) => get(selected, `item${i}`)),
    summoner_spells: {
      spell1: get(selected, "summoner1Id"),
      spell2: get(selected, "summoner2Id"),
    },
    runes: get(selected, "perks"),
    keystone_id: get(
      rows(row(selected.perks).styles).find(
        (style) =>
          style.description === "primaryStyle" && rows(style.selections).length,
      )
        ? rows(
            row(
              rows(row(selected.perks).styles).find(
                (style) =>
                  style.description === "primaryStyle" &&
                  rows(style.selections).length,
              ),
            ).selections,
          )[0]
        : {},
      "perk",
    ),
    challenges: Object.fromEntries(
      CHALLENGES.filter((key) => key in challenges).map((key) => [
        key,
        challenges[key],
      ]),
    ),
    objectives: { team: objectives(playerTeam), enemy: objectives(enemyTeam) },
    team_summary: { team: own, enemy },
    roster: participants.map((p) => compactParticipant(p, minutes)),
    lane_opponent: opponentCompact,
    deltas_vs_lane_opponent: null,
    data_quality: {
      eligible_for_coaching: exclusions.length === 0,
      exclusion_reasons: exclusions,
      early_surrender: earlyEnd,
      remake_rule: "early_surrender_and_duration_lte_300s",
      lane_opponent_status: opponent
        ? "unique_role_match"
        : "unavailable_or_ambiguous",
      end_of_game_result: endResult,
    },
    timeline: null,
  };
  if (opponentCompact)
    output.deltas_vs_lane_opponent = Object.fromEntries(
      [
        "kills",
        "deaths",
        "assists",
        "cs",
        "gold",
        "damage_to_champions",
        "turret_damage",
      ].map((key) => [key, difference(output[key], opponentCompact[key])]),
    );
  if (role === "BOTTOM")
    output.bot_lane = Object.fromEntries(
      [
        ["ally_support", playerTeam],
        ["enemy_support", enemyTeam],
      ].map(([label, team]) => {
        const support = participants.find(
          (p) => p.teamId === team && riotMatchRole(p) === "UTILITY",
        );
        return [label, support ? compactParticipant(support, minutes) : null];
      }),
    );
  if (rawTimeline !== null)
    output.timeline = await extractTimeline(
      match,
      row(rawTimeline),
      participants,
      selected,
      opponent,
    );
  return output;
}
