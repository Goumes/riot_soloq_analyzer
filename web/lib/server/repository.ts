import {
  DEFAULT_PROFILE_ID,
  GLOBAL_PROFILE_ID,
  trainingRole,
  type TrainingRole,
} from "../domain/profiles.ts";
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
  preserveMatchEvidence,
  summarizeMatch,
  ValidationError,
  type ImportDocument,
} from "../domain/importer.ts";
import { ChatRepository } from "./chat-repository.ts";
import { mergeRankHistory } from "../domain/rank.ts";
export type StoredJob = RefreshJob & {
  ids: string[];
  cursor: number;
  player: Player;
  lease_until?: number;
};
const now = () => new Date().toISOString();
export class Repository {
  constructor(
    private db: D1Database,
    private bucket: R2Bucket,
    readonly profileId: string = DEFAULT_PROFILE_ID,
  ) {}
  private query(sql: string, ...values: unknown[]) {
    return profileStatement(this.db, this.profileId, sql, ...values);
  }
  private metaQuery(key: string, sql: string, ...values: unknown[]) {
    const shared = [
      "riot_not_before",
      "static_data",
      "selected_profile",
    ].includes(key);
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
    await this.metaQuery(
      key,
      "INSERT INTO app_meta(profile_id,key,value,updated_at) VALUES((SELECT profile_id FROM current_profile),?,?,?) ON CONFLICT(profile_id,key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at",
      key,
      JSON.stringify(value),
      now(),
    ).run();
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
      .prepare("SELECT id FROM profiles WHERE puuid=? AND platform=? AND id<>?")
      .bind(next.puuid, next.platform, this.profileId)
      .first();
    if (duplicate)
      throw new ValidationError(
        "La cuenta ya está vinculada a otro entrenamiento. Selecciónalo para conservar la separación de datos.",
      );
    const timestamp = now();
    await this.db.batch([
      this.db
        .prepare("UPDATE profiles SET puuid=? WHERE id=?")
        .bind(next.puuid, this.profileId),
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
    ).all<{ summary: string; review_status: string; payload_key: string }>();
    return rows.results.map((row) => ({
      ...JSON.parse(row.summary),
      review_status: row.review_status,
      evidence_version:
        row.payload_key.match(/\/([a-f0-9]{24})\.json$/)?.[1] ?? null,
    }));
  }
  async match(id: string): Promise<MatchDetail | null> {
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
    return JSON.parse(await object.text()) as MatchDetail;
  }
  async saveMatch(detail: MatchDetail) {
    await this.saveMatches([detail]);
  }
  private async preparePayload(detail: MatchDetail) {
    detail = {
      ...detail,
      ...summarizeMatch(detail),
      timeline: detail.timeline,
    };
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
    await this.bucket.put(key, payload, {
      httpMetadata: { contentType: "application/json" },
    });
    const summary = summarizeMatch(detail);
    return this.query(
      "INSERT INTO matches(profile_id,id,payload_key,summary,start_time,champion,role,patch,updated_at) VALUES((SELECT profile_id FROM current_profile),?,?,?,?,?,?,?,?) ON CONFLICT(profile_id,id) DO UPDATE SET payload_key=excluded.payload_key,summary=excluded.summary,start_time=excluded.start_time,champion=excluded.champion,role=excluded.role,patch=excluded.patch,updated_at=excluded.updated_at",
      detail.match_id,
      key,
      JSON.stringify(summary),
      detail.game_start_timestamp,
      detail.champion,
      detail.role,
      detail.patch,
      now(),
    );
  }
  async saveMatches(matches: MatchDetail[]) {
    const statements = [];
    for (const detail of matches)
      statements.push(await this.preparePayload(detail));
    for (let i = 0; i < statements.length; i += 80)
      await this.db.batch(statements.slice(i, i + 80));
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
    const existing = await this.player();
    if (
      existing?.platform === doc.player.platform &&
      existing.previous_puuids?.includes(doc.player.puuid)
    )
      doc = {
        ...doc,
        player: {
          ...doc.player,
          puuid: existing.puuid,
          previous_puuids: existing.previous_puuids,
        },
      };
    else if (
      existing?.puuid === doc.player.puuid &&
      existing.previous_puuids?.length
    )
      doc = {
        ...doc,
        player: {
          ...doc.player,
          previous_puuids: [
            ...new Set([
              ...existing.previous_puuids,
              ...(doc.player.previous_puuids || []),
            ]),
          ].slice(-32),
        },
      };
    if (
      existing &&
      (existing.puuid !== doc.player.puuid ||
        existing.platform !== doc.player.platform)
    )
      throw new ValidationError(
        "Este perfil ya pertenece a otra cuenta. Añade o selecciona su perfil para importar sin mezclar jugadores.",
      );
    const duplicate = await this.db
      .prepare(
        "SELECT p.id FROM profiles p WHERE p.platform=? AND p.id<>? AND (p.puuid=? OR EXISTS (SELECT 1 FROM app_meta m,json_each(m.value,'$.previous_puuids') a WHERE m.profile_id=p.id AND m.key='player' AND a.value=?))",
      )
      .bind(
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
    const currentMatches = await this.listMatches();
    const known = new Set(currentMatches.map((m) => m.match_id));
    const notes = doc.annotations || [];
    const sessions = doc.sessions || [];
    const availableIds = new Set([
      ...known,
      ...doc.matches.map((m) => m.match_id),
    ]);
    const existingContext = await this.context();
    const backupContext = doc.context;
    const contextForNotes =
      existingContext && backupContext
        ? {
            ...existingContext,
            active_goals: [
              ...existingContext.active_goals,
              ...backupContext.active_goals.filter(
                (g) =>
                  !existingContext.active_goals.some((old) => old.id === g.id),
              ),
            ],
          }
        : existingContext || backupContext;
    const goalIds = new Set(
      contextForNotes?.active_goals.map((g) => g.id) || [],
    );
    for (const note of notes) {
      if (
        !availableIds.has(note.match_id) ||
        (note.goal_id && !goalIds.has(note.goal_id))
      )
        throw new ValidationError(
          "Una nota de la copia referencia una partida u objetivo inexistente.",
        );
      const detail =
        doc.matches.find((m) => m.match_id === note.match_id) ||
        (await this.match(note.match_id));
      if (
        note.event_id &&
        !detail?.timeline?.events.some((e) => e.event_id === note.event_id)
      )
        throw new ValidationError("Una nota referencia un evento inexistente.");
    }
    for (const session of sessions)
      if (
        session.match_ids.some((mid) => !availableIds.has(mid)) ||
        session.goal_ids.some((gid) => !goalIds.has(gid))
      )
        throw new ValidationError(
          "Una sesión referencia partidas u objetivos inexistentes.",
        );
    const statements: D1PreparedStatement[] = [];
    if (registration)
      statements.push(
        this.db
          .prepare(
            "INSERT INTO profiles(id,label,role,puuid,platform,created_at) VALUES(?,?,?,?,?,?)",
          )
          .bind(
            this.profileId,
            registration.label,
            registration.role,
            doc.player.puuid,
            doc.player.platform,
            now(),
          ),
      );
    else
      statements.push(
        this.db
          .prepare(
            "UPDATE profiles SET label=CASE WHEN puuid IS NULL THEN ? ELSE label END,puuid=?,platform=?,role=? WHERE id=?",
          )
          .bind(
            doc.player.riot_id,
            doc.player.puuid,
            doc.player.platform,
            trainingRole(contextForNotes),
            this.profileId,
          ),
      );
    for (const match of doc.matches) {
      const previous =
        known.has(match.match_id) &&
        !match.timeline?.data_quality.valid_for_event_metrics
          ? await this.match(match.match_id)
          : null;
      statements.push(
        await this.preparePayload(preserveMatchEvidence(previous, match)),
      );
    }
    const meta = (key: string, v: unknown) =>
      this.metaQuery(
        key,
        "INSERT INTO app_meta(profile_id,key,value,updated_at) VALUES((SELECT profile_id FROM current_profile),?,?,?) ON CONFLICT(profile_id,key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at",
        key,
        JSON.stringify(v),
        now(),
      );
    statements.push(meta("player", doc.player), meta("updated_at", now()));
    if (doc.workspace) {
      const current = await this.workspace();
      for (const [key, value] of Object.entries(doc.workspace))
        if (!(key in current)) statements.push(meta(`workspace:${key}`, value));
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
    if (doc.chat)
      statements.push(
        ...(await new ChatRepository(
          this.db,
          this.bucket,
          this.profileId,
        ).prepareImport(doc.chat, availableIds, goalIds)),
      );
    // D1 batch is atomic. Limit import transaction to remain below its statement ceiling.
    if (statements.length > 5000)
      throw new ValidationError(
        "La copia contiene demasiados registros. Divide la importación en varios archivos.",
      );
    await this.db.batch(statements);
    return {
      imported: doc.matches.filter((m) => !known.has(m.match_id)).length,
      updated: doc.matches.filter((m) => known.has(m.match_id)).length,
      excluded: doc.matches.filter((m) => !m.data_quality.eligible_for_coaching)
        .length,
    };
  }
  async saveContextRecord(context: CoachingContext, label?: string) {
    const previous = await this.context();
    const timestamp = now();
    const revisions =
      (await this.meta<JsonRecord[]>("context_revisions")) || [];
    if (previous) {
      const id = crypto.randomUUID();
      const payloadKey = `profiles/${this.profileId}/context/${id}.json`;
      await this.bucket.put(payloadKey, JSON.stringify(previous), {
        httpMetadata: { contentType: "application/json" },
      });
      revisions.push({ id, changed_at: timestamp, payload_key: payloadKey });
    }
    await this.db.batch([
      this.db
        .prepare(
          "UPDATE profiles SET role=?,label=COALESCE(?,label) WHERE id=?",
        )
        .bind(trainingRole(context), label ?? null, this.profileId),
      this.query(
        "INSERT INTO app_meta(profile_id,key,value,updated_at) VALUES((SELECT profile_id FROM current_profile),?,?,?) ON CONFLICT(profile_id,key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at",
        "context",
        JSON.stringify(context),
        timestamp,
      ),
      this.query(
        "INSERT INTO app_meta(profile_id,key,value,updated_at) VALUES((SELECT profile_id FROM current_profile),?,?,?) ON CONFLICT(profile_id,key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at",
        "context_revisions",
        JSON.stringify(revisions.slice(-200)),
        timestamp,
      ),
    ]);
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
  async saveAnnotation(note: Annotation) {
    await this.query(
      "INSERT INTO annotations(profile_id,id,match_id,payload,created_at,updated_at) VALUES((SELECT profile_id FROM current_profile),?,?,?,?,?) ON CONFLICT(profile_id,id) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at",
      note.id,
      note.match_id,
      JSON.stringify(note),
      note.created_at,
      note.updated_at,
    ).run();
    if (note.kind === "review")
      await this.query(
        "UPDATE matches SET review_status=? WHERE matches.profile_id=(SELECT profile_id FROM current_profile) AND id=?",
        "reviewed",
        note.match_id,
      ).run();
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
      "SELECT payload,status FROM refresh_jobs WHERE refresh_jobs.profile_id=(SELECT profile_id FROM current_profile) AND status IN ('pending','processing') ORDER BY updated_at DESC LIMIT 1",
    ).first<{ payload: string; status: string }>();
    return r ? { ...JSON.parse(r.payload), status: r.status } : null;
  }
  async job(id: string): Promise<StoredJob | null> {
    const r = await this.query(
      "SELECT payload,status FROM refresh_jobs WHERE refresh_jobs.profile_id=(SELECT profile_id FROM current_profile) AND id=?",
      id,
    ).first<{ payload: string; status: string }>();
    return r ? { ...JSON.parse(r.payload), status: r.status } : null;
  }
  async createJob(job: StoredJob) {
    await this.query(
      "INSERT INTO refresh_jobs(profile_id,id,status,payload,updated_at,lease_until) SELECT (SELECT profile_id FROM current_profile),?,?,?,?,0 WHERE NOT EXISTS (SELECT 1 FROM refresh_jobs WHERE refresh_jobs.profile_id=(SELECT profile_id FROM current_profile) AND status IN ('pending','processing'))",
      job.id,
      job.status,
      JSON.stringify(job),
      job.updated_at,
    ).run();
    return (await this.activeJob()) || job;
  }
  async acquireLease(id: string): Promise<number | false> {
    const lease = Date.now() + 120000;
    const r = await this.query(
      "UPDATE refresh_jobs SET status='processing',lease_until=? WHERE refresh_jobs.profile_id=(SELECT profile_id FROM current_profile) AND id=? AND status IN ('pending','processing') AND lease_until<?",
      lease,
      id,
      Date.now(),
    ).run();
    return r.meta.changes > 0 ? lease : false;
  }
  async leaseJob(id: string) {
    return (await this.acquireLease(id)) !== false;
  }
  async saveJob(job: StoredJob, expectedLease?: number) {
    job.updated_at = now();
    const statement =
      expectedLease === undefined
        ? this.query(
            "UPDATE refresh_jobs SET status=?,payload=?,updated_at=?,lease_until=0 WHERE refresh_jobs.profile_id=(SELECT profile_id FROM current_profile) AND id=?",
            job.status,
            JSON.stringify(job),
            job.updated_at,
            job.id,
          )
        : this.query(
            "UPDATE refresh_jobs SET status=?,payload=?,updated_at=?,lease_until=0 WHERE refresh_jobs.profile_id=(SELECT profile_id FROM current_profile) AND id=? AND lease_until=?",
            job.status,
            JSON.stringify(job),
            job.updated_at,
            job.id,
            expectedLease,
          );
    const result = await statement.run();
    return result.meta.changes > 0;
  }
}
