import { z } from "zod";
import {
  gameEventLabel,
  matchReferenceLabel,
  momentTime,
  referenceHref,
  referenceId,
  unverifiedSource,
  unverifiedSourceId,
  type CoachEvidenceSample,
  type CoachEvidenceSource,
  type CoachReference,
  type HistoricalCoachReference,
} from "../domain/coach-references.ts";
import { coachingSourceName } from "../domain/coach-sources.ts";
import { roleLabel } from "../domain/profiles.ts";
import {
  metricSourceKey,
  noteInvalidatedMetricReference,
  summarizeMetricProvenance,
  versionedMetric,
  type VersionedMetric,
} from "../domain/analysis-provenance.ts";
import { trainingMetric } from "../domain/training-metrics.ts";
import type {
  Goal,
  MatchSummary,
  ReviewSequence,
  SampleState,
  TimelineEvent,
} from "../domain/types.ts";
import type { ChatRepository } from "./chat-repository.ts";
import type { Repository } from "./repository.ts";

const sourceIdPattern =
  /^source:([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}):[0-9a-f]{32}$/;
const maxSources = 200;
const maxInventoryBytes = 256 * 1024;
const identifier = z.string().min(1).max(200);
const jsonRecord = z.record(z.string(), z.unknown());
const sourceSample = z.object({
  label: z.string().max(200),
  value: z.number().nullable(),
  n: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
  match_ids: z.array(identifier).max(100),
  exposure_minutes: z.number().nullable().optional(),
  from: z.number().nullable().optional(),
  through: z.number().nullable().optional(),
});
const matchRecord = z.object({
  match_id: identifier,
  champion: z.string(),
  game_start_timestamp: z.number(),
  win: z.boolean(),
  kills: z.number().optional(),
  deaths: z.number().optional(),
  assists: z.number().optional(),
  game_duration_seconds: z.number().optional(),
  cs_per_min: z.number().nullable().optional(),
});
const referenceBase = z.object({ id: identifier, label: z.string() });
const historicalRecord = z.discriminatedUnion("kind", [
  referenceBase.extend({
    kind: z.literal("match"),
    match: matchRecord,
  }),
  referenceBase.extend({
    kind: z.literal("event"),
    match: matchRecord,
    event: z.object({
      type: z.string(),
      timestamp_seconds: z.number(),
      killer_champion: z.string().optional(),
      victim_champion: z.string().optional(),
      monster_type: z.string().optional(),
      building_type: z.string().optional(),
    }),
  }),
  referenceBase.extend({
    kind: z.literal("snapshot"),
    match: matchRecord,
    snapshot: z.object({
      timestamp_seconds: z.number(),
      player: z
        .object({
          cs: z.number().nullable(),
          total_gold: z.number().nullable(),
        })
        .nullish(),
      deltas_vs_lane_opponent: z
        .object({ cs: z.number().nullable(), gold: z.number().nullable() })
        .nullish(),
      team_state: z.object({ gold_diff: z.number().nullable() }),
    }),
  }),
  referenceBase.extend({
    kind: z.literal("sequence"),
    match: matchRecord,
    sequence: z.object({
      start_seconds: z.number(),
      end_seconds: z.number(),
      player_death_event_ids: z.array(identifier),
      player_takedown_event_ids: z.array(identifier),
      window_complete: z.boolean(),
    }),
  }),
  referenceBase.extend({
    kind: z.literal("goal"),
    goal: z.object({
      id: identifier,
      status: z.enum(["active", "completed", "paused", "retired"]),
      focus: z.string(),
      exercise: z.string().optional(),
      success_criterion: z.string().optional(),
      review_after_games: z.number().nullish(),
    }),
  }),
]);
const sourceSchema = z.object({
  id: z.string().regex(sourceIdPattern),
  version: z.string().min(1).max(128),
  type: z.enum(["riot", "metric", "player", "public", "replay"]),
  label: z.string().min(1).max(300),
  path: z
    .array(z.union([z.string().max(200), z.number().int().nonnegative()]))
    .max(12),
  context: jsonRecord.optional(),
  unit: z.string().max(80).optional(),
  definition: z.string().max(1500).optional(),
  provenance: z
    .object({
      source: z.enum(["scoreboard", "timeline"]),
      definition: z.string().min(1).max(64),
      normalization: z.array(z.string().max(64)).max(100),
      unknown: z.number().int().nonnegative(),
    })
    .optional(),
  samples: z.array(sourceSample).max(10).optional(),
  coverage: z.string().max(2000).optional(),
  record: z
    .union([
      z.string().max(6000),
      z.custom<HistoricalCoachReference>(
        (record) => historicalRecord.safeParse(record).success,
      ),
    ])
    .optional(),
  match_ids: z.array(identifier).max(100).optional(),
  url: z
    .string()
    .max(600)
    .refine((value) => !!coachingSourceName(value))
    .optional(),
  aliases: z.array(z.string().max(600)).max(4).optional(),
  match_versions: z.record(identifier, z.string().nullable()).optional(),
  metric_sources: z
    .object({
      id: z.enum(["cs_per_min", "deaths_after_14"]),
      keys: z.record(identifier, z.string().max(1024).nullable()),
    })
    .optional(),
  note_revision: z
    .object({ id: identifier, updated_at: z.string() })
    .optional(),
});
type StoredSource = z.infer<typeof sourceSchema>;
export interface CoachSourceInventory {
  version: 1;
  sources: StoredSource[];
}
export type CoachSourceDraft = Omit<StoredSource, "id" | "version">;
const inventorySchema = z.object({
  version: z.literal(1),
  sources: z.array(z.unknown()).max(maxSources),
});

