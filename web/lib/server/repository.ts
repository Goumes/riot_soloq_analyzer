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
import { ChatRepository } from "./chat-repository.ts";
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
  ) {}
  async meta<T>(key: string): Promise<T | null> {
    const row = await this.db
      .prepare("SELECT value FROM app_meta WHERE key=?")
      .bind(key)
      .first<{ value: string }>();
    return row ? (JSON.parse(row.value) as T) : null;
  }
  async setMeta(key: string, value: unknown) {
    await this.db
      .prepare(
        "INSERT INTO app_meta(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at",
      )
      .bind(key, JSON.stringify(value), now())
      .run();
  }
  async extendRiotCooldown(notBefore: number) {
    await this.db
      .prepare(
        "INSERT INTO app_meta(key,value,updated_at) VALUES('riot_not_before',?,?) ON CONFLICT(key) DO UPDATE SET value=CASE WHEN CAST(excluded.value AS REAL)>CAST(app_meta.value AS REAL) THEN excluded.value ELSE app_meta.value END,updated_at=excluded.updated_at",
      )
      .bind(String(notBefore), now())
      .run();
  }
  async player() {
    return this.meta<Player>("player");
  }
  async context() {
    return this.meta<CoachingContext>("context");
  }
  async listMatches(): Promise<MatchSummary[]> {
    const rows = await this.db
      .prepare(
        "SELECT summary,review_status FROM matches ORDER BY start_time DESC,id DESC",
      )
      .all<{ summary: string; review_status: string }>();
    return rows.results.map((row) => ({
      ...JSON.parse(row.summary),
      review_status: row.review_status,
    }));
  }
  async match(id: string): Promise<MatchDetail | null> {
    const row = await this.db
      .prepare("SELECT payload_key FROM matches WHERE id=?")
      .bind(id)
      .first<{ payload_key: string }>();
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
    const key = `matches/${detail.match_id}/${hash}.json`;
    await this.bucket.put(key, payload, {
      httpMetadata: { contentType: "application/json" },
    });
    const summary = summarizeMatch(detail);
    return this.db
      .prepare(
        "INSERT INTO matches(id,payload_key,summary,start_time,champion,role,patch,updated_at) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET payload_key=excluded.payload_key,summary=excluded.summary,start_time=excluded.start_time,champion=excluded.champion,role=excluded.role,patch=excluded.patch,updated_at=excluded.updated_at",
      )
      .bind(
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
  async importDocument(doc: ImportDocument) {
    const existing = await this.player();
    if (
      existing &&
      (existing.puuid !== doc.player.puuid ||
        existing.platform !== doc.player.platform)
    )
      throw new ValidationError(
        "Este espacio ya pertenece a otra cuenta. No se pueden mezclar jugadores.",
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
    const statements = [];
    for (const match of doc.matches) {
      if (!match.timeline && known.has(match.match_id)) {
        const old = await this.match(match.match_id);
        if (old?.timeline) match.timeline = old.timeline;
      }
      statements.push(await this.preparePayload(match));
    }
    const meta = (key: string, v: unknown) =>
      this.db
        .prepare(
          "INSERT INTO app_meta(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at",
        )
        .bind(key, JSON.stringify(v), now());
    statements.push(meta("player", doc.player), meta("updated_at", now()));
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
    const ranks = (await this.meta<JsonRecord[]>("rank_history")) || [];
    const unique = new Map(
      [...ranks, ...doc.rank_history].map((r) => [String(r.observed_at), r]),
    );
    if (unique.size)
      statements.push(meta("rank_history", [...unique.values()]));
    const catalogs =
      (await this.meta<Record<string, JsonRecord>>("static_data")) || {};
    statements.push(meta("static_data", { ...catalogs, ...doc.static_data }));
    for (const note of notes)
      statements.push(
        this.db
          .prepare(
            "INSERT INTO annotations(id,match_id,payload,created_at,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(id) DO NOTHING",
          )
          .bind(
            note.id,
            note.match_id,
            JSON.stringify(note),
            note.created_at,
            note.updated_at,
          ),
      );
    for (const session of sessions)
      statements.push(
        this.db
          .prepare(
            "INSERT INTO coach_sessions(id,payload,created_at) VALUES(?,?,?) ON CONFLICT(id) DO NOTHING",
          )
          .bind(session.id, JSON.stringify(session), session.created_at),
      );
    if (doc.chat)
      statements.push(
        ...(await new ChatRepository(this.db, this.bucket).prepareImport(
          doc.chat,
          availableIds,
          goalIds,
        )),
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
  async saveContextRecord(context: CoachingContext) {
    const previous = await this.context();
    const timestamp = now();
    const revisions =
      (await this.meta<JsonRecord[]>("context_revisions")) || [];
    if (previous) {
      const id = crypto.randomUUID();
      const payloadKey = `context/${id}.json`;
      await this.bucket.put(payloadKey, JSON.stringify(previous), {
        httpMetadata: { contentType: "application/json" },
      });
      revisions.push({ id, changed_at: timestamp, payload_key: payloadKey });
    }
    await this.db.batch([
      this.db
        .prepare(
          "INSERT INTO app_meta(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at",
        )
        .bind("context", JSON.stringify(context), timestamp),
      this.db
        .prepare(
          "INSERT INTO app_meta(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at",
        )
        .bind(
          "context_revisions",
          JSON.stringify(revisions.slice(-200)),
          timestamp,
        ),
    ]);
  }
  async listAnnotations(): Promise<Annotation[]> {
    return (
      await this.db
        .prepare("SELECT payload FROM annotations ORDER BY created_at DESC")
        .all<{ payload: string }>()
    ).results.map((r) => JSON.parse(r.payload));
  }
  async annotation(id: string): Promise<Annotation | null> {
    const row = await this.db
      .prepare("SELECT payload FROM annotations WHERE id=?")
      .bind(id)
      .first<{ payload: string }>();
    return row ? JSON.parse(row.payload) : null;
  }
  async saveAnnotation(note: Annotation) {
    await this.db
      .prepare(
        "INSERT INTO annotations(id,match_id,payload,created_at,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at",
      )
      .bind(
        note.id,
        note.match_id,
        JSON.stringify(note),
        note.created_at,
        note.updated_at,
      )
      .run();
    if (note.kind === "review")
      await this.db
        .prepare("UPDATE matches SET review_status=? WHERE id=?")
        .bind("reviewed", note.match_id)
        .run();
  }
  async deleteAnnotation(id: string) {
    await this.db.prepare("DELETE FROM annotations WHERE id=?").bind(id).run();
  }
  async listSessions(): Promise<CoachSession[]> {
    return (
      await this.db
        .prepare("SELECT payload FROM coach_sessions ORDER BY created_at DESC")
        .all<{ payload: string }>()
    ).results.map((r) => JSON.parse(r.payload));
  }
  async saveSession(s: CoachSession) {
    await this.db
      .prepare(
        "INSERT INTO coach_sessions(id,payload,created_at) VALUES(?,?,?)",
      )
      .bind(s.id, JSON.stringify(s), s.created_at)
      .run();
  }
  async activeJob(): Promise<StoredJob | null> {
    const r = await this.db
      .prepare(
        "SELECT payload,status FROM refresh_jobs WHERE status IN ('pending','processing') ORDER BY updated_at DESC LIMIT 1",
      )
      .first<{ payload: string; status: string }>();
    return r ? { ...JSON.parse(r.payload), status: r.status } : null;
  }
  async job(id: string): Promise<StoredJob | null> {
    const r = await this.db
      .prepare("SELECT payload,status FROM refresh_jobs WHERE id=?")
      .bind(id)
      .first<{ payload: string; status: string }>();
    return r ? { ...JSON.parse(r.payload), status: r.status } : null;
  }
  async createJob(job: StoredJob) {
    await this.db
      .prepare(
        "INSERT INTO refresh_jobs(id,status,payload,updated_at,lease_until) SELECT ?,?,?,?,0 WHERE NOT EXISTS (SELECT 1 FROM refresh_jobs WHERE status IN ('pending','processing'))",
      )
      .bind(job.id, job.status, JSON.stringify(job), job.updated_at)
      .run();
    return (await this.activeJob()) || job;
  }
  async acquireLease(id: string): Promise<number | false> {
    const lease = Date.now() + 120000;
    const r = await this.db
      .prepare(
        "UPDATE refresh_jobs SET status='processing',lease_until=? WHERE id=? AND status IN ('pending','processing') AND lease_until<?",
      )
      .bind(lease, id, Date.now())
      .run();
    return r.meta.changes > 0 ? lease : false;
  }
  async leaseJob(id: string) {
    return (await this.acquireLease(id)) !== false;
  }
  async saveJob(job: StoredJob, expectedLease?: number) {
    job.updated_at = now();
    const statement =
      expectedLease === undefined
        ? this.db
            .prepare(
              "UPDATE refresh_jobs SET status=?,payload=?,updated_at=?,lease_until=0 WHERE id=?",
            )
            .bind(job.status, JSON.stringify(job), job.updated_at, job.id)
        : this.db
            .prepare(
              "UPDATE refresh_jobs SET status=?,payload=?,updated_at=?,lease_until=0 WHERE id=? AND lease_until=?",
            )
            .bind(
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
