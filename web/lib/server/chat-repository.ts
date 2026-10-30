import type {
  ChatBackup,
  ChatMessage,
  ChatProposal,
  ChatThread,
} from "../domain/chat.ts";
import type { CoachingContext, Goal } from "../domain/types.ts";
import { HttpError } from "./http.ts";

const now = () => new Date().toISOString();
const LEASE_MS = 20 * 60 * 1000;
type ThreadRow = {
  payload: string;
  active_run_id: string | null;
  lease_until: number;
  updated_at: string;
};
type PayloadRow = { payload: string };
export class ChatRepository {
  constructor(
    private db: D1Database,
    private bucket: R2Bucket,
  ) {}
  async listThreads(): Promise<ChatThread[]> {
    const rows = await this.db
      .prepare(
        "SELECT payload,active_run_id,lease_until,updated_at FROM chat_threads ORDER BY updated_at DESC,id DESC",
      )
      .all<ThreadRow>();
    return rows.results.map((r) => ({
      ...JSON.parse(r.payload),
      active_run_id: r.active_run_id,
      updated_at: r.updated_at,
    }));
  }
  async thread(id: string): Promise<ChatThread | null> {
    const r = await this.db
      .prepare(
        "SELECT payload,active_run_id,lease_until,updated_at FROM chat_threads WHERE id=?",
      )
      .bind(id)
      .first<ThreadRow>();
    return r
      ? {
          ...JSON.parse(r.payload),
          active_run_id: r.active_run_id,
          updated_at: r.updated_at,
        }
      : null;
  }
  async leaseExpired(id: string) {
    const r = await this.db
      .prepare("SELECT lease_until FROM chat_threads WHERE id=?")
      .bind(id)
      .first<{ lease_until: number }>();
    return !!r && r.lease_until < Date.now();
  }
  async createThread(thread: ChatThread) {
    await this.db
      .prepare(
        "INSERT INTO chat_threads(id,payload,active_run_id,lease_until,created_at,updated_at) VALUES(?,?,NULL,0,?,?)",
      )
      .bind(
        thread.id,
        JSON.stringify(thread),
        thread.created_at,
        thread.updated_at,
      )
      .run();
    return thread;
  }
  async messages(threadId: string): Promise<ChatMessage[]> {
    return (
      await this.db
        .prepare(
          "SELECT payload FROM chat_messages WHERE thread_id=? ORDER BY created_at,id",
        )
        .bind(threadId)
        .all<PayloadRow>()
    ).results.map((r) => JSON.parse(r.payload));
  }
  async requestMessage(
    threadId: string,
    requestId: string,
  ): Promise<ChatMessage | null> {
    const r = await this.db
      .prepare(
        "SELECT payload FROM chat_messages WHERE thread_id=? AND request_id=? AND role='assistant'",
      )
      .bind(threadId, requestId)
      .first<PayloadRow>();
    return r ? JSON.parse(r.payload) : null;
  }
  async activeMessage(
    threadId: string,
    runId: string,
  ): Promise<ChatMessage | null> {
    const r = await this.db
      .prepare(
        "SELECT payload FROM chat_messages WHERE thread_id=? AND run_id=? AND role='assistant'",
      )
      .bind(threadId, runId)
      .first<PayloadRow>();
    return r ? JSON.parse(r.payload) : null;
  }
  async saveProviderThread(
    threadId: string,
    runId: string,
    providerId: string,
  ) {
    const thread = await this.thread(threadId);
    if (!thread || thread.active_run_id !== runId) return;
    thread.provider_thread_id = providerId;
    await this.db
      .prepare(
        "UPDATE chat_threads SET payload=? WHERE id=? AND active_run_id=?",
      )
      .bind(JSON.stringify(thread), threadId, runId)
      .run();
  }
  /** The lease and both messages commit together; losing requests never create another turn. */
  async beginTurn(
    thread: ChatThread,
    input: {
      content: string;
      client_request_id: string;
      match_ids: string[];
      goal_ids: string[];
    },
    snapshot: unknown,
  ) {
    const existing = await this.requestMessage(
      thread.id,
      input.client_request_id,
    );
    if (existing)
      return {
        created: false,
        message: existing,
        thread: (await this.thread(thread.id))!,
      };
    const stamp = now(),
      runId = crypto.randomUUID(),
      snapshotId = crypto.randomUUID();
    const message: ChatMessage = {
      id: crypto.randomUUID(),
      thread_id: thread.id,
      role: "assistant",
      content: "",
      status: "pending",
      created_at: new Date(Date.now() + 1).toISOString(),
      updated_at: stamp,
      run_id: runId,
      client_request_id: input.client_request_id,
      context_snapshot_id: snapshotId,
    };
    const user: ChatMessage = {
      id: crypto.randomUUID(),
      thread_id: thread.id,
      role: "user",
      content: input.content,
      status: "completed",
      created_at: stamp,
      updated_at: stamp,
      run_id: runId,
      client_request_id: input.client_request_id,
      context_snapshot_id: snapshotId,
    };
    const key = `coach/context/${snapshotId}.json`;
    await this.bucket.put(key, JSON.stringify(snapshot), {
      httpMetadata: { contentType: "application/json" },
    });
    const next = {
      ...thread,
      match_ids: input.match_ids,
      goal_ids: input.goal_ids,
      active_run_id: runId,
      updated_at: stamp,
    };
    const rows = [
      this.db
        .prepare(
          "UPDATE chat_threads SET payload=?,active_run_id=?,lease_until=?,updated_at=? WHERE id=? AND active_run_id IS NULL AND NOT EXISTS (SELECT 1 FROM chat_messages WHERE thread_id=? AND request_id=? AND role='assistant')",
        )
        .bind(
          JSON.stringify(next),
          runId,
          Date.now() + LEASE_MS,
          stamp,
          thread.id,
          thread.id,
          input.client_request_id,
        ),
      ...[user, message].map((m) =>
        this.db
          .prepare(
            "INSERT INTO chat_messages(id,thread_id,role,request_id,run_id,payload,created_at) SELECT ?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM chat_threads WHERE id=? AND active_run_id=?)",
          )
          .bind(
            m.id,
            thread.id,
            m.role,
            input.client_request_id,
            runId,
            JSON.stringify(m),
            m.created_at,
            thread.id,
            runId,
          ),
      ),
      this.db
        .prepare(
          "INSERT INTO chat_snapshots(id,thread_id,run_id,payload_key,created_at) SELECT ?,?,?,?,? WHERE EXISTS (SELECT 1 FROM chat_threads WHERE id=? AND active_run_id=?)",
        )
        .bind(snapshotId, thread.id, runId, key, stamp, thread.id, runId),
    ];
    const result = await this.db.batch(rows);
    if (!result[0].meta.changes) {
      const duplicate = await this.requestMessage(
        thread.id,
        input.client_request_id,
      );
      if (duplicate)
        return {
          created: false,
          message: duplicate,
          thread: (await this.thread(thread.id))!,
        };
      throw new HttpError(
        409,
        "Ya hay una respuesta en curso en esta conversación.",
      );
    }
    return { created: true, message, thread: next };
  }
  async progress(message: ChatMessage) {
    const updated = {
      ...message,
      status: "streaming" as const,
      updated_at: now(),
    };
    await this.db
      .prepare(
        "UPDATE chat_messages SET payload=? WHERE id=? AND EXISTS (SELECT 1 FROM chat_threads WHERE id=? AND active_run_id=?)",
      )
      .bind(
        JSON.stringify(updated),
        message.id,
        message.thread_id,
        message.run_id,
      )
      .run();
  }
  async finish(
    message: ChatMessage,
    status: ChatMessage["status"],
    extra: Partial<ChatMessage> = {},
  ) {
    const thread = await this.thread(message.thread_id);
    if (!thread || thread.active_run_id !== message.run_id) return null;
    const stamp = now(),
      nextMessage = { ...message, ...extra, status, updated_at: stamp },
      nextThread = { ...thread, active_run_id: null, updated_at: stamp };
    const result = await this.db.batch([
      this.db
        .prepare(
          "UPDATE chat_messages SET payload=? WHERE id=? AND EXISTS (SELECT 1 FROM chat_threads WHERE id=? AND active_run_id=?)",
        )
        .bind(
          JSON.stringify(nextMessage),
          message.id,
          message.thread_id,
          message.run_id,
        ),
      this.db
        .prepare(
          "UPDATE chat_threads SET payload=?,active_run_id=NULL,lease_until=0,updated_at=? WHERE id=? AND active_run_id=?",
        )
        .bind(
          JSON.stringify(nextThread),
          stamp,
          message.thread_id,
          message.run_id,
        ),
    ]);
    return result[0].meta.changes
      ? { message: nextMessage, thread: nextThread }
      : null;
  }
  async proposals(threadId: string): Promise<ChatProposal[]> {
    return (
      await this.db
        .prepare(
          "SELECT payload FROM chat_proposals WHERE thread_id=? ORDER BY created_at,id",
        )
        .bind(threadId)
        .all<PayloadRow>()
    ).results.map((r) => JSON.parse(r.payload));
  }
  async proposal(id: string): Promise<ChatProposal | null> {
    const r = await this.db
      .prepare("SELECT payload FROM chat_proposals WHERE id=?")
      .bind(id)
      .first<PayloadRow>();
    return r ? JSON.parse(r.payload) : null;
  }
  async saveProposal(value: ChatProposal) {
    await this.db
      .prepare(
        "INSERT INTO chat_proposals(id,thread_id,run_id,payload,created_at) VALUES(?,?,?,?,?) ON CONFLICT(id) DO NOTHING",
      )
      .bind(
        value.id,
        value.thread_id,
        value.run_id,
        JSON.stringify(value),
        value.created_at,
      )
      .run();
    return (await this.proposal(value.id))!;
  }
  /** Applying a goal uses a compare-and-swap, so another profile edit is never overwritten. */
  async applyGoal(
    proposal: ChatProposal,
    previous: CoachingContext,
    next: CoachingContext,
    goal: Goal,
  ) {
    const stamp = now(),
      revisionId = crypto.randomUUID(),
      key = `context/${revisionId}.json`;
    await this.bucket.put(key, JSON.stringify(previous), {
      httpMetadata: { contentType: "application/json" },
    });
    const applied = {
      ...proposal,
      status: "applied" as const,
      goal_id: goal.id,
      applied_at: stamp,
    };
    const revisionsRow = await this.db
      .prepare("SELECT value FROM app_meta WHERE key='context_revisions'")
      .first<{ value: string }>();
    const revisions = [
      ...(revisionsRow ? JSON.parse(revisionsRow.value) : []),
      { id: revisionId, changed_at: stamp, payload_key: key },
    ].slice(-200);
    const results = await this.db.batch([
      this.db
        .prepare(
          "UPDATE app_meta SET value=?,updated_at=? WHERE key='context' AND value=?",
        )
        .bind(JSON.stringify(next), stamp, JSON.stringify(previous)),
      this.db
        .prepare(
          "UPDATE chat_proposals SET payload=? WHERE id=? AND EXISTS (SELECT 1 FROM app_meta,json_each(app_meta.value,'$.active_goals') WHERE app_meta.key='context' AND json_extract(json_each.value,'$.id')=?)",
        )
        .bind(JSON.stringify(applied), proposal.id, goal.id),
      this.db
        .prepare(
          "INSERT INTO app_meta(key,value,updated_at) SELECT 'context_revisions',?,? WHERE EXISTS (SELECT 1 FROM app_meta WHERE key='context' AND value=?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at",
        )
        .bind(JSON.stringify(revisions), stamp, JSON.stringify(next)),
    ]);
    if (!results[1].meta.changes)
      throw new HttpError(
        409,
        "El perfil cambió durante la revisión. Vuelve a aplicar la propuesta.",
      );
    return { proposal: applied, goal };
  }
  async backup(): Promise<ChatBackup> {
    const threads = await this.listThreads();
    const messages = (
      await this.db
        .prepare("SELECT payload FROM chat_messages ORDER BY created_at,id")
        .all<PayloadRow>()
    ).results.map((r) => JSON.parse(r.payload));
    const proposals = (
      await this.db
        .prepare("SELECT payload FROM chat_proposals ORDER BY created_at,id")
        .all<PayloadRow>()
    ).results.map((r) => JSON.parse(r.payload));
    const rows = (
      await this.db
        .prepare(
          "SELECT id,thread_id,run_id,payload_key,created_at FROM chat_snapshots ORDER BY created_at",
        )
        .all<{
          id: string;
          thread_id: string;
          run_id: string;
          payload_key: string;
          created_at: string;
        }>()
    ).results;
    const snapshots = [];
    for (const row of rows) {
      const object = await this.bucket.get(row.payload_key);
      if (!object)
        throw new HttpError(
          409,
          "Falta una instantánea de contexto; recupera el almacenamiento antes de exportar.",
        );
      const { payload_key: _, ...meta } = row;
      snapshots.push({ ...meta, data: JSON.parse(await object.text()) });
    }
    return { version: 1, threads, messages, proposals, snapshots };
  }
  async prepareImport(
    backup: ChatBackup,
    matchIds: Set<string>,
    goalIds: Set<string>,
  ) {
    const threadIds = new Set(backup.threads.map((t) => t.id));
    if (
      threadIds.size !== backup.threads.length ||
      new Set(backup.messages.map((m) => m.id)).size !==
        backup.messages.length ||
      new Set(backup.proposals.map((p) => p.id)).size !==
        backup.proposals.length
    )
      throw new HttpError(
        400,
        "Hay identificadores de coaching duplicados en la copia.",
      );
    const snapshotIds = new Set(backup.snapshots.map((s) => s.id));
    const requests = new Set<string>();
    for (const t of backup.threads)
      if (
        t.match_ids.some((id) => !matchIds.has(id)) ||
        t.goal_ids.some((id) => !goalIds.has(id))
      )
        throw new HttpError(
          400,
          "Una conversación referencia partidas u objetivos inexistentes.",
        );
    for (const m of backup.messages) {
      const key = `${m.thread_id}:${m.client_request_id || m.id}:${m.role}`;
      if (
        !threadIds.has(m.thread_id) ||
        (m.context_snapshot_id && !snapshotIds.has(m.context_snapshot_id)) ||
        requests.has(key)
      )
        throw new HttpError(
          400,
          "Los mensajes de la copia contienen referencias inválidas.",
        );
      requests.add(key);
    }
    for (const p of backup.proposals)
      if (
        !threadIds.has(p.thread_id) ||
        (p.status === "applied" && (!p.goal_id || !goalIds.has(p.goal_id)))
      )
        throw new HttpError(
          400,
          "Una propuesta contiene referencias inválidas.",
        );
    for (const s of backup.snapshots)
      if (!threadIds.has(s.thread_id))
        throw new HttpError(
          400,
          "Una instantánea referencia una conversación inexistente.",
        );
    const statements: D1PreparedStatement[] = [];
    for (const thread of backup.threads) {
      const { provider_thread_id: _, ...rest } = thread;
      const restored = { ...rest, active_run_id: null };
      statements.push(
        this.db
          .prepare(
            "INSERT INTO chat_threads(id,payload,active_run_id,lease_until,created_at,updated_at) VALUES(?,?,NULL,0,?,?) ON CONFLICT(id) DO NOTHING",
          )
          .bind(
            thread.id,
            JSON.stringify(restored),
            thread.created_at,
            thread.updated_at,
          ),
      );
    }
    for (const m of backup.messages) {
      const restored = {
        ...m,
        status: ["pending", "streaming"].includes(m.status)
          ? "interrupted"
          : m.status,
      };
      statements.push(
        this.db
          .prepare(
            "INSERT INTO chat_messages(id,thread_id,role,request_id,run_id,payload,created_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT DO NOTHING",
          )
          .bind(
            m.id,
            m.thread_id,
            m.role,
            m.client_request_id || m.id,
            m.run_id || m.id,
            JSON.stringify(restored),
            m.created_at,
          ),
      );
    }
    for (const p of backup.proposals)
      statements.push(
        this.db
          .prepare(
            "INSERT INTO chat_proposals(id,thread_id,run_id,payload,created_at) VALUES(?,?,?,?,?) ON CONFLICT(id) DO NOTHING",
          )
          .bind(p.id, p.thread_id, p.run_id, JSON.stringify(p), p.created_at),
      );
    for (const s of backup.snapshots) {
      const key = `coach/context/${s.id}.json`;
      const exists = await this.db
        .prepare("SELECT id FROM chat_snapshots WHERE id=?")
        .bind(s.id)
        .first();
      if (!exists)
        await this.bucket.put(key, JSON.stringify(s.data), {
          httpMetadata: { contentType: "application/json" },
        });
      statements.push(
        this.db
          .prepare(
            "INSERT INTO chat_snapshots(id,thread_id,run_id,payload_key,created_at) VALUES(?,?,?,?,?) ON CONFLICT(id) DO NOTHING",
          )
          .bind(s.id, s.thread_id, s.run_id, key, s.created_at),
      );
    }
    return statements;
  }
}
