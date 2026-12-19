import {
  validPersonalGoal,
  acceptsPractice,
  practiceKey,
  inPracticePeriod,
  type PracticeMatch,
} from "./personal-records.ts";
import { validOutcomeGoal } from "./training-outcomes.ts";
import {
  playerEventReconciliation,
  timelineCoversMatch,
  timelineReportsScoreboardMismatch,
  type PlayerScoreboard,
} from "./event-evidence.ts";
import {
  MATCH_CHECKPOINT_FIELDS,
  MATCH_CHECKPOINT_MINUTES,
} from "./training-metrics.ts";
import {
  reviewDefinitionSchema,
  coachAssessmentSchema,
} from "./training-review.ts";
import { type TrainingRole, trainingRoleSchema } from "./profiles.ts";
import { workspaceSchema, type Workspace } from "./workspace.ts";
import { annotationRecordSchema, sessionRecordSchema } from "./records.ts";
import { chatBackupSchema, type ChatBackup } from "./chat.ts";
import { COACHING_QUEUE_ID, isMatchTimestamp } from "./analytics.ts";
import { isPlatformMatchId } from "./riot-match-id.ts";
import { MAX_BACKUP_MATCHES, MAX_HISTORY_MATCHES } from "./backup-limits.ts";
import type {
  Annotation,
  CoachSession,
  CoachingContext,
  Goal,
  JsonRecord,
  MatchDetail,
  MatchSummary,
  MatchTimeline,
  Player,
} from "./types.ts";
export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}
export const PLATFORMS: Record<string, string> = {
  euw1: "europe",
  eun1: "europe",
  tr1: "europe",
  ru: "europe",
  na1: "americas",
  br1: "americas",
  la1: "americas",
  la2: "americas",
  kr: "asia",
  jp1: "asia",
  oc1: "sea",
  ph2: "sea",
  sg2: "sea",
  th2: "sea",
  tw2: "sea",
  vn2: "sea",
};
export function record(value: unknown, label = "objeto"): JsonRecord {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new ValidationError(`Se esperaba ${label}.`);
  return value as JsonRecord;
}
export function finite(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
function ensureFinite(value: unknown, depth = 0): void {
  if (depth > 60)
    throw new ValidationError("El documento es demasiado profundo.");
  if (typeof value === "number" && !Number.isFinite(value))
    throw new ValidationError(
      "El documento contiene valores numéricos no finitos.",
    );
  if (Array.isArray(value)) for (const v of value) ensureFinite(v, depth + 1);
  else if (value && typeof value === "object")
    for (const v of Object.values(value)) ensureFinite(v, depth + 1);
}
export function validatePlayer(value: unknown): Player {
  const p = record(value, "player");
  if (
    p.previous_puuids !== undefined &&
    (!Array.isArray(p.previous_puuids) ||
      p.previous_puuids.length > 32 ||
      p.previous_puuids.some(
        (value) =>
          typeof value !== "string" || value.length < 4 || value.length > 256,
      ))
  )
    throw new ValidationError(
      "El historial de identificadores del jugador no es válido.",
    );
  if (
    typeof p.riot_id !== "string" ||
    !p.riot_id.includes("#") ||
    typeof p.puuid !== "string" ||
    p.puuid.length < 4 ||
    typeof p.platform !== "string" ||
    !PLATFORMS[p.platform]
  )
    throw new ValidationError(
      "El documento no identifica correctamente la cuenta y la plataforma.",
    );
  return {
    riot_id: p.riot_id,
    puuid: p.puuid,
    ...(Array.isArray(p.previous_puuids)
      ? { previous_puuids: p.previous_puuids as string[] }
      : {}),
    platform: p.platform,
    regional_routing: PLATFORMS[p.platform],
    game_name:
      typeof p.game_name === "string" ? p.game_name : p.riot_id.split("#")[0],
    tag_line:
      typeof p.tag_line === "string" ? p.tag_line : p.riot_id.split("#").at(-1),
  };
}
export function validateContext(
  value: unknown,
  player: Player,
): CoachingContext {
  ensureFinite(value);
  const c = record(value, "estado de coaching");
  const owner = record(c.player, "player");
  if (
    c.schema_version !== 1 ||
    owner.platform !== player.platform ||
    typeof owner.riot_id !== "string" ||
    owner.riot_id.toLocaleLowerCase() !== player.riot_id.toLocaleLowerCase()
  )
    throw new ValidationError(
      "El estado de coaching pertenece a otra cuenta o tiene una versión incompatible.",
    );
  const profile = record(c.player_profile, "perfil");
  if (
    profile.main_role != null &&
    !trainingRoleSchema.safeParse(profile.main_role).success
  )
    throw new ValidationError("Selecciona un rol de entrenamiento válido.");
  for (const name of [
    "active_goals",
    "hypotheses",
    "coaching_history",
    "player_feedback",
  ]) {
    const items = c[name];
    if (
      !Array.isArray(items) ||
      items.some((i) => typeof record(i).id !== "string")
    )
      throw new ValidationError(`La lista ${name} no es válida.`);
    if (new Set(items.map((i) => record(i).id)).size !== items.length)
      throw new ValidationError(`Hay identificadores duplicados en ${name}.`);
  }
  for (const g of c.active_goals as JsonRecord[]) {
    if (
      ((g.agreement !== undefined || g.personal_history !== undefined) &&
        !validPersonalGoal(g as unknown as Goal)) ||
      (g.outcome !== undefined && !validOutcomeGoal(g as unknown as Goal)) ||
      (g.evolution_definition !== undefined &&
        !reviewDefinitionSchema.safeParse(g.evolution_definition).success) ||
      (g.coach_assessment !== undefined &&
        !coachAssessmentSchema.safeParse(g.coach_assessment).success) ||
      (g.evolution_basis !== undefined && typeof g.evolution_basis !== "string")
    )
      throw new ValidationError(
        "La definición de evolución o su lectura no es válida.",
      );
    if (
      g.monitor_metrics !== undefined &&
      (!Array.isArray(g.monitor_metrics) ||
        g.monitor_metrics.length > 40 ||
        g.monitor_metrics.some(
          (metric) => typeof metric !== "string" || metric.length > 150,
        ))
    )
      throw new ValidationError(
        "Los indicadores del objetivo deben ser una lista de nombres válidos.",
      );
    if (
      g.skill !== undefined &&
      (typeof g.skill !== "string" || g.skill.length > 100)
    )
      throw new ValidationError(
        "La habilidad del objetivo no tiene un formato válido.",
      );
    if (
      !["active", "completed", "paused", "retired"].includes(
        String(g.status),
      ) ||
      typeof g.focus !== "string" ||
      !g.focus.trim()
    )
      throw new ValidationError(
        "El objetivo necesita un foco y un estado válidos.",
      );
    if (
      g.review_after_games != null &&
      (!Number.isInteger(g.review_after_games) ||
        Number(g.review_after_games) < 1)
    )
      throw new ValidationError(
        "El horizonte debe ser un número de partidas positivo.",
      );
    if (
      g.after_game_start_timestamp != null &&
      (finite(g.after_game_start_timestamp) === null ||
        Number(g.after_game_start_timestamp) < 0)
    )
      throw new ValidationError("La activación del objetivo no es válida.");
  }
  return c as unknown as CoachingContext;
}
export function defaultContext(
  player: Player,
  role: TrainingRole = "BOTTOM",
): CoachingContext {
  return {
    schema_version: 1,
    player: { riot_id: player.riot_id, platform: player.platform },
    player_profile: {
      target_rank: "",
      main_role: role,
      champion_pool: [],
      primary_champion: "",
    },
    active_goals: [],
    hypotheses: [],
    coaching_history: [],
    player_feedback: [],
  };
}
function validateTimeline(value: unknown, mid: string): MatchTimeline | null {
  if (value == null) return null;
  const t = record(value, "timeline");
  for (const key of [
    "events",
    "snapshots",
    "player_deaths",
    "review_sequences",
  ])
    if (!Array.isArray(t[key]))
      throw new ValidationError(`El timeline de ${mid} no contiene ${key}.`);
  record(t.data_quality, "calidad del timeline");
  record(t.derived, "métricas derivadas");
  record(t.checkpoints, "checkpoints");
  const events = t.events as JsonRecord[],
    samples = t.snapshots as JsonRecord[];
  const eventIds = new Set(events.map((e) => e.event_id)),
    sampleIds = new Set(samples.map((e) => e.snapshot_id));
  if (
    events.some(
      (e) =>
        typeof e.event_id !== "string" ||
        !e.event_id.startsWith(mid + ":event:") ||
        finite(e.timestamp_seconds) === null,
    ) ||
    samples.some(
      (s) =>
        typeof s.snapshot_id !== "string" ||
        !s.snapshot_id.startsWith(mid + ":snapshot:") ||
        finite(s.timestamp_seconds) === null,
    ) ||
    eventIds.size !== events.length ||
    sampleIds.size !== samples.length
  )
    throw new ValidationError(
      `La evidencia de ${mid} tiene identificadores inválidos o duplicados.`,
    );
  function refs(v: unknown) {
    if (Array.isArray(v)) {
      v.forEach(refs);
      return;
    }
    if (!v || typeof v !== "object") return;
    const object = v as JsonRecord;
    for (const key of Object.keys(object)) {
      const x = object[key];
      if (
        (key === "event_id" || key === "next_death_event_id") &&
        x != null &&
        !eventIds.has(x)
      )
        throw new ValidationError(`Evento no resuelto en ${mid}.`);
      if (key === "snapshot_id" && x != null && !sampleIds.has(x))
        throw new ValidationError(`Snapshot no resuelto en ${mid}.`);
      if (
        Array.isArray(x) &&
        (key.endsWith("event_ids") || key.includes("event_ids_")) &&
        x.some((id) => !eventIds.has(id))
      )
        throw new ValidationError(`Evento no resuelto en ${mid}.`);
      refs(x);
    }
  }
  refs(t);
  for (const death of t.player_deaths as JsonRecord[]) {
    const before = death.state_before as JsonRecord | null;
    const after = death.state_after as JsonRecord | null;
    if (
      before &&
      (!(Number(before.offset_seconds) < 0) ||
        !Number.isFinite(before.offset_seconds))
    )
      throw new ValidationError(
        `El estado anterior no precede a la muerte en ${mid}.`,
      );
    if (
      after &&
      (!(Number(after.offset_seconds) > 0) ||
        !Number.isFinite(after.offset_seconds))
    )
      throw new ValidationError(
        `El estado posterior no sigue a la muerte en ${mid}.`,
      );
  }
  return t as unknown as MatchTimeline;
}

function reconcileEventEvidence(
  timeline: MatchTimeline | null,
  match: PlayerScoreboard,
) {
  if (timeline?.data_quality.valid_for_event_metrics !== true) return timeline;
  const {
    deaths: events,
    deathsMatch,
    scoreboardMatches,
  } = playerEventReconciliation(timeline, match);
  const complete = timelineCoversMatch(timeline, match.game_duration_seconds);
  const reconciled =
    scoreboardMatches && !timelineReportsScoreboardMismatch(timeline);
  if (
    !complete ||
    !reconciled ||
    timeline.data_quality.timeline_match_id_matches === false
  )
    return {
      ...timeline,
      data_quality: {
        ...timeline.data_quality,
        valid_for_event_metrics: false,
        complete_time_coverage: complete,
        event_counts_match_scoreboard: reconciled,
        imported_player_deaths_reconciled: deathsMatch,
      },
    };

  events.sort((a, b) => a.timestamp_seconds - b.timestamp_seconds);
  const annotations = new Map(
    timeline.player_deaths.map((event) => [event.event_id, event]),
  );
  const deaths = events.map((event, index) => {
    const saved = annotations.get(event.event_id);
    const previous = events[index - 1];
    const gap = previous
      ? Math.round(
          (event.timestamp_seconds - previous.timestamp_seconds) * 1000,
        ) / 1000
      : null;
    return {
      ...(saved?.timestamp_seconds === event.timestamp_seconds ? saved : {}),
      ...event,
      seconds_since_previous_death: gap,
      short_death_interval_under_120s: gap !== null && gap < 120,
    };
  });
  return {
    ...timeline,
    player_deaths: deaths,
    derived: {
      ...timeline.derived,
      first_death_seconds: deaths[0]?.timestamp_seconds ?? null,
      deaths_before_or_at_14: deaths.filter(
        (event) => event.timestamp_seconds <= 840,
      ).length,
      deaths_after_14: deaths.filter((event) => event.timestamp_seconds > 840)
        .length,
      deaths_at_or_after_20: deaths.filter(
        (event) => event.timestamp_seconds >= 1200,
      ).length,
      short_death_intervals_under_120s: deaths.filter(
        (event) => event.short_death_interval_under_120s,
      ).length,
    },
  };
}

export function summarizeMatch(source: MatchDetail | JsonRecord): MatchSummary {
  const m = source as unknown as MatchDetail;
  const tl = m.timeline;
  const valid = tl?.data_quality?.valid_for_event_metrics === true;
  const metrics: Record<string, number | null> = {
    duration_minutes: finite(m.game_duration_minutes),
    cs_per_min: finite(m.cs_per_min),
    deaths: finite(m.deaths),
    damage_per_min: finite(m.damage_per_min),
    gold_per_min: finite(m.gold_per_min),
    turret_damage: finite(m.turret_damage),
    kill_participation_percent: finite(m.kill_participation_percent),
    final_gold_delta: finite(m.deltas_vs_lane_opponent?.gold),
    vision_score: finite(m.vision_score),
    wards_placed: finite(m.wards_placed),
    wards_killed: finite(m.wards_killed),
    control_wards: finite(m.control_wards),
  };
  for (const key of [
    "deaths_before_or_at_14",
    "deaths_after_14",
    "deaths_at_or_after_20",
    "short_death_intervals_under_120s",
  ])
    metrics[key] = valid ? finite(tl?.derived[key]) : null;
  const checkpoints: MatchSummary["checkpoint_deltas"] = {};
  const samples = new Map(tl?.snapshots?.map((s) => [s.snapshot_id, s]) || []);
  for (const minute of MATCH_CHECKPOINT_MINUTES) {
    const cp = tl?.checkpoints?.[minute];
    const sample = cp?.sample ? samples.get(cp.sample.snapshot_id) : null;
    const deltas = valid ? sample?.deltas_vs_lane_opponent : null;
    checkpoints[minute] = {
      gold: finite(deltas?.gold),
      cs: finite(deltas?.cs),
      xp: finite(deltas?.xp),
      offset_seconds: finite(cp?.sample?.offset_seconds),
      status: cp?.status || "timeline_unavailable",
    };
    for (const field of MATCH_CHECKPOINT_FIELDS)
      metrics[`${field}_delta_at_${minute}`] = checkpoints[minute][field];
  }
  const { timeline: _, ...rest } = m;
  return {
    ...rest,
    metrics,
    checkpoint_deltas: checkpoints,
    timeline_available: !!tl,
    timeline_valid_for_events: valid,
  } as MatchSummary;
}
export function normalizeMatch(value: unknown, player: Player): MatchDetail {
  ensureFinite(value);
  return normalizeValidatedMatch(value, player);
}
function normalizeValidatedMatch(value: unknown, player: Player): MatchDetail {
  const m = record(value, "partida");
  const id = m.match_id;
  if (!isPlatformMatchId(id, player.platform))
    throw new ValidationError("Hay un match_id inválido o de otra plataforma.");
  for (const key of [
    "kills",
    "deaths",
    "assists",
    "participant_id",
    "team_id",
    "game_duration_seconds",
  ])
    if (!Number.isInteger(m[key]) || Number(m[key]) < 0)
      throw new ValidationError(`Falta ${key} válido en ${id}.`);
  const start = m.game_start_timestamp ?? m.game_creation;
  if (!isMatchTimestamp(start))
    throw new ValidationError(`La fecha de inicio de ${id} no es válida.`);
  if (
    Number(m.game_duration_seconds) <= 0 ||
    typeof m.win !== "boolean" ||
    typeof m.champion !== "string" ||
    typeof m.role !== "string" ||
    ![100, 200].includes(Number(m.team_id)) ||
    Number(m.participant_id) < 1 ||
    Number(m.participant_id) > 10
  )
    throw new ValidationError(`La partida ${id} está incompleta.`);
  const timeline = reconcileEventEvidence(validateTimeline(m.timeline, id), {
    participant_id: Number(m.participant_id),
    kills: Number(m.kills),
    deaths: Number(m.deaths),
    assists: Number(m.assists),
    game_duration_seconds: Number(m.game_duration_seconds),
  });
  const quality = m.data_quality
    ? record(m.data_quality)
    : { eligible_for_coaching: true, exclusion_reasons: [] };
  if (
    !Array.isArray(quality.exclusion_reasons) ||
    typeof quality.eligible_for_coaching !== "boolean"
  )
    throw new ValidationError(`La elegibilidad de ${id} no es válida.`);
  const queueScope =
    m.queue_id == null
      ? "legacy_unknown"
      : m.queue_id === COACHING_QUEUE_ID
        ? "solo_duo"
        : "other";
  const exclusions = (quality.exclusion_reasons as unknown[]).filter(
    (reason): reason is string => typeof reason === "string",
  );
  const detail = {
    ...m,
    game_start_timestamp: start,
    game_duration_minutes: Number(m.game_duration_seconds) / 60,
    timeline,
    data_quality: {
      ...quality,
      queue_scope: queueScope,
      eligible_for_coaching:
        quality.eligible_for_coaching && queueScope !== "other",
      exclusion_reasons:
        queueScope === "other"
          ? [...new Set([...exclusions, "outside_coaching_queue"])]
          : exclusions,
    },
    patch:
      typeof m.patch === "string"
        ? m.patch
        : String(m.game_version || "")
            .split(".")
            .slice(0, 2)
            .join("."),
    items: Array.isArray(m.items) ? m.items : [],
  } as unknown as MatchDetail;
  return { ...detail, ...summarizeMatch(detail), timeline };
}

/** When a reimport or refresh loses evidence, carry it forward only for the same match and player. */
export function preserveMatchEvidence(
  previous: MatchDetail | null | undefined,
  incoming: MatchDetail,
): MatchDetail {
  const timeline = previous?.timeline;
  if (
    !previous ||
    !timeline ||
    incoming.timeline?.data_quality.valid_for_event_metrics === true ||
    (incoming.timeline &&
      timeline.data_quality.valid_for_event_metrics !== true) ||
    (
      [
        "match_id",
        "game_start_timestamp",
        "game_duration_seconds",
        "participant_id",
        "team_id",
        "role",
        "kills",
        "deaths",
        "assists",
      ] as const
    ).some((field) => previous[field] !== incoming[field])
  )
    return incoming;
  const retained = reconcileEventEvidence(timeline, incoming);
  if (
    incoming.timeline &&
    retained?.data_quality.valid_for_event_metrics !== true
  )
    return incoming;
  const normalization = previous.normalization_provenance;
  const timelineSource =
    previous.timeline_provenance ??
    (normalization &&
    typeof normalization === "object" &&
    typeof previous.extractor_version === "string"
      ? { ...normalization, extractor_version: previous.extractor_version }
      : normalization);
  const { timeline_provenance: _, ...current } = incoming;
  const merged = {
    ...current,
    timeline: retained,
    ...(timelineSource ? { timeline_provenance: timelineSource } : {}),
  };
  return { ...merged, ...summarizeMatch(merged), timeline: retained };
}
export interface ImportDocument {
  workspace?: Workspace;
  player: Player;
  matches: MatchDetail[];
  context?: CoachingContext;
  rank_history: JsonRecord[];
  static_data: Record<string, JsonRecord>;
  source: string;
  annotations: Annotation[];
  sessions: CoachSession[];
  chat?: ChatBackup;
}
export function validatePersonalReferences(
  context: CoachingContext | undefined,
  matches: ReadonlyMap<string, PracticeMatch>,
  notes: Annotation[],
  practiceKeys = new Set<string>(),
) {
  const goals = new Map(context?.active_goals.map((g) => [g.id, g]));
  for (const g of goals.values()) {
    for (const d of g.personal_history?.decisions ?? []) {
      if (
        d.evidence.some(
          (e) =>
            !inPracticePeriod(
              g,
              d.agreementId,
              matches.get(e.matchId),
              d.at,
              d.action === "resume",
            ),
        )
      )
        throw new ValidationError(
          "La partida de la revisión falta o queda fuera del acuerdo.",
        );
    }
  }
  for (const note of notes) {
    if (note.practice) {
      const key = practiceKey(note);
      if (practiceKeys.has(key))
        throw new ValidationError("Hay dos respuestas para la misma práctica.");
      practiceKeys.add(key);
    }
    if (
      note.practice &&
      (!inPracticePeriod(
        goals.get(note.goal_id ?? ""),
        note.practice.agreementId,
        matches.get(note.match_id),
      ) ||
        !acceptsPractice(goals.get(note.goal_id ?? ""), note))
    )
      throw new ValidationError(
        "El registro de práctica no pertenece a una versión del perfil.",
      );
  }
}
export function parseDocument(
  value: unknown,
  options: { segment?: boolean } = {},
): ImportDocument {
  ensureFinite(value);
  const input = record(value, "documento JSON");
  if (input.export_kind === "coaching_packet")
    throw new ValidationError(
      "Este archivo es un paquete compacto para el coach. Importa el JSON completo o el historial para acceder a todas las partidas.",
    );
  if (input.schema_version !== 3)
    throw new ValidationError(
      "Se requiere un export completo o historial de versión 3. Recalcula los archivos v2 con el analizador.",
    );
  const player = validatePlayer(input.player);
  let rows: unknown[];
  if (Array.isArray(input.matches)) rows = input.matches;
  else {
    const entries = Object.values(record(input.matches, "historial"));
    rows = entries.map((v) => record(v).data);
  }
  const maxMatches =
    input.export_kind === "full_analysis"
      ? MAX_BACKUP_MATCHES
      : MAX_HISTORY_MATCHES;
  if (rows.length > maxMatches)
    throw new ValidationError(
      `Importa como máximo ${maxMatches} partidas por archivo.`,
    );
  const unique = new Map<string, MatchDetail>();
  for (const row of rows) {
    // The full document already passed the finite-number and depth checks.
    const match = normalizeValidatedMatch(row, player);
    const previous = unique.get(match.match_id);
    unique.set(match.match_id, preserveMatchEvidence(previous, match));
  }
  const context = input.coaching_context
    ? validateContext(input.coaching_context, player)
    : undefined;
  const backupNotes = annotationRecordSchema
    .array()
    .safeParse(input.web_annotations || []);
  const backupSessions = sessionRecordSchema
    .array()
    .safeParse(input.web_sessions || []);
  if (!backupNotes.success || !backupSessions.success)
    throw new ValidationError(
      "Las notas o sesiones de la copia no tienen un formato válido.",
    );
  if (!options.segment)
    validatePersonalReferences(
      context,
      unique,
      backupNotes.data as Annotation[],
    );
  const chat =
    input.web_coaching === undefined
      ? undefined
      : chatBackupSchema.safeParse(input.web_coaching);
  if (chat && !chat.success)
    throw new ValidationError(
      "Las conversaciones de la copia no tienen un formato válido.",
    );
  const workspace =
    input.web_workspace === undefined
      ? undefined
      : workspaceSchema.safeParse(input.web_workspace);
  if (workspace && !workspace.success)
    throw new ValidationError(
      "Las preferencias de la copia no tienen un formato válido.",
    );
  return {
    player,
    matches: [...unique.values()],
    context,
    annotations: backupNotes.data as Annotation[],
    sessions: backupSessions.data as CoachSession[],
    ...(chat?.success ? { chat: chat.data } : {}),
    ...(workspace?.success ? { workspace: workspace.data } : {}),
    rank_history: Array.isArray(input.rank_history)
      ? input.rank_history.map((v) => record(v))
      : [],
    static_data: input.static_data
      ? (record(input.static_data) as Record<string, JsonRecord>)
      : {},
    source:
      typeof input.export_kind === "string"
        ? input.export_kind
        : "player_history",
  };
}
