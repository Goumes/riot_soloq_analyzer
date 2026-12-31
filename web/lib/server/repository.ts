import { acceptsPractice, practiceKey } from "../domain/personal-records.ts";
import {
  DEFAULT_PROFILE_ID,
  GLOBAL_PROFILE_ID,
  trainingRole,
  type TrainingRole,
} from "../domain/profiles.ts";
import {
  resolveImportIdentity,
  mergeImportContext,
  retainPublishedEvidence,
  resolveImportReferences,
} from "./profile-import.ts";
import { profileStatement } from "./profile-sql.ts";
import {
  workspaceSchema,
  type Workspace,
  type WorkspaceKey,
} from "../domain/workspace.ts";
import type {
  Annotation,
  CoachSession,
  CoachingContext,
  MatchDetail,
  MatchSummary,
  Player,
  RefreshJob,
  JsonRecord,
} from "../domain/types.ts";
import {
  defaultContext,
  summarizeMatch,
  ValidationError,
  type ImportDocument,
} from "../domain/importer.ts";
import { reviewAgreement } from "../domain/replay-review.ts";
import { assessmentSourceManifest, ChatRepository } from "./chat-repository.ts";
import { mergeRankHistory } from "../domain/rank.ts";
import {
  MAX_BACKUP_MATCHES,
  MAX_BACKUP_STATEMENTS,
} from "../domain/backup-limits.ts";
import { HttpError } from "./http.ts";
import {
  getPayloads,
  payloadWrites,
  type PayloadStore,
} from "./payload-store.ts";
import type { HistoryState } from "./history.ts";
export type StoredJob = RefreshJob & {
  ids: string[];
  cursor: number;
  player: Player;
  lease_until?: number;
  detail_retries?: number;
  renewed?: boolean;
};
export const INGESTION_ATTEMPTS = 3;
const LEASE_DURATION_MS = 120_000;
const now = () => new Date().toISOString();
type SummaryRow = {
  summary: string;
  review_status: string;
  payload_key: string;
};

function storedMatchSummary(row: SummaryRow): MatchSummary {
  return {
    ...JSON.parse(row.summary),
    review_status: row.review_status,
    evidence_version:
      row.payload_key.match(/\/([a-f0-9]{24})\.json$/)?.[1] ?? null,
  };
}
export function storedMatchDetail(detail: MatchDetail): MatchDetail {
  const { review_status: _, evidence_version: _version, ...evidence } = detail;
  return {
    ...evidence,
    ...summarizeMatch(evidence),
    timeline: evidence.timeline,
  };
}

function backupPageSize(rows: { bytes: number }[], byteLimit: number) {
  let total = 0;
  let count = 0;
  for (const row of rows) {
    total += row.bytes;
    if (total > byteLimit) break;
    count++;
  }
  if (!count && rows.length)
    throw new HttpError(413, "Un registro supera el tamaño de un segmento.");
  return count;
}