async function hash(value: unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (byte) => byte.toString(16).padStart(2, "0"),
  ).join("");
}

export async function buildCoachSourceInventory(
  snapshotId: string,
  drafts: CoachSourceDraft[],
): Promise<CoachSourceInventory> {
  const candidates = await Promise.all(
    drafts.slice(0, maxSources).map(async (draft) => {
      const { path, aliases, ...data } = draft;
      const version = await hash(data);
      return {
        ...draft,
        version,
        id: `source:${snapshotId}:${(await hash([path, version, aliases])).slice(0, 32)}`,
      };
    }),
  );
  const encoder = new TextEncoder();
  const sources: StoredSource[] = [];
  let bytes = 0;
  for (const candidate of candidates) {
    if (!sourceSchema.safeParse(candidate).success) continue;
    const length = encoder.encode(JSON.stringify(candidate)).byteLength + 1;
    if (bytes + length > maxInventoryBytes) continue;
    sources.push(candidate);
    bytes += length;
  }
  return { version: 1, sources };
}

// Server only. Use seconds returned by the host after discards and confirmation.
// No transport object or pixel data goes into a snapshot.
export async function replayCaptureInventory(
  snapshotId: string,
  matchId: string,
  duration: number,
  confirmed: readonly number[],
) {
  if (
    !/^[A-Z0-9]+_[0-9]+$/.test(matchId) ||
    !Number.isFinite(duration) ||
    duration <= 0 ||
    confirmed.length > 3 ||
    new Set(confirmed).size !== confirmed.length ||
    confirmed.some(
      (second) =>
        !Number.isSafeInteger(second) || second < 0 || second > duration,
    )
  )
    throw new Error("Instantes de captura inválidos.");
  return buildCoachSourceInventory(
    snapshotId,
    confirmed.map((second, index) => ({
      type: "replay" as const,
      path: ["replay_seconds", index],
      label: "Captura de la repetición · " + momentTime(second),
      context: { timestamp_seconds: second },
      match_ids: [matchId],
    })),
  );
}

const captureReference = z.strictObject({
  id: z.string().regex(sourceIdPattern),
  version: z.string().regex(/^[a-f0-9]{64}$/),
  type: z.literal("replay"),
  path: z.tuple([z.literal("replay_seconds"), z.number().int().min(0).max(2)]),
  label: z.string(),
  context: z.strictObject({
    timestamp_seconds: z.number().int().min(0).max(86400),
  }),
  match_ids: z.tuple([identifier]),
});

// Check the raw imported record before any schema can strip unrecognized fields.
function hasImagePayload(data: unknown) {
  const todo = [data];
  while (todo.length) {
    const item = todo.pop();
    if (!item || typeof item !== "object") continue;
    for (const [key, value] of Object.entries(item)) {
      if (
        ["replay_images", "attachments", "pixels", "rgb", "thumbnail"].includes(
          key,
        ) ||
        (key === "url" &&
          typeof value === "string" &&
          /^data:image\//i.test(value))
      )
        return true;
      if (value && typeof value === "object") todo.push(value);
    }
  }
  return false;
}
export async function validReplayReferences(
  data: unknown,
  snapshotId: string,
  point?: { match_id: string; seconds: number },
) {
  if (hasImagePayload(data)) return false;
  const snapshot = object(data);
  const primary = rows(object(snapshot.source_inventory).sources);
  const isReplay = (source: unknown) => object(source).type === "replay";
  if (
    rows(snapshot.tool_source_inventories).some((batch) =>
      rows(object(batch).sources).some(isReplay),
    )
  )
    return false;
  const captures = primary.filter(isReplay);
  const seconds = snapshot.replay_seconds;
  if (!captures.length && seconds === undefined) return true;
  const phase = object(snapshot.decision).phase;
  if (
    !point ||
    (phase !== "initial" && phase !== "contrast") ||
    !Array.isArray(seconds) ||
    seconds.length !== captures.length ||
    seconds.length > 3 ||
    new Set(seconds).size !== seconds.length ||
    seconds.some(
      (time) =>
        !Number.isSafeInteger(time) ||
        time < 0 ||
        time > 86400 ||
        (phase === "initial" && time >= point.seconds),
    ) ||
    "frames" in snapshot ||
    object(snapshot.source_inventory).version !== 1 ||
    !/^[A-Z0-9]+_[0-9]+$/.test(point.match_id)
  )
    return false;
  const restored = inventorySources(snapshot, snapshotId);
  if (
    restored.filter((source) => source.type === "replay").length !==
    captures.length
  )
    return false;
  const expected = await replayCaptureInventory(
    snapshotId,
    point.match_id,
    86400,
    seconds,
  );
  return captures.every((raw, index) => {
    const parsed = captureReference.safeParse(raw);
    if (!parsed.success) return false;
    const source = parsed.data;
    const canonical = expected.sources[index];
    return (
      !!canonical &&
      canonical.id === source.id &&
      canonical.version === source.version &&
      restored.filter((item) => item.id === source.id).length === 1 &&
      source.match_ids[0] === point.match_id &&
      source.path[1] === index &&
      source.context.timestamp_seconds === seconds[index] &&
      source.label === canonical.label
    );
  });
}

export function readCoachSourceInventory(value: unknown, snapshotId: string) {
  const inventory = inventorySchema.safeParse(value);
  return inventory.success
    ? inventory.data.sources.flatMap((source) => {
        const parsed = sourceSchema.safeParse(source);
        return parsed.success &&
          sourceIdPattern.exec(parsed.data.id)?.[1] === snapshotId
          ? [parsed.data]
          : [];
      })
    : [];
}

/** The coach receives the catalog alongside the cited fields at their original paths. */
export function coachSourceCatalog(inventory: CoachSourceInventory) {
  return {
    version: inventory.version,
    sources: inventory.sources.map(
      ({ id, type, path, label, version, unit }) => ({
        id,
        href: referenceHref(id),
        type,
        path,
        label,
        version,
        ...(unit && { unit }),
      }),
    ),
  };
}

const object = (value: unknown) =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
const rows = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const text = (value: unknown) =>
  typeof value === "string" ? value : undefined;
const number = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
const ids = (value: unknown) =>
  rows(value).filter((entry): entry is string => typeof entry === "string");
type FieldPath = CoachSourceDraft["path"];
type MatchHistory = ReadonlyMap<string, MatchSummary>;

function matchVersions(matchIds: string[], matches: MatchHistory) {
  return Object.fromEntries(
    matchIds.map((id) => [id, matches.get(id)?.evidence_version ?? null]),
  );
}

function measured(
  source: unknown,
  label: string,
  fields: {
    count: string;
    total: string;
    ids: string;
    value: string;
    minutes?: string;
  },
): CoachEvidenceSample {
  const block = object(source);
  const dates = object(block.dates);
  return {
    label,
    value: number(block[fields.value]),
    n: number(block[fields.count]) ?? 0,
    total: number(block[fields.total]) ?? 0,
    match_ids: ids(block[fields.ids]),
    ...(fields.minutes
      ? { exposure_minutes: number(block[fields.minutes]) }
      : {}),
    ...(block.dates
      ? { from: number(dates.from), through: number(dates.through) }
      : {}),
  };
}

function metricReferenceKey(match: MatchSummary, metric: VersionedMetric) {
  return JSON.stringify([
    metricSourceKey(match, metric),
    match.game_start_timestamp,
    match.champion,
    match.role,
    match.patch,
    match.queue_id,
    match.data_quality.eligible_for_coaching,
  ]);
}

/** Inventories use server-owned projections. Raw fields excluded from a tool do not get an ID. */
export function collectCoachSourceDrafts(
  value: unknown,
  matches: MatchSummary[],
  tool?: string,
  args?: unknown,
): CoachSourceDraft[] {
  const history = new Map(matches.map((match) => [match.match_id, match]));
  const drafts: CoachSourceDraft[] = [];
  const response = object(value);
  const packet = tool ? response : object(response.packet);

  function metric(
    id: string | undefined,
    path: FieldPath,
    samples: CoachEvidenceSample[],
    sourceMatchIds: string[],
    context: Record<string, unknown>,
    coverage?: string,
    versions?: Record<string, string | null>,
  ) {
    const definition = id && trainingMetric(id);
    if (!definition) return;
    const matchIds = [
      ...new Set([
        ...sourceMatchIds,
        ...samples.flatMap((sample) => sample.match_ids),
      ]),
    ];
    const versioned = versionedMetric(definition.id);
    const measuredIds = new Set(samples.flatMap((sample) => sample.match_ids));
    const measuredHistory = [...measuredIds].flatMap(
      (matchId) => history.get(matchId) ?? [],
    );
    const provenance = summarizeMetricProvenance(
      measuredHistory,
      definition.id,
    );
    drafts.push({
      type: "metric",
      label: definition.label,
      definition: definition.description,
      unit: definition.unit,
      path,
      samples,
      match_ids: matchIds,
      ...(versioned
        ? {
            metric_sources: {
              id: versioned,
              keys: Object.fromEntries(
                matchIds.map((matchId) => {
                  const match = history.get(matchId);
                  return [
                    matchId,
                    match ? metricReferenceKey(match, versioned) : null,
                  ];
                }),
              ),
            },
          }
        : { match_versions: versions ?? matchVersions(matchIds, history) }),
      ...(provenance && { provenance }),
      context: {
        ...context,
        data_source: definition.timeline
          ? "Cronología de Riot"
          : "Resumen de partida de Riot",
      },
      ...(coverage && { coverage }),
    });
  }

  function matchRecordAt(value: unknown, path: FieldPath, label?: string) {
    const fields = object(value);
    const id = text(fields.match_id);
    const stored = id && history.get(id);
    if (!stored || !id) return;
    const match = fields as unknown as MatchSummary;
    const display = label ?? matchReferenceLabel(match);
    const record = { kind: "match" as const, id, label: display, match };
    const versions = {
      [id]: text(fields.evidence_version) ?? stored.evidence_version ?? null,
    };
    drafts.push({
      type: "riot",
      label: display,
      path,
      record,
      aliases: [id],
      match_ids: [id],
      match_versions: versions,
    });
    const measurements = Object.entries(object(fields.metrics)).map(
      ([id, value]) => ({ id, value, path: [...path, "metrics", id] }),
    );
    for (const id of [
      "cs_per_min",
      "damage_per_min",
      "deaths",
      "turret_damage",
      "kill_participation_percent",
    ])
      if (
        Object.hasOwn(fields, id) &&
        !measurements.some((measurement) => measurement.id === id)
      )
        measurements.push({ id, value: fields[id], path: [...path, id] });
    for (const {
      id: metricId,
      value: measurement,
      path: metricPath,
    } of measurements) {
      const measuredValue = number(measurement);
      metric(
        metricId,
        metricPath,
        [
          {
            label: "Partida",
            value: measuredValue,
            n: measuredValue === null ? 0 : 1,
            total: 1,
            match_ids: measuredValue === null ? [] : [id],
          },
        ],
        [id],
        { match_id: id },
        undefined,
        versions,
      );
    }
  }

  function goalAt(value: unknown, path: FieldPath) {
    const goal = object(value) as unknown as Goal;
    if (!goal.id || !goal.focus) return;
    drafts.push({
      type: "player",
      label: goal.focus,
      path,
      record: { id: goal.id, kind: "goal", label: goal.focus, goal },
      aliases: [goal.id],
    });
  }

  function notesAt(value: unknown, path: FieldPath) {
    rows(value).forEach((value, index) => {
      const note = object(value);
      const noteId = text(note.id);
      const matchId = text(note.match_id);
      const body = text(note.body);
      if (!noteId || !matchId || !history.has(matchId) || body === undefined)
        return;
      const revision = text(note.updated_at);
      drafts.push({
        type: "player",
        label: "Nota del jugador",
        path: [...path, index],
        record: body,
        context: {
          match_id: matchId,
          timestamp_seconds: number(note.timestamp_seconds),
        },
        aliases: [noteId],
        match_ids: [matchId],
        ...(revision
          ? { note_revision: { id: noteId, updated_at: revision } }
          : {}),
      });
    });
  }

  function playerAt(value: unknown, path: FieldPath, label: string) {
    rows(value).forEach((value, index) => {
      const statement = object(value);
      if (statement.source && statement.source !== "player_statement") return;
      const record =
        text(statement.content) ?? text(statement.text) ?? text(statement.body);
      if (record)
        drafts.push({
          type: "player",
          label,
          path: [...path, index],
          record: record.slice(0, 6000),
        });
    });
  }

  function profileAt(value: unknown, path: FieldPath) {
    const profile = object(value);
    const role = text(profile.main_role);
    const champion = text(profile.primary_champion);
    const target = text(profile.target_rank);
    const pool = ids(profile.champion_pool);
    const record = [
      role && `Rol principal ${roleLabel(role)}.`,
      champion && `Campeón principal ${champion}.`,
      target && `Rango objetivo ${target}.`,
      pool.length > 0 && `Campeones de entrenamiento ${pool.join(", ")}.`,
    ]
      .filter(Boolean)
      .join(" ");
    if (record)
      drafts.push({
        type: "player",
        label: "Perfil de entrenamiento",
        path,
        record,
        context: { role, champion },
      });
  }

  function timelineAt(value: unknown, path: FieldPath) {
    const evidence = object(value);
    const matchId = text(evidence.match_id);
    if (!matchId) return;
    const stored = history.get(matchId);
    if (!stored) return;
    const match = object(evidence.match) as unknown as MatchSummary;
    const quality = Array.isArray(evidence.timeline_quality)
      ? object(evidence.timeline_quality[0])
      : object(evidence.timeline_quality);
    const valid =
      quality.valid_for_event_metrics === true ||
      quality.status === "valid_for_event_metrics";
    const coverage = valid
      ? "Cronología comprobada para métricas de eventos."
      : "La cronología presenta cobertura limitada.";
    if (match.match_id === matchId) matchRecordAt(match, [...path, "match"]);
    const storedMatch =
      match.match_id === matchId
        ? match
        : ({
            match_id: stored.match_id,
            champion: stored.champion,
            game_start_timestamp: stored.game_start_timestamp,
            participant_id: stored.participant_id,
            win: stored.win,
          } as MatchSummary);
    function historical(record: HistoricalCoachReference, location: FieldPath) {
      drafts.push({
        type: "riot",
        label: record.label,
        path: location,
        record,
        coverage,
        aliases: [record.id],
        match_ids: [matchId!],
        match_versions: {
          [matchId!]:
            text(quality.evidence_version) ??
            text(object(evidence.match).evidence_version) ??
            stored!.evidence_version ??
            null,
        },
      });
    }
    const label = matchReferenceLabel(storedMatch);
    const supplied = object(evidence.evidence);
    for (const [key, event] of Object.entries(
      supplied.events ?? evidence.events ?? {},
    )) {
      const gameEvent = object(event) as unknown as TimelineEvent;
      if (!gameEvent.event_id) continue;
      historical(
        {
          kind: "event",
          id: gameEvent.event_id,
          match: storedMatch,
          event: gameEvent,
          label: `${gameEventLabel(gameEvent, storedMatch)} a ${momentTime(gameEvent.timestamp_seconds)} · ${label}`,
        },
        [
          ...path,
          ...(supplied.events
            ? ["evidence", "events", key]
            : ["events", Number(key)]),
        ],
      );
    }
    for (const [key, snapshot] of Object.entries(
      supplied.snapshots ?? evidence.snapshots ?? {},
    )) {
      const sample = object(snapshot) as unknown as SampleState;
      if (!sample.snapshot_id) continue;
      historical(
        {
          kind: "snapshot",
          id: sample.snapshot_id,
          match: storedMatch,
          snapshot: sample,
          label: `Situación a ${momentTime(sample.timestamp_seconds)} · ${label}`,
        },
        [
          ...path,
          ...(supplied.snapshots
            ? ["evidence", "snapshots", key]
            : ["snapshots", Number(key)]),
        ],
      );
    }
    rows(evidence.review_sequences).forEach((value, index) => {
      const sequence = object(value) as unknown as ReviewSequence;
      if (!sequence.sequence_id) return;
      historical(
        {
          kind: "sequence",
          id: sequence.sequence_id,
          match: storedMatch,
          sequence,
          label: `Jugada de ${momentTime(sequence.start_seconds)} a ${momentTime(sequence.end_seconds)} · ${label}`,
        },
        [...path, "review_sequences", index],
      );
    });
    notesAt(evidence.annotations, [...path, "annotations"]);
  }

  function comparisonAt(value: unknown, path: FieldPath) {
    const comparison = object(value);
    const current = object(comparison.current);
    const reference = object(comparison.reference);
    const currentMetrics = object(current.metrics);
    const referenceMetrics = object(reference.metrics);
    const matchIds = [...ids(current.match_ids), ...ids(reference.match_ids)];
    for (const id of new Set([
      ...Object.keys(currentMetrics),
      ...Object.keys(referenceMetrics),
    ])) {
      const comparisonSample = (
        block: Record<string, unknown>,
        readings: unknown,
        label: string,
      ) =>
        measured(
          { ...object(readings), total: block.n, match_ids: block.match_ids },
          label,
          {
            count: "n",
            total: "total",
            ids: "match_ids",
            value: "mean",
          },
        );
      metric(
        id,
        [...path, "delta", id],
        [
          comparisonSample(reference, referenceMetrics[id], "Bloque anterior"),
          comparisonSample(current, currentMetrics[id], "Bloque reciente"),
        ],
        matchIds,
        {
          ...object(comparison.scope),
          aggregation: "mean",
          delta: object(comparison.delta)[id],
        },
        ids(comparison.warnings).join(" ") || undefined,
      );
    }
  }

  function trainingAt(value: unknown, path: FieldPath) {
    const training = object(value);
    rows(training.active_goals).forEach((entry, index) =>
      goalAt(entry, [...path, "active_goals", index]),
    );
    rows(training.personal_training).forEach((value, index) => {
      const report = object(value);
      const agreement = object(report.agreement);
      const terms = object(agreement.terms);
      const reading = object(report.reading);
      const summary = object(reading.summary);
      if (!text(summary.unit)) return;
      const observations = rows(reading.observations).map(object);
      const baseline = rows(reading.baseline).map(object);
      const all = new Map(
        [...baseline, ...observations].map((o) => [String(o.matchId), o]),
      );
      function cite(
        group: Record<string, unknown>[],
        label: string,
        location: FieldPath,
        totalValue: unknown,
      ) {
        if (
          !group.length ||
          group.some((o) => !text(o.matchId) || !history.has(String(o.matchId)))
        )
          return;
        for (let start = 0; start < group.length; start += 100) {
          const sources = group.slice(start, start + 100);
          const matchIds = sources.map((o) => String(o.matchId));
          const valid = sources.filter((o) => o.state === "observed");
          const split = group.length > 100;
          drafts.push({
            type: "metric",
            path: [...path, "personal_training", index, ...location],
            label: (text(terms.priority) ?? "Ejercicio personal").slice(0, 300),
            definition: text(terms.success),
            unit: text(summary.unit),
            samples: [
              {
                label: split
                  ? label +
                    " · Fuentes " +
                    (start + 1) +
                    " a " +
                    (start + sources.length)
                  : label,
                value: split ? null : number(totalValue),
                n: valid.length,
                total: sources.length,
                match_ids: valid.map((o) => String(o.matchId)),
              },
            ],
            match_ids: matchIds,
            match_versions: Object.fromEntries(
              sources.map((o) => [String(o.matchId), text(o.source) ?? null]),
            ),
            context: {
              goal_id: report.goalId,
              agreement_id: agreement.id,
              measure: terms.measure,
              partial: report.partial,
            },
            coverage:
              "Medida descriptiva del acuerdo. No demuestra aplicación ni causalidad.",
          });
        }
      }
      cite(observations, "Práctica", ["reading", "summary"], summary.value);
      rows(object(report.comparison).blocks)
        .map(object)
        .forEach((block, i) => {
          cite(
            ids(block.matchIds).flatMap((id) =>
              all.has(id) ? [all.get(id)!] : [],
            ),
            i ? "Bloque " + i : "Referencia",
            ["comparison", "blocks", i],
            block.value,
          );
        });
    });
    rows(training.training_outcomes).forEach((value, index) => {
      const reading = object(value);
      const blocks = rows(reading.blocks).map(object);
      const versions = Object.fromEntries(
        blocks.flatMap((b) =>
          rows(b.citations)
            .map(object)
            .flatMap((c) => {
              const id = text(c.match_id);
              return id ? [[id, text(c.version) ?? null]] : [];
            }),
        ),
      );
      metric(
        "deaths",
        [...path, "training_outcomes", index],
        blocks.map((b, i) => ({
          label: ["Referencia", "Bloque 1", "Bloque 2"][i],
          value: number(b.mean),
          n: number(b.valid) ?? 0,
          total: number(b.games) ?? 0,
          from: number(b.from),
          through: number(b.to),
          match_ids: rows(b.citations)
            .map(object)
            .flatMap((c) =>
              c.valid === true && typeof c.match_id === "string"
                ? [c.match_id]
                : [],
            ),
        })),
        Object.keys(versions),
        {
          goal_id: reading.goal_id,
          protocol: reading.version,
          revision: reading.revision,
          role: reading.role,
          champion: reading.champion,
          aggregation: "mean",
          threshold: reading.threshold,
          reductions: reading.reductions,
          result: reading.result,
          sessions: blocks.map((b) => b.sessions),
          excluded: blocks.map((b) => b.excluded),
        },
        text(reading.uncertainty),
        versions,
      );
    });
    rows(training.goal_metrics).forEach((value, goalIndex) => {
      const goal = object(value);
      rows(goal.metrics).forEach((value, index) => {
        const reading = object(value);
        const fields = {
          count: "n",
          total: "total_matches",
          ids: "matchIds",
          value: "value",
          minutes: "exposureMinutes",
        };
        const samples = [
          measured(reading.previous, "Línea base", fields),
          measured(reading.current, "Durante el objetivo", fields),
        ];
        metric(
          text(reading.id),
          [...path, "goal_metrics", goalIndex, "metrics", index],
          samples,
          [
            ...ids(object(reading.previous).eligible_match_ids),
            ...ids(object(reading.current).eligible_match_ids),
          ],
          {
            ...object(reading.scope),
            goal_id: goal.goal_id,
            delta: reading.delta,
          },
          text(reading.reason),
        );
      });
    });
  }

  if (!tool) {
    const path = ["packet"];
    const profile = object(packet.profile);
    profileAt(profile.player_profile, [...path, "profile", "player_profile"]);
    playerAt(
      packet.recent_feedback,
      [...path, "recent_feedback"],
      "Comentarios del jugador",
    );
    notesAt(packet.annotations, [...path, "annotations"]);
    timelineAt(packet.match_evidence, [...path, "match_evidence"]);
    const comparison = object(packet.evolution_comparison);
    const blocks = rows(comparison.blocks);
    const samples = blocks.map((block, index) =>
      measured(block, text(object(block).name) ?? `Bloque ${index + 1}`, {
        count: "sample_size",
        total: "total_matches",
        ids: "measured_match_ids",
        value: "value",
        minutes: "exposure_minutes",
      }),
    );
    metric(
      text(object(comparison.metric).id),
      [...path, "evolution_comparison"],
      samples,
      blocks.flatMap((block) => ids(object(block).eligible_match_ids)),
      {
        role: comparison.role,
        filters: comparison.filters,
        activation_at: comparison.activation_at,
        aggregation: object(comparison.metric).aggregation,
        delta: comparison.delta,
        dates: blocks.map((block) => object(block).dates),
      },
      text(comparison.limitation),
    );
    trainingAt(packet, path);
    comparisonAt(packet.comparison, [...path, "comparison"]);
    rows(packet.match_briefs).forEach((entry, index) =>
      matchRecordAt(entry, [...path, "match_briefs", index]),
    );
    const conversation = object(response.conversation);
    for (const section of ["recent", "earlier_decisions"])
      playerAt(
        conversation[section],
        ["conversation", section],
        "Declaración del jugador",
      );
    rows(response.previous_dialogues).forEach((dialogue, index) =>
      playerAt(
        object(dialogue).messages,
        ["previous_dialogues", index, "messages"],
        "Declaración del jugador",
      ),
    );
    rows(object(packet.rank_history).queues).forEach((value, index) => {
      const queue = object(value);
      for (const key of ["latest", "peak"]) {
        const point = object(queue[key]);
        const observedAt = text(point.observed_at);
        const position = text(point.position);
        const leaguePoints = number(point.lp);
        const observed =
          position && leaguePoints !== null
            ? `${position} · ${leaguePoints} LP`
            : point.status === "unranked"
              ? "Sin rango"
              : null;
        if (!observed || !observedAt) continue;
        drafts.push({
          type: "riot",
          label: `Rango observado en ${text(queue.queue) ?? "clasificatoria"}`,
          path: [...path, "rank_history", "queues", index, key],
          record: observed,
          context: { queue: queue.queue, observed_at: observedAt },
          coverage: `Observaciones en los últimos 90 días: ${number(object(queue.coverage).observations) ?? 0}.`,
        });
      }
    });
  }
  if (!tool)
    rows(packet.closed_comparisons).forEach((value, i) => {
      const c = object(value),
        path = ["packet", "closed_comparisons", i];
      drafts.push({
        type: "player",
        label: "Cierre por logro",
        path: [...path, "reason"],
        record: text(c.reason),
        context: { goal_id: c.goalId, closed_at: c.closedAt },
        match_ids: rows(c.closureEvidence).filter(
          (v): v is string => typeof v === "string" && history.has(v),
        ),
      });
      for (const key of ["examples", "observations"])
        rows(c[key]).forEach((item, j) => {
          const row = object(item),
            id = text(row.matchId);
          if (!id || !history.has(id)) return;
          drafts.push({
            type: key === "examples" ? "player" : "riot",
            label:
              key === "examples"
                ? "Reflexión posterior al cierre"
                : "Observación posterior al cierre",
            path: [...path, key, j],
            record: JSON.stringify(row),
            match_ids: [id],
            match_versions: { [id]: history.get(id)?.evidence_version ?? null },
          });
        });
    });
  if (tool === "list_matches")
    rows(value).forEach((entry, index) =>
      matchRecordAt(entry, ["records", index]),
    );
  if (tool === "get_match") {
    if (text(packet.content)) {
      const matchId = text(packet.match_id);
      if (matchId && history.has(matchId))
        drafts.push({
          type: "riot",
          label: "Detalle de partida",
          path: ["content"],
          record: text(packet.content),
          context: { match_id: matchId, field: packet.field },
          match_ids: [matchId],
          match_versions: {
            [matchId]:
              text(packet.evidence_version) ??
              history.get(matchId)?.evidence_version ??
              null,
          },
        });
    } else matchRecordAt(packet, []);
  }
  if (tool === "get_match_evidence") timelineAt(packet, []);
  if (!tool || tool === "get_pattern_examples") {
    const path = tool ? [] : ["packet", "pattern_examples"];
    const examples = tool
      ? packet.examples
      : object(packet.pattern_examples).examples;
    rows(examples).forEach((value, index) => {
      const example = object(value);
      matchRecordAt(example.match, [...path, "examples", index, "match"]);
      const brief = object(example.match);
      const matchId = text(brief.match_id);
      if (!matchId || !history.has(matchId)) return;
      const windows = rows(example.post_kill).map(object);
      if (windows.length) {
        drafts.push({
          type: "metric",
          label:
            "Supervivencia tras una baja · " +
            matchReferenceLabel(history.get(matchId)!),
          path: [...path, "examples", index, "post_kill"],
          definition:
            "Bajas propias seguidas de una muerte del jugador dentro de cada plazo. Una muerte puede seguir a varias bajas.",
          coverage:
            "Se excluyen empates en el mismo segundo y ventanas incompletas al final de la partida.",
          record: windows
            .map((w) =>
              w.observed === 0
                ? `${w.seconds} s · Sin oportunidades verificables, ${w.excluded} excluidas.`
                : `${w.seconds} s · ${w.followed} de ${w.observed} bajas seguidas de muerte, ${w.survived} sin muerte y ${w.excluded} excluidas.`,
            )
            .join(" "),
          match_ids: [matchId],
          match_versions: {
            [matchId]: text(example.timeline_evidence_version) ?? null,
          },
          context: {
            data_source: "Cronología de Riot",
            role: brief.role,
            champion: brief.champion,
          },
        });
      }
      rows(example.moments).forEach((value, momentIndex) => {
        const moment = object(value);
        const id = text(moment.reference_id);
        const label = text(moment.label);
        if (!id || !label) return;
        drafts.push({
          type: "riot",
          label,
          path: [...path, "examples", index, "moments", momentIndex],
          aliases: [id],
          context: {
            match_id: matchId,
            timestamp_seconds: number(moment.seconds),
          },
          match_ids: [matchId],
          match_versions: {
            [matchId]: text(example.timeline_evidence_version) ?? null,
          },
        });
      });
    });
  }
  if (tool === "get_coaching_context") {
    const section = text(object(args).section) ?? "training";
    if (section === "training") {
      profileAt(packet.player_profile, ["player_profile"]);
      trainingAt(packet, []);
    } else if (section === "profile") {
      profileAt(packet.player_profile, ["player_profile"]);
    } else if (section === "goals") {
      rows(packet.records).forEach((goal, index) =>
        goalAt(goal, ["records", index]),
      );
    } else if (section === "feedback") {
      playerAt(packet.records, ["records"], "Comentarios del jugador");
    }
  }
  if (tool === "compare_recent_matches")
    comparisonAt(packet.comparison, ["comparison"]);
  if (tool === "research_coaching")
    rows(packet.sources).forEach((value, index) => {
      const source = object(value);
      const url = text(source.url);
      const label = url && coachingSourceName(url);
      if (!url || !label || source.status === "unavailable") return;
      drafts.push({
        type: "public",
        label,
        path: ["sources", index],
        url,
        aliases: [url],
        context: { author: source.author, status: source.status },
        record: [...ids(source.excerpts), text(source.application)]
          .filter(Boolean)
          .join("\n"),
      });
    });
  if (tool === "get_conversation_memory")
    playerAt(packet.messages, ["messages"], "Declaración del jugador");
  return drafts;
}

export function inventorySources(
  snapshot: Record<string, unknown> | null,
  snapshotId: string,
) {
  return [
    ...readCoachSourceInventory(snapshot?.source_inventory, snapshotId),
    ...rows(snapshot?.tool_source_inventories).flatMap((inventory) =>
      readCoachSourceInventory(inventory, snapshotId),
    ),
  ];
}

/** Rewrite model text only. Old user and assistant messages retain their original format. */
export function verifyCoachCitations(content: string, sources: StoredSource[]) {
  const allowed = new Map(sources.map((source) => [source.id, source]));
  const aliases = new Map<string, StoredSource | null>();
  for (const source of allowed.values())
    for (const alias of source.aliases ?? []) {
      const previous = aliases.get(alias);
      aliases.set(
        alias,
        previous === undefined || previous?.version === source.version
          ? source
          : null,
      );
    }
  const link = (target: string) => {
    const source = allowed.get(target) ?? aliases.get(target);
    return source
      ? `[Referencia](${referenceHref(source.id)})`
      : `[Respaldo sin verificar](${referenceHref(unverifiedSourceId)})`;
  };
  const pattern =
    /\[[^\]\n]*\]\([^\s)]*\)|soloq:\/\/reference\/[^\s)]+|\bsource:[\w:-]+|\b[A-Z][A-Z0-9]*_\d+(?::(?:event|snapshot|sequence):[A-Za-z0-9_-]+)?\b/g;
  return content.replace(pattern, (token) => {
    const markdown = /^\[([^\]]*)\]\(([^)]*)\)$/.exec(token);
    const href = markdown?.[2] ?? token;
    return link(referenceId(href) ?? href);
  });
}