export class Repository {
  constructor(
    private db: D1Database,
    private bucket: PayloadStore,
    readonly profileId: string = DEFAULT_PROFILE_ID,
    private ownerId = "local",
  ) {}
  private query(sql: string, ...values: unknown[]) {
    return profileStatement(this.db, this.profileId, sql, ...values);
  }
  async ingestionRevision() {
    const row = await this.query(
      "SELECT ingestion_revision FROM profiles WHERE id=(SELECT profile_id FROM current_profile) AND owner_id=?",
      this.ownerId,
    ).first<{ ingestion_revision: number }>();
    if (!row) throw new HttpError(404, "El perfil ya no está disponible.");
    return row.ingestion_revision;
  }
  private async publishIngestion(
    revision: number,
    statements: D1PreparedStatement[],
    lease?: {
      id: string;
      until: number;
      now: number;
      useDatabaseClock: boolean;
    },
  ) {
    // A stale revision deliberately violates NOT NULL to roll back the entire
    // D1 batch, including payload parts and unrelated inserts from a backup.
    const leaseClock = lease?.useDatabaseClock
      ? "MAX(?, unixepoch('subsec')*1000)"
      : "?";
    const needsLease = lease
      ? `AND EXISTS (SELECT 1 FROM refresh_jobs WHERE profile_id=profiles.id AND id=? AND status='processing' AND lease_until>${leaseClock} AND lease_until=?)`
      : "";
    const guard = this.query(
      `INSERT INTO profiles(id,label,created_at,ingestion_revision)
       VALUES((SELECT profile_id FROM current_profile),'','',(
         SELECT ingestion_revision+1 FROM profiles
         WHERE id=(SELECT profile_id FROM current_profile) AND owner_id=? AND ingestion_revision=? ${needsLease}
       ))
       ON CONFLICT(id) DO UPDATE SET ingestion_revision=excluded.ingestion_revision`,
      this.ownerId,
      revision,
      ...(lease ? [lease.id, lease.now, lease.until] : []),
    );
    try {
      await this.db.batch([guard, ...statements]);
      return true;
    } catch (error) {
      if (
        error instanceof Error &&
        error.message.includes(
          "NOT NULL constraint failed: profiles.ingestion_revision",
        )
      )
        return false;
      throw error;
    }
  }
  private metaQuery(key: string, sql: string, ...values: unknown[]) {
    const shared = key === "riot_not_before";
    return profileStatement(
      this.db,
      shared ? GLOBAL_PROFILE_ID : this.profileId,
      sql,
      ...values,
    );
  }
  async meta<T>(key: string): Promise<T | null> {
    const row = await this.metaQuery(
      key,
      "SELECT value FROM app_meta WHERE app_meta.profile_id=(SELECT profile_id FROM current_profile) AND key=?",
      key,
    ).first<{ value: string }>();
    return row ? (JSON.parse(row.value) as T) : null;
  }
  async setMeta(key: string, value: unknown) {
    await this.metaWrite(key, value).run();
  }
  private metaWrite(key: string, value: unknown, timestamp = now()) {
    return this.metaQuery(
      key,
      "INSERT INTO app_meta(profile_id,key,value,updated_at) VALUES((SELECT profile_id FROM current_profile),?,?,?) ON CONFLICT(profile_id,key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at",
      key,
      JSON.stringify(value),
      timestamp,
    );
  }
  async extendRiotCooldown(notBefore: number) {
    await this.metaQuery(
      "riot_not_before",
      "INSERT INTO app_meta(profile_id,key,value,updated_at) VALUES((SELECT profile_id FROM current_profile),'riot_not_before',?,?) ON CONFLICT(profile_id,key) DO UPDATE SET value=CASE WHEN CAST(excluded.value AS REAL)>CAST(app_meta.value AS REAL) THEN excluded.value ELSE app_meta.value END,updated_at=excluded.updated_at",
      String(notBefore),
      now(),
    ).run();
  }
  async claimRankRequest(started: number, notBefore: number) {
    const result = await this.query(
      "INSERT INTO app_meta(profile_id,key,value,updated_at) VALUES((SELECT profile_id FROM current_profile),'rank_not_before',?,?) ON CONFLICT(profile_id,key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at WHERE CAST(app_meta.value AS REAL)<=?",
      String(notBefore),
      now(),
      started,
    ).run();
    return result.meta.changes > 0;
  }
  async releaseRankRequest(notBefore: number) {
    await this.query(
      "DELETE FROM app_meta WHERE app_meta.profile_id=(SELECT profile_id FROM current_profile) AND key='rank_not_before' AND value=?",
      String(notBefore),
    ).run();
  }
  async rankHistory(): Promise<JsonRecord[]> {
    const rows = (
      await this.query(
        "SELECT key,value FROM app_meta WHERE app_meta.profile_id=(SELECT profile_id FROM current_profile) AND (key='rank_history' OR key GLOB 'rank-snapshot:*') ORDER BY updated_at,key",
      ).all<{ key: string; value: string }>()
    ).results;
    const legacy = JSON.parse(
      rows.find((row) => row.key === "rank_history")?.value ?? "[]",
    );
    return mergeRankHistory(
      Array.isArray(legacy) ? legacy : [],
      rows
        .filter((row) => row.key !== "rank_history")
        .map((row) => JSON.parse(row.value) as JsonRecord),
    );
  }
  private async rankObservationStatement(observation: JsonRecord) {
    const value = JSON.stringify(observation);
    const hash = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(value),
    );
    const id = Array.from(new Uint8Array(hash), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    // Insert-only, profile-scoped rows prevent a concurrent refresh or import
    // from replacing history and keep each SQLite value small.
    return this.query(
      "INSERT INTO app_meta(profile_id,key,value,updated_at) VALUES((SELECT profile_id FROM current_profile),?,?,?) ON CONFLICT(profile_id,key) DO NOTHING",
      `rank-snapshot:${id}`,
      value,
      now(),
    );
  }
  async saveRankObservation(observation: JsonRecord) {
    await (await this.rankObservationStatement(observation)).run();
  }
  async player() {
    return this.meta<Player>("player");
  }
  async rebindPlayer(next: Player, fingerprint: string) {
    const duplicate = await this.db
      .prepare(
        "SELECT id FROM profiles WHERE owner_id=? AND puuid=? AND platform=? AND id<>?",
      )
      .bind(this.ownerId, next.puuid, next.platform, this.profileId)
      .first();
    if (duplicate)
      throw new ValidationError(
        "La cuenta ya está vinculada a otro entrenamiento. Selecciónalo para conservar la separación de datos.",
      );
    const timestamp = now();
    await this.db.batch([
      this.db
        .prepare("UPDATE profiles SET puuid=? WHERE id=? AND owner_id=?")
        .bind(next.puuid, this.profileId, this.ownerId),
      this.query(
        "INSERT INTO app_meta(profile_id,key,value,updated_at) VALUES((SELECT profile_id FROM current_profile),'player',?,?) ON CONFLICT(profile_id,key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at",
        JSON.stringify(next),
        timestamp,
      ),
      this.query(
        "INSERT INTO app_meta(profile_id,key,value,updated_at) VALUES((SELECT profile_id FROM current_profile),'riot_identity_key_hash',?,?) ON CONFLICT(profile_id,key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at",
        JSON.stringify(fingerprint),
        timestamp,
      ),
    ]);
  }
  async workspace(): Promise<Workspace> {
    const rows = await this.query(
      "SELECT key,value FROM app_meta WHERE app_meta.profile_id=(SELECT profile_id FROM current_profile) AND key LIKE 'workspace:%'",
    ).all<{ key: string; value: string }>();
    return workspaceSchema.parse(
      Object.fromEntries(
        rows.results.map((row) => [row.key.slice(10), JSON.parse(row.value)]),
      ),
    );
  }
  async saveWorkspace(key: WorkspaceKey, value: unknown) {
    await this.setMeta(`workspace:${key}`, value);
  }
  async context() {
    return this.meta<CoachingContext>("context");
  }
  async listMatches(): Promise<MatchSummary[]> {
    const rows = await this.query(
      "SELECT summary,review_status,payload_key FROM matches WHERE matches.profile_id=(SELECT profile_id FROM current_profile) ORDER BY start_time DESC,id DESC",
    ).all<SummaryRow>();
    return rows.results.map(storedMatchSummary);
  }
  // The replay clock is polled every second. Never load a full timeline to validate a tick.
  async replayMatch(id: string) {
    const row = await this.query(
      "SELECT summary,review_status,payload_key FROM matches WHERE matches.profile_id=(SELECT profile_id FROM current_profile) AND id=?",
      id,
    ).first<SummaryRow>();
    return row ? storedMatchSummary(row) : null;
  }
  async assessmentEvidence(role: string, goalIds: string[]) {
    const [matches, annotations, version] = await this.db.batch([
      this.query(
        `SELECT summary,review_status,payload_key FROM matches
        WHERE profile_id=(SELECT profile_id FROM current_profile) AND role=coalesce(nullif(?,''),role)`,
        role,
      ),
      this.query(
        `SELECT payload FROM annotations WHERE profile_id=(SELECT profile_id FROM current_profile)
        AND json_extract(payload,'$.goal_id') IN (SELECT value FROM json_each(?))`,
        JSON.stringify(goalIds),
      ),
      this.query(assessmentSourceManifest, role, JSON.stringify(goalIds)),
    ]);
    return {
      matches: (matches.results as SummaryRow[]).map(storedMatchSummary),
      notes: (annotations.results as { payload: string }[]).map(
        ({ payload }): Annotation => JSON.parse(payload),
      ),
      sources: {
        role,
        goalIds,
        manifest: (version.results[0] as { manifest: string }).manifest,
      },
    };
  }
  async match(
    id: string,
    options: { includeEvidenceVersion?: boolean } = {},
  ): Promise<MatchDetail | null> {
    const row = await this.query(
      "SELECT payload_key FROM matches WHERE matches.profile_id=(SELECT profile_id FROM current_profile) AND id=?",
      id,
    ).first<{ payload_key: string }>();
    if (!row) return null;
    const object = await this.bucket.get(row.payload_key);
    if (!object)
      throw new Error(
        "El detalle guardado no está disponible. Reimporta el archivo para recuperarlo.",
      );
    const detail = JSON.parse(await object.text()) as MatchDetail;
    return options.includeEvidenceVersion
      ? {
          ...detail,
          evidence_version:
            row.payload_key.match(/\/([a-f0-9]{24})\.json$/)?.[1] ?? null,
        }
      : detail;
  }
  private async existingMatchDetails(
    ids: Set<string>,
    recoverable: Set<string>,
  ) {
    const details = new Map<string, MatchDetail>();
    if (!ids.size) return details;
    const rows = await this.query(
      "SELECT id,payload_key FROM matches WHERE profile_id=(SELECT profile_id FROM current_profile) AND id IN (SELECT value FROM json_each(?))",
      JSON.stringify([...ids]),
    ).all<{ id: string; payload_key: string }>();
    const objects = await getPayloads(
      this.bucket,
      rows.results.map((row) => row.payload_key),
    );
    for (const [index, row] of rows.results.entries()) {
      const object = objects[index];
      if (!object) {
        if (recoverable.has(row.id)) continue;
        throw new Error(
          "El detalle guardado no está disponible. Reimporta el archivo para recuperarlo.",
        );
      }
      details.set(row.id, JSON.parse(await object.text()) as MatchDetail);
    }
    return details;
  }
  private async referencedEvents(ids: string[]) {
    const references = new Map<string, Set<string>>();
    if (!ids.length) return references;
    const rows = await this.query(
      "SELECT match_id,json_extract(payload,'$.event_id') AS event_id FROM annotations WHERE profile_id=(SELECT profile_id FROM current_profile) AND match_id IN (SELECT value FROM json_each(?)) AND json_type(payload,'$.event_id')='text'",
      JSON.stringify(ids),
    ).all<{ match_id: string; event_id: string }>();
    for (const { match_id, event_id } of rows.results) {
      const events = references.get(match_id) ?? new Set<string>();
      events.add(event_id);
      references.set(match_id, events);
    }
    return references;
  }