export async function resolveEvidenceReferences(
  repository: Repository,
  chats: ChatRepository,
  ids: string[],
): Promise<CoachReference[]> {
  const snapshotIds = new Set<string>();
  for (const id of ids) {
    const match = sourceIdPattern.exec(id);
    if (match) snapshotIds.add(match[1]);
  }
  if (!snapshotIds.size) return ids.map(unverifiedSource);
  const found = new Map<string, StoredSource>();
  await Promise.all(
    [...snapshotIds].map(async (snapshotId) => {
      const snapshot = await chats.snapshot(snapshotId, true);
      for (const source of inventorySources(snapshot, snapshotId))
        found.set(source.id, source);
    }),
  );
  const requested = ids.flatMap((id) => found.get(id) ?? []);
  const [matches, notes, context] = await Promise.all([
    requested.some((source) => source.match_versions || source.metric_sources)
      ? repository.listMatches()
      : [],
    requested.some((source) => source.note_revision)
      ? repository.listAnnotations()
      : [],
    requested.some((s) => s.context?.agreement_id)
      ? repository.context()
      : null,
  ]);
  const history = new Map(matches.map((match) => [match.match_id, match]));
  const revisions = new Map(notes.map((note) => [note.id, note.updated_at]));
  return ids.map((id) => {
    const stored = found.get(id);
    if (!stored) return unverifiedSource(id);
    const {
      aliases: _,
      match_versions,
      metric_sources,
      note_revision,
      ...source
    } = stored;
    const versions = Object.entries(
      metric_sources?.keys ?? match_versions ?? {},
    );
    const currentVersion = (matchId: string) => {
      const match = history.get(matchId);
      if (!match) return null;
      return metric_sources
        ? metricReferenceKey(match, metric_sources.id)
        : (match.evidence_version ?? null);
    };
    const seen = versions.map(([matchId, previous]) => [
      previous,
      currentVersion(matchId),
    ]);
    const superseded =
      !!stored.context?.agreement_id &&
      !context?.active_goals.some(
        (g) =>
          g.id === stored.context?.goal_id &&
          g.agreement?.id === stored.context?.agreement_id,
      );
    const changed =
      superseded ||
      seen.some(
        ([previous, live]) =>
          previous != null && live != null && previous !== live,
      );
    const current =
      seen.length > 0 &&
      seen.every(([previous, live]) => previous != null && previous === live);
    if (changed && metric_sources) noteInvalidatedMetricReference();
    const noteVersion = note_revision && revisions.get(note_revision.id);
    const freshness =
      changed || (noteVersion && noteVersion !== note_revision?.updated_at)
        ? "changed"
        : current || (noteVersion && noteVersion === note_revision?.updated_at)
          ? "current"
          : "unknown";
    return {
      id,
      kind: "source",
      label: source.label,
      source: source satisfies CoachEvidenceSource,
      freshness,
    };
  });
}