  async refreshMatchEvidence(incoming: MatchDetail) {
    const previous = await this.match(incoming.match_id);
    const references = previous
      ? (await this.referencedEvents([incoming.match_id])).get(
          incoming.match_id,
        )
      : undefined;
    return {
      previous,
      detail: retainPublishedEvidence(previous, incoming, references),
    };
  }
  async backupMatches() {
    const rows = await this.query(
      "SELECT payload_key,review_status FROM matches WHERE profile_id=(SELECT profile_id FROM current_profile) ORDER BY start_time DESC,id DESC LIMIT ?",
      MAX_BACKUP_MATCHES + 1,
    ).all<{ payload_key: string; review_status: string }>();
    if (rows.results.length > MAX_BACKUP_MATCHES)
      throw new HttpError(
        413,
        `El perfil supera las ${MAX_BACKUP_MATCHES} partidas que admite una copia completa.`,
      );
    return this.loadBackupMatches(rows.results);
  }
  async backupMatchPage(limit: number, offset: number, byteLimit: number) {
    const rows = await this.query(
      `SELECT payload_key,review_status,
        (SELECT coalesce(sum(length(bytes)),0) FROM payload_parts WHERE key=payload_key) AS bytes
        FROM matches WHERE profile_id=(SELECT profile_id FROM current_profile)
        ORDER BY start_time DESC,id DESC LIMIT ? OFFSET ?`,
      limit,
      offset,
    ).all<{ payload_key: string; review_status: string; bytes: number }>();
    const count = backupPageSize(rows.results, byteLimit);
    return this.loadBackupMatches(rows.results.slice(0, count));
  }
  async backupRecordPage(
    section: "annotations" | "sessions",
    limit: number,
    offset: number,
    byteLimit: number,
  ) {
    const table = section === "annotations" ? "annotations" : "coach_sessions";
    const ordered = `FROM ${table} WHERE profile_id=(SELECT profile_id FROM current_profile)
      ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?`;
    const sizes = await this.query(
      `SELECT length(CAST(payload AS BLOB)) AS bytes ${ordered}`,
      limit,
      offset,
    ).all<{ bytes: number }>();
    const count = backupPageSize(sizes.results, byteLimit);
    if (!count) return [];
    const rows = await this.query(
      `SELECT payload ${ordered}`,
      count,
      offset,
    ).all<{ payload: string }>();
    return rows.results.map(({ payload }) => JSON.parse(payload));
  }
  async checkBackupMetadataSize(
    section: "profile" | "rank",
    byteLimit: number,
  ) {
    const keyFilter =
      section === "profile"
        ? "key IN ('player','context','static_data') OR key GLOB 'workspace:*'"
        : "key='rank_history' OR key GLOB 'rank-snapshot:*'";
    const bytes = await this.query(
      `SELECT coalesce(sum(length(CAST(value AS BLOB))),0) AS bytes
        FROM app_meta WHERE profile_id=(SELECT profile_id FROM current_profile) AND (${keyFilter})`,
    ).first<number>("bytes");
    if (bytes !== null && bytes > byteLimit)
      throw new HttpError(
        413,
        section === "rank"
          ? "El historial de rango supera el presupuesto de lectura."
          : "Los metadatos de perfil superan el tamaño de un segmento.",
      );
  }
  private async loadBackupMatches(
    rows: { payload_key: string; review_status: string }[],
  ) {
    const objects = await getPayloads(
      this.bucket,
      rows.map((row) => row.payload_key),
    );
    return Promise.all(
      objects.map(async (object, index) => {
        if (!object)
          throw new ValidationError(
            "Falta el detalle de una partida. Reimpórtala antes de exportar.",
          );
        const detail: MatchDetail = JSON.parse(await object.text());
        return { ...detail, review_status: rows[index].review_status };
      }),
    );
  }
  async saveMatch(detail: MatchDetail) {
    await this.saveMatches([detail]);
  }
  private async preparePayload(detail: MatchDetail, reviewed = false) {
    detail = storedMatchDetail(detail);
    const payload = JSON.stringify(detail);
    const hash = Array.from(
      new Uint8Array(
        await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(payload),
        ),
      ),
      (v) => v.toString(16).padStart(2, "0"),
    )
      .join("")
      .slice(0, 24);
    const key = `profiles/${this.profileId}/matches/${detail.match_id}/${hash}.json`;
    const writes = await payloadWrites(this.bucket, key, payload);
    const summary = summarizeMatch(detail);
    return [
      ...writes,
      this.query(
        "INSERT INTO matches(profile_id,id,payload_key,summary,start_time,champion,role,patch,updated_at,review_status) VALUES((SELECT profile_id FROM current_profile),?,?,?,?,?,?,?,?,?) ON CONFLICT(profile_id,id) DO UPDATE SET payload_key=excluded.payload_key,summary=excluded.summary,start_time=excluded.start_time,champion=excluded.champion,role=excluded.role,patch=excluded.patch,updated_at=excluded.updated_at,review_status=CASE WHEN excluded.review_status='reviewed' THEN 'reviewed' ELSE matches.review_status END",
        detail.match_id,
        key,
        JSON.stringify(summary),
        detail.game_start_timestamp,
        detail.champion,
        detail.role,
        detail.patch,
        now(),
        reviewed ? "reviewed" : "pending",
      ),
    ];
  }
  async saveMatches(matches: MatchDetail[]) {
    let statements: D1PreparedStatement[] = [];
    for (const detail of matches) {
      statements.push(...(await this.preparePayload(detail)));
      if (statements.length >= 80) {
        await this.db.batch(statements);
        statements = [];
      }
    }
    if (statements.length) await this.db.batch(statements);
  }
  async importDocument(
    doc: ImportDocument,
    registration?: { label: string; role: TrainingRole },
  ) {
    if (registration) {
      const context =
        doc.context || defaultContext(doc.player, registration.role);
      doc = {
        ...doc,
        context: {
          ...context,
          player_profile: {
            ...context.player_profile,
            main_role: registration.role,
          },
        },
      };
    }
    for (let attempt = 0; attempt < INGESTION_ATTEMPTS; attempt++) {
      const revision = registration ? null : await this.ingestionRevision();
      try {
        const result = await this.prepareImport(doc, registration);
        if (revision === null) {
          await this.db.batch(result.statements);
          return result.counts;
        }
        if (await this.publishIngestion(revision, result.statements))
          return result.counts;
      } catch (error) {
        if (
          !(error instanceof ValidationError) ||
          revision === null ||
          (await this.ingestionRevision()) === revision
        )
          throw error;
      }
    }
    throw new HttpError(
      409,
      "El perfil cambió durante la importación. Vuelve a intentarlo.",
    );
  }
  private async importReferences(doc: ImportDocument) {
    const currentMatches = await this.listMatches();
    const known = new Map(currentMatches.map((m) => [m.match_id, m]));
    const incoming = new Map(doc.matches.map((m) => [m.match_id, m]));
    const notes = doc.annotations || [];
    const availableIds = new Set([...known.keys(), ...incoming.keys()]);
    const existingContext = await this.context();
    const contextForNotes = mergeImportContext(existingContext, doc);
    if (notes.some((n) => n.practice)) {
      const existing = await this.listAnnotations();
      const keys = new Map(
        existing.filter((n) => n.practice).map((n) => [practiceKey(n), n.id]),
      );
      const byId = new Map(existing.map((n) => [n.id, n]));
      for (const note of notes) {
        if (!note.practice) continue;
        const key = practiceKey(note);
        const duplicate = byId.get(note.id);
        if (
          (keys.has(key) && keys.get(key) !== note.id) ||
          (duplicate && practiceKey(duplicate) !== key)
        )
          throw new ValidationError(
            "La copia contiene una práctica que entra en conflicto con el perfil.",
          );
        keys.set(key, note.id);
      }
    }
    for (const note of notes) {
      if (
        note.practice &&
        !acceptsPractice(
          contextForNotes?.active_goals.find((g) => g.id === note.goal_id),
          note,
        )
      )
        throw new ValidationError(
          "La versión del ejercicio no coincide con el perfil.",
        );
    }
    const goalIds = new Set(
      contextForNotes?.active_goals.map((g) => g.id) || [],
    );
    for (const thread of doc.chat?.threads ?? []) {
      const point = thread.review;
      if (!point) continue;
      const match = incoming.get(point.match_id) ?? known.get(point.match_id);
      if (
        !match ||
        point.seconds > match.game_duration_seconds ||
        (point.exercise &&
          !reviewAgreement(contextForNotes?.active_goals ?? [], point))
      )
        throw new ValidationError(
          "La jugada no coincide con la partida o el ejercicio.",
        );
    }
    const previousIds = new Set<string>();
    const recoverable = new Set<string>();
    for (const match of doc.matches) {
      const previous = known.get(match.match_id);
      if (!previous) continue;
      if (
        previous.timeline_available !== false ||
        previous.timeline_valid_for_events !== false ||
        (previous.data_quality.eligible_for_coaching &&
          !match.data_quality.eligible_for_coaching)
      )
        previousIds.add(match.match_id);
      if (match.timeline_valid_for_events === true)
        recoverable.add(match.match_id);
    }
    for (const note of notes)
      if (
        note.event_id &&
        known.has(note.match_id) &&
        !incoming.has(note.match_id)
      )
        previousIds.add(note.match_id);
    const [previousDetails, references] = await Promise.all([
      this.existingMatchDetails(previousIds, recoverable),
      this.referencedEvents([...incoming.keys()].filter((id) => known.has(id))),
    ]);
    const { matches, reviewedIds } = resolveImportReferences(
      doc,
      incoming,
      previousDetails,
      references,
      availableIds,
      goalIds,
    );
    return {
      matches,
      reviewedIds,
      existingContext,
      contextForNotes,
      availableIds,
      goalIds,
      counts: {
        imported: doc.matches.filter((m) => !known.has(m.match_id)).length,
        updated: doc.matches.filter((m) => known.has(m.match_id)).length,
        excluded: [...matches.values()].filter(
          (m) => !m.data_quality.eligible_for_coaching,
        ).length,
      },
    };
  }
  private async prepareProfileWrites(
    doc: ImportDocument,
    references: Awaited<ReturnType<Repository["importReferences"]>>,
    registration?: { label: string; role: TrainingRole },
  ) {
    const { matches, reviewedIds, existingContext, contextForNotes } =
      references;
    const notes = doc.annotations || [];
    const sessions = doc.sessions || [];
    const fullBackup = doc.source === "full_analysis";
    const statements: D1PreparedStatement[] = [];
    if (registration)
      statements.push(
        this.db
          .prepare(
            "INSERT INTO profiles(id,label,role,puuid,platform,created_at,owner_id) VALUES(?,?,?,?,?,?,?)",
          )
          .bind(
            this.profileId,
            registration.label,
            registration.role,
            doc.player.puuid,
            doc.player.platform,
            now(),
            this.ownerId,
          ),
      );
    else
      statements.push(
        this.db
          .prepare(
            "UPDATE profiles SET label=CASE WHEN puuid IS NULL THEN ? ELSE label END,puuid=?,platform=?,role=? WHERE id=? AND owner_id=?",
          )
          .bind(
            doc.player.riot_id,
            doc.player.puuid,
            doc.player.platform,
            trainingRole(contextForNotes),
            this.profileId,
            this.ownerId,
          ),
      );
    for (const match of doc.matches) {
      statements.push(
        ...(await this.preparePayload(
          matches.get(match.match_id)!,
          (fullBackup && match.review_status === "reviewed") ||
            reviewedIds.has(match.match_id),
        )),
      );
    }
    const meta = (key: string, value: unknown) => this.metaWrite(key, value);
    statements.push(meta("player", doc.player), meta("updated_at", now()));
    if (doc.workspace) {
      const current = await this.workspace();
      for (const [key, value] of Object.entries(doc.workspace))
        if (
          key === "coach.contexts" ||
          key === "coach.pending" ||
          key === "coach.guides" ||
          key === "coach.replayDrafts" ||
          key === "coach.replayModes"
        ) {
          statements.push(
            meta(`workspace:${key}`, {
              ...doc.workspace[key],
              ...current[key],
            }),
          );
        } else if (!(key in current))
          statements.push(meta(`workspace:${key}`, value));
    }
    const currentContext = contextForNotes || null;
    if (!existingContext)
      statements.push(
        meta("context", doc.context || defaultContext(doc.player)),
      );
    else if (
      currentContext &&
      (notes.length ||
        sessions.length ||
        doc.chat?.threads.length ||
        (fullBackup &&
          (currentContext.active_goals !== existingContext.active_goals ||
            currentContext.hypotheses !== existingContext.hypotheses ||
            currentContext.coaching_history !==
              existingContext.coaching_history ||
            currentContext.player_feedback !==
              existingContext.player_feedback)) ||
        currentContext.player.riot_id !== doc.player.riot_id)
    )
      statements.push(
        meta("context", {
          ...currentContext,
          player: { ...currentContext.player, riot_id: doc.player.riot_id },
        }),
      );
    for (const observation of mergeRankHistory([], doc.rank_history))
      statements.push(await this.rankObservationStatement(observation));
    const catalogs =
      (await this.meta<Record<string, JsonRecord>>("static_data")) || {};
    statements.push(meta("static_data", { ...catalogs, ...doc.static_data }));
    for (const note of notes)
      statements.push(
        this.query(
          "INSERT INTO annotations(profile_id,id,match_id,payload,created_at,updated_at) VALUES((SELECT profile_id FROM current_profile),?,?,?,?,?) ON CONFLICT(profile_id,id) DO NOTHING",
          note.id,
          note.match_id,
          JSON.stringify(note),
          note.created_at,
          note.updated_at,
        ),
      );
    for (const session of sessions)
      statements.push(
        this.query(
          "INSERT INTO coach_sessions(profile_id,id,payload,created_at) VALUES((SELECT profile_id FROM current_profile),?,?,?) ON CONFLICT(profile_id,id) DO NOTHING",
          session.id,
          JSON.stringify(session),
          session.created_at,
        ),
      );
    return statements;
  }
  private async prepareImport(
    doc: ImportDocument,
    registration?: { label: string; role: TrainingRole },
  ) {
    const existing = await this.player();
    doc = resolveImportIdentity(doc, existing);
    const duplicate = await this.db
      .prepare(
        "SELECT p.id FROM profiles p WHERE p.owner_id=? AND p.platform=? AND p.id<>? AND (p.puuid=? OR EXISTS (SELECT 1 FROM app_meta m,json_each(m.value,'$.previous_puuids') a WHERE m.profile_id=p.id AND m.key='player' AND a.value=?))",
      )
      .bind(
        this.ownerId,
        doc.player.platform,
        this.profileId,
        doc.player.puuid,
        doc.player.puuid,
      )
      .first();
    if (duplicate)
      throw new ValidationError(
        "Esta cuenta ya tiene un perfil. Selecciónalo en el selector de cuentas.",
      );
    const references = await this.importReferences(doc);
    const { availableIds, goalIds, counts } = references;
    const statements = await this.prepareProfileWrites(
      doc,
      references,
      registration,
    );
    if (doc.chat)
      statements.push(
        ...(await new ChatRepository(
          this.db,
          this.bucket,
          this.profileId,
        ).prepareImport(doc.chat, availableIds, goalIds)),
      );
    // Keep the atomic D1 batch within the application's statement budget.
    if (statements.length > MAX_BACKUP_STATEMENTS)
      throw new ValidationError(
        "La copia contiene demasiados registros. Divide la importación en varios archivos.",
      );
    return {
      statements,
      counts,
    };
  }
  async saveContextRecord(
    context: CoachingContext,
    label?: string,
    expected?: CoachingContext | null,
    assessmentSources?: Awaited<
      ReturnType<Repository["assessmentEvidence"]>
    >["sources"],
  ) {
    const previous = expected === undefined ? await this.context() : expected;
    await new ChatRepository(this.db, this.bucket, this.profileId).applyGoals(
      [],
      previous,
      context,
      { profile: { role: trainingRole(context), label }, assessmentSources },
    );
  }
  async listAnnotations(): Promise<Annotation[]> {
    return (
      await this.query(
        "SELECT payload FROM annotations WHERE annotations.profile_id=(SELECT profile_id FROM current_profile) ORDER BY created_at DESC",
      ).all<{ payload: string }>()
    ).results.map((r) => JSON.parse(r.payload));
  }
  async annotation(id: string): Promise<Annotation | null> {
    const row = await this.query(
      "SELECT payload FROM annotations WHERE annotations.profile_id=(SELECT profile_id FROM current_profile) AND id=?",
      id,
    ).first<{ payload: string }>();
    return row ? JSON.parse(row.payload) : null;
  }
  async savePractice(
    note: Annotation,
    context: CoachingContext,
    previous?: Annotation,
  ) {
    const guard = this.query(
      `SELECT CASE WHEN
      (SELECT value FROM app_meta WHERE profile_id=(SELECT profile_id FROM current_profile) AND key='context') IS ?
      AND (SELECT payload FROM annotations WHERE profile_id=(SELECT profile_id FROM current_profile) AND match_id=?
        AND json_extract(payload,'$.goal_id')=? AND json_extract(payload,'$.practice.agreementId')=?) IS ?
      AND NOT EXISTS(SELECT 1 FROM annotations WHERE profile_id=(SELECT profile_id FROM current_profile) AND json_extract(payload,'$.practice.request')=?)
      THEN 1 ELSE json('') END`,
      JSON.stringify(context),
      note.match_id,
      note.goal_id,
      note.practice!.agreementId,
      previous ? JSON.stringify(previous) : null,
      note.practice!.request,
    );
    try {
      await this.db.batch([
        guard,
        this.query(
          "INSERT INTO annotations(profile_id,id,match_id,payload,created_at,updated_at) VALUES((SELECT profile_id FROM current_profile),?,?,?,?,?) ON CONFLICT(profile_id,id) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at",
          note.id,
          note.match_id,
          JSON.stringify(note),
          note.created_at,
          note.updated_at,
        ),
      ]);
    } catch (error) {
      if (error instanceof Error && error.message.includes("malformed JSON"))
        throw new HttpError(
          409,
          "La respuesta o el acuerdo han cambiado. Recarga el ejercicio.",
        );
      throw error;
    }
  }
  async saveAnnotation(note: Annotation) {
    const statement = this.query(
      "INSERT INTO annotations(profile_id,id,match_id,payload,created_at,updated_at) VALUES((SELECT profile_id FROM current_profile),?,?,?,?,?) ON CONFLICT(profile_id,id) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at",
      note.id,
      note.match_id,
      JSON.stringify(note),
      note.created_at,
      note.updated_at,
    );
    const statements = [statement];
    if (note.kind === "review")
      statements.push(
        this.query(
          "UPDATE matches SET review_status=? WHERE matches.profile_id=(SELECT profile_id FROM current_profile) AND id=?",
          "reviewed",
          note.match_id,
        ),
      );
    if (!note.event_id) {
      await this.db.batch(statements);
      return;
    }
    for (let attempt = 0; attempt < INGESTION_ATTEMPTS; attempt++) {
      const revision = await this.ingestionRevision();
      const match = await this.match(note.match_id);
      if (
        !match?.timeline?.events.some(
          (event) => event.event_id === note.event_id,
        )
      )
        throw new ValidationError("El evento no pertenece a la partida.");
      if (await this.publishIngestion(revision, statements)) return;
    }
    throw new HttpError(
      409,
      "La partida cambió durante la revisión. Vuelve a intentarlo.",
    );
  }
  async deleteAnnotation(id: string) {
    await this.query(
      "DELETE FROM annotations WHERE annotations.profile_id=(SELECT profile_id FROM current_profile) AND id=?",
      id,
    ).run();
  }
  async listSessions(): Promise<CoachSession[]> {
    return (
      await this.query(
        "SELECT payload FROM coach_sessions WHERE coach_sessions.profile_id=(SELECT profile_id FROM current_profile) ORDER BY created_at DESC",
      ).all<{ payload: string }>()
    ).results.map((r) => JSON.parse(r.payload));
  }
  async saveSession(s: CoachSession) {
    await this.query(
      "INSERT INTO coach_sessions(profile_id,id,payload,created_at) VALUES((SELECT profile_id FROM current_profile),?,?,?)",
      s.id,
      JSON.stringify(s),
      s.created_at,
    ).run();
  }
  async activeJob(): Promise<StoredJob | null> {
    const r = await this.query(
      "SELECT payload,status,lease_until FROM refresh_jobs WHERE refresh_jobs.profile_id=(SELECT profile_id FROM current_profile) AND status IN ('pending','processing') ORDER BY updated_at DESC LIMIT 1",
    ).first<{ payload: string; status: string; lease_until: number }>();
    return r
      ? {
          ...JSON.parse(r.payload),
          status: r.status,
          ...(r.lease_until && { lease_until: r.lease_until }),
        }
      : null;
  }
  async job(id: string): Promise<StoredJob | null> {
    const r = await this.query(
      "SELECT payload,status FROM refresh_jobs WHERE refresh_jobs.profile_id=(SELECT profile_id FROM current_profile) AND id=?",
      id,
    ).first<{ payload: string; status: string }>();
    return r ? { ...JSON.parse(r.payload), status: r.status } : null;
  }
  async createJob(job: StoredJob) {
    await this.insertJob(job).run();
    return (await this.activeJob()) || job;
  }
  private insertJob(job: StoredJob) {
    return this.query(
      "INSERT INTO refresh_jobs(profile_id,id,status,payload,updated_at,lease_until) SELECT (SELECT profile_id FROM current_profile),?,?,?,?,0 WHERE NOT EXISTS (SELECT 1 FROM refresh_jobs WHERE refresh_jobs.profile_id=(SELECT profile_id FROM current_profile) AND status IN ('pending','processing'))",
      job.id,
      job.status,
      JSON.stringify(job),
      job.updated_at,
    );
  }
  private completionWrites(job: StoredJob) {
    if (job.status !== "completed") return [];
    return [
      this.metaWrite("updated_at", job.updated_at, job.updated_at),
      ...(job.coverage
        ? [this.metaWrite("refresh_coverage", job.coverage, job.updated_at)]
        : []),
    ];
  }
  async publishRefreshJob(
    job: StoredJob,
    revision: number,
    history?: HistoryState,
    active?: StoredJob | null,
    time = Date.now(),
  ) {
    return this.publishIngestion(revision, [
      ...(active
        ? [
            this.query(
              "UPDATE refresh_jobs SET status='failed' WHERE profile_id=(SELECT profile_id FROM current_profile) AND id=? AND lease_until<=?",
              active.id,
              time,
            ),
            this.query(
              "UPDATE profiles SET ingestion_revision=NULL WHERE id=(SELECT profile_id FROM current_profile) AND EXISTS (SELECT 1 FROM refresh_jobs WHERE profile_id=profiles.id AND status IN ('pending','processing'))",
            ),
          ]
        : []),
      ...(history
        ? [this.metaWrite("history_v1", history, job.updated_at)]
        : []),
      ...(job.status === "pending" ? [this.insertJob(job)] : []),
      ...this.completionWrites(job),
    ]);
  }
  async publishRefreshResult(
    revision: number,
    job: StoredJob,
    lease: number,
    clock: () => number,
    detail?: MatchDetail,
    history?: HistoryState,
  ) {
    const writes = detail ? await this.preparePayload(detail) : [];
    const time = clock();
    job.updated_at = new Date(time).toISOString();
    return this.publishIngestion(
      revision,
      [
        ...writes,
        this.writeJob(job, time, lease),
        ...(history
          ? [this.metaWrite("history_v1", history, job.updated_at)]
          : []),
        ...this.completionWrites(job),
      ],
      {
        id: job.id,
        until: lease,
        now: time,
        useDatabaseClock: clock === Date.now,
      },
    );
  }
  async acquireLease(id: string, time = Date.now()): Promise<number | false> {
    const lease = time + LEASE_DURATION_MS;
    const r = await this.query(
      "UPDATE refresh_jobs SET status='processing',lease_until=? WHERE refresh_jobs.profile_id=(SELECT profile_id FROM current_profile) AND id=? AND status IN ('pending','processing') AND lease_until<=?",
      lease,
      id,
      time,
    ).run();
    return r.meta.changes > 0 ? lease : false;
  }
  async leaseJob(id: string) {
    return (await this.acquireLease(id)) !== false;
  }
  private writeJob(job: StoredJob, time: number, expectedLease?: number) {
    const ownership =
      expectedLease === undefined
        ? ""
        : "AND status='processing' AND lease_until=? AND lease_until>?";
    return this.query(
      `UPDATE refresh_jobs SET status=?,payload=?,updated_at=?,lease_until=? WHERE refresh_jobs.profile_id=(SELECT profile_id FROM current_profile) AND id=? ${ownership}`,
      job.status,
      JSON.stringify(job),
      job.updated_at,
      job.status === "processing" ? (expectedLease ?? 0) : 0,
      job.id,
      ...(expectedLease === undefined ? [] : [expectedLease, time]),
    );
  }
  async saveJob(job: StoredJob, expectedLease?: number, time = Date.now()) {
    job.updated_at = new Date(time).toISOString();
    const result = await this.writeJob(job, time, expectedLease).run();
    return result.meta.changes > 0;
  }
}
