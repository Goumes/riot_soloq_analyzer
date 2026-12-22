import { DEFAULT_PROFILE_ID } from "../domain/profiles.ts";
import {
  getPayloads,
  payloadWrites,
  type PayloadStore,
} from "./payload-store.ts";
import { profileStatement } from "./profile-sql.ts";
import type {
  ChatBackup,
  ChatMessage,
  CoachInference,
  ChatProposal,
  ChatThread,
  CoachingFollowup,
  GoalProposal,
} from "../domain/chat.ts";
import type { CoachingContext, Goal } from "../domain/types.ts";
import { HttpError } from "./http.ts";
import {
  inventorySources,
  validReplayReferences,
  verifyCoachCitations,
  type CoachSourceInventory,
} from "./coach-evidence.ts";

const now = () => new Date().toISOString();
const LEASE_MS = 20 * 60 * 1000;
type ThreadRow = {
  payload: string;
  active_run_id: string | null;
  lease_until: number;
  updated_at: string;
};
type PayloadRow = { payload: string };
export const assessmentSourceManifest = `SELECT json_array(
  (SELECT json_group_array(json_array(id,payload_key,review_status)) FROM
    (SELECT id,payload_key,review_status FROM matches
     WHERE profile_id=(SELECT profile_id FROM current_profile) AND role=coalesce(nullif(?,''),role) ORDER BY id)),
  (SELECT json_group_array(payload) FROM
    (SELECT payload FROM annotations WHERE profile_id=(SELECT profile_id FROM current_profile)
     AND json_extract(payload,'$.goal_id') IN (SELECT value FROM json_each(?)) ORDER BY id))
) AS manifest`;

function publicThread(row: ThreadRow): ChatThread {
  const thread = JSON.parse(row.payload);
  delete thread.pending_coaching_followup;
  return {
    ...thread,
    active_run_id: row.active_run_id,
    updated_at: row.updated_at,
  };
}
export async function validateChatBackupReferences(
  backup: ChatBackup,
  matchIds: ReadonlySet<string>,
  goalIds: ReadonlySet<string>,
) {
  const threadIds = new Set(backup.threads.map((t) => t.id));
  if (
    threadIds.size !== backup.threads.length ||
    new Set(backup.messages.map((m) => m.id)).size !== backup.messages.length ||
    new Set(backup.proposals.map((p) => p.id)).size !== backup.proposals.length
  )
    throw new HttpError(
      400,
      "Hay identificadores de coaching duplicados en la copia.",
    );
  const snapshots = new Map(backup.snapshots.map((s) => [s.id, s]));
  if (snapshots.size !== backup.snapshots.length)
    throw new HttpError(
      400,
      "Hay instantáneas de contexto duplicadas en la copia.",
    );
  for (const thread of backup.threads) {
    const point = thread.review;
    if (!point) continue;
    if (
      !matchIds.has(point.match_id) ||
      (point.exercise && !goalIds.has(point.exercise.goal_id)) ||
      (point.confirmed_message_id &&
        !backup.messages.some(
          (m) =>
            m.thread_id === thread.id &&
            m.id === point.confirmed_message_id &&
            m.role === "assistant" &&
            m.status === "completed",
        ))
    )
      throw new HttpError(400, "La jugada no coincide con su conversación.");
  }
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
    const snapshot = m.context_snapshot_id
      ? snapshots.get(m.context_snapshot_id)
      : undefined;
    if (
      !threadIds.has(m.thread_id) ||
      (m.context_snapshot_id &&
        (!snapshot ||
          snapshot.thread_id !== m.thread_id ||
          (m.run_id && snapshot.run_id !== m.run_id))) ||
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
      (p.status === "applied" &&
        ((p.kind === "goal" && (!p.goal_id || !goalIds.has(p.goal_id))) ||
          (p.kind === "plan" &&
            (!p.goal_ids?.length ||
              p.goal_ids.some((id) => !goalIds.has(id))))))
    )
      throw new HttpError(400, "Una propuesta contiene referencias inválidas.");
  const reviewByThread = new Map(
    backup.threads.map((thread) => [thread.id, thread.review]),
  );
  for (const s of backup.snapshots) {
    if (!threadIds.has(s.thread_id))
      throw new HttpError(
        400,
        "Una instantánea referencia una conversación inexistente.",
      );
    const sources = inventorySources(s.data as Record<string, unknown>, s.id);
    if (
      !(await validReplayReferences(
        s.data,
        s.id,
        reviewByThread.get(s.thread_id),
      ))
    )
      throw new HttpError(400, "Las capturas no corresponden a la jugada.");
    if (
      sources.some((source) =>
        source.match_ids?.some((id) => !matchIds.has(id)),
      )
    )
      throw new HttpError(
        400,
        "Una fuente referencia una partida inexistente.",
      );
  }
}
export class ChatRepository {
  constructor(
    private db: D1Database,
    private bucket: PayloadStore,
    readonly profileId: string = DEFAULT_PROFILE_ID,
  ) {}
  private query(sql: string, ...values: unknown[]) {
    return profileStatement(this.db, this.profileId, sql, ...values);
  }
  async listThreads(): Promise<ChatThread[]> {
    const rows = await this.query(
      "SELECT payload,active_run_id,lease_until,updated_at FROM chat_threads WHERE chat_threads.profile_id=(SELECT profile_id FROM current_profile) ORDER BY updated_at DESC,id DESC",
    ).all<ThreadRow>();
    return rows.results.map(publicThread);
  }
  async thread(id: string): Promise<ChatThread | null> {
    const r = await this.query(
      "SELECT payload,active_run_id,lease_until,updated_at FROM chat_threads WHERE chat_threads.profile_id=(SELECT profile_id FROM current_profile) AND id=?",
      id,
    ).first<ThreadRow>();
    return r ? publicThread(r) : null;
  }
  async leaseExpired(id: string) {
    const r = await this.query(
      "SELECT lease_until FROM chat_threads WHERE chat_threads.profile_id=(SELECT profile_id FROM current_profile) AND id=?",
      id,
    ).first<{ lease_until: number }>();
    return !!r && r.lease_until < Date.now();
  }
  async createThread(thread: ChatThread) {
    await this.query(
      "INSERT INTO chat_threads(profile_id,id,payload,active_run_id,lease_until,created_at,updated_at) VALUES((SELECT profile_id FROM current_profile),?,?,NULL,0,?,?)",
      thread.id,
      JSON.stringify(thread),
      thread.created_at,
      thread.updated_at,
    ).run();
    return thread;
  }
  async messages(threadId: string): Promise<ChatMessage[]> {
    return (
      await this.query(
        "SELECT payload FROM chat_messages WHERE chat_messages.profile_id=(SELECT profile_id FROM current_profile) AND thread_id=? ORDER BY created_at,id",
        threadId,
      ).all<PayloadRow>()
    ).results.map((r) => JSON.parse(r.payload));
  }
  async *reviewTurns(current: string) {
    // Read only completed review pairs in this profile, in bounded pages.
    let cursor = "";
    for (;;) {
      const page = await this.query(
        `SELECT a.id, json_extract(t.payload,'$.review') AS point,
        a.payload AS answer,q.payload AS question
        FROM chat_messages a
        JOIN chat_threads t ON t.profile_id=a.profile_id AND t.id=a.thread_id
        JOIN chat_messages q ON q.profile_id=a.profile_id AND q.thread_id=a.thread_id
          AND q.request_id=a.request_id AND q.role='user'
        WHERE a.profile_id=(SELECT profile_id FROM current_profile) AND a.thread_id<>?
          AND a.role='assistant' AND json_extract(t.payload,'$.review.version')=1
          AND json_extract(a.payload,'$.status')='completed' AND json_extract(q.payload,'$.status')='completed'
          AND a.id>? ORDER BY a.id LIMIT 32`,
        current,
        cursor,
      ).all<{ id: string; point: string; answer: string; question: string }>();
      for (const row of page.results) {
        cursor = row.id;
        yield {
          point: JSON.parse(row.point) as NonNullable<ChatThread["review"]>,
          answer: JSON.parse(row.answer) as ChatMessage,
          question: JSON.parse(row.question) as ChatMessage,
        };
      }
      if (page.results.length < 32) return;
    }
  }
  async confirmReview(id: string, messageId: string) {
    const changed = await this.query(
      `UPDATE chat_threads SET payload=json_set(payload,'$.review.confirmed_message_id',?)
      WHERE profile_id=(SELECT profile_id FROM current_profile) AND id=? AND active_run_id IS NULL
      AND json_extract(payload,'$.review.version')=1 AND EXISTS (
        SELECT 1 FROM chat_messages WHERE profile_id=(SELECT profile_id FROM current_profile)
        AND thread_id=? AND id=? AND role='assistant' AND json_extract(payload,'$.status')='completed')`,
      messageId,
      id,
      id,
      messageId,
    ).run();
    if (!changed.meta.changes)
      throw new HttpError(
        409,
        "La respuesta no está disponible para confirmar.",
      );
    return this.thread(id);
  }
  async renameThread(id: string, title: string, automatic = false) {
    const result = await this.query(
      "UPDATE chat_threads SET payload=json_set(payload,'$.title',?,'$.title_source',?,'$.title_revision',coalesce(json_extract(payload,'$.title_revision'),0)+1,'$.title_auto_updates',0,'$.title_auto_turn',0) WHERE chat_threads.profile_id=(SELECT profile_id FROM current_profile) AND id=?",
      title,
      automatic ? "automatic" : "manual",
      id,
    ).run();
    if (!result.meta.changes)
      throw new HttpError(404, "La conversación no existe.");
    return (await this.thread(id))!;
  }
  async automaticTitle(thread: ChatThread, title: string, userTurn: number) {
    await this.query(
      "UPDATE chat_threads SET payload=json_set(payload,'$.title',?,'$.title_revision',coalesce(json_extract(payload,'$.title_revision'),0)+1,'$.title_auto_updates',coalesce(json_extract(payload,'$.title_auto_updates'),0)+1,'$.title_auto_turn',?) WHERE chat_threads.profile_id=(SELECT profile_id FROM current_profile) AND id=? AND active_run_id=? AND json_extract(payload,'$.title_source')='automatic' AND coalesce(json_extract(payload,'$.title_revision'),0)=? AND coalesce(json_extract(payload,'$.title_auto_updates'),0)<2",
      title,
      userTurn,
      thread.id,
      thread.active_run_id,
      thread.title_revision ?? 0,
    ).run();
    return (await this.thread(thread.id))!;
  }
  async snapshot(
    id: string,
    withToolSources = false,
  ): Promise<Record<string, unknown> | null> {
    const row = await this.query(
      "SELECT payload_key,source_batches FROM chat_snapshots WHERE chat_snapshots.profile_id=(SELECT profile_id FROM current_profile) AND id=?",
      id,
    ).first<{ payload_key: string; source_batches: string }>();
    if (!row) return null;
    const object = await this.bucket.get(row.payload_key);
    if (!object) return null;
    const data = JSON.parse(await object.text()) as Record<string, unknown>;
    return withToolSources
      ? this.snapshotWithToolSources(data, row.source_batches)
      : data;
  }
  private async snapshotWithToolSources(
    data: Record<string, unknown>,
    batches: string,
    requireAll = false,
  ) {
    const keys = JSON.parse(batches) as string[];
    if (!keys.length) return data;
    const objects = await getPayloads(this.bucket, keys);
    const inventories = await Promise.all(
      objects.map(async (object) => {
        if (!object && requireAll)
          throw new HttpError(
            409,
            "Falta el inventario de una consulta del turno.",
          );
        return object ? JSON.parse(await object.text()) : null;
      }),
    );
    return {
      ...data,
      tool_source_inventories: [
        ...(Array.isArray(data.tool_source_inventories)
          ? data.tool_source_inventories
          : []),
        ...inventories.filter((inventory) => inventory !== null),
      ],
    };
  }
  async addToolSources(message: ChatMessage, inventory: CoachSourceInventory) {
    const key = `profiles/${this.profileId}/coach/context/${message.context_snapshot_id}/${crypto.randomUUID()}.json`;
    const activeSnapshot = `profile_id=(SELECT profile_id FROM current_profile)
      AND id=? AND thread_id=? AND run_id=? AND json_array_length(source_batches)<30
      AND EXISTS (SELECT 1 FROM chat_threads WHERE profile_id=(SELECT profile_id FROM current_profile) AND id=? AND active_run_id=?)`;
    const scope = [
      message.context_snapshot_id,
      message.thread_id,
      message.run_id,
      message.thread_id,
      message.run_id,
    ];
    // A failed guard aborts the D1 batch, including any prepared payload parts.
    const guard = this.query(
      `SELECT CASE WHEN EXISTS (SELECT 1 FROM chat_snapshots WHERE ${activeSnapshot})
        THEN 1 ELSE json('') END`,
      ...scope,
    );
    const writes = await payloadWrites(
      this.bucket,
      key,
      JSON.stringify(inventory),
    );
    try {
      await this.db.batch([
        guard,
        ...writes,
        this.query(
          `UPDATE chat_snapshots SET source_batches=json_insert(source_batches,'$[#]',?)
            WHERE ${activeSnapshot}`,
          key,
          ...scope,
        ),
      ]);
    } catch (error) {
      if (error instanceof Error && error.message.includes("malformed JSON"))
        throw new HttpError(
          409,
          "No se pudo asociar la consulta al turno activo.",
        );
      throw error;
    }
  }
  async requestMessage(
    threadId: string,
    requestId: string,
  ): Promise<ChatMessage | null> {
    const r = await this.query(
      "SELECT payload FROM chat_messages WHERE chat_messages.profile_id=(SELECT profile_id FROM current_profile) AND thread_id=? AND request_id=? AND role='assistant'",
      threadId,
      requestId,
    ).first<PayloadRow>();
    return r ? JSON.parse(r.payload) : null;
  }
  async activeMessage(
    threadId: string,
    runId: string,
  ): Promise<ChatMessage | null> {
    const r = await this.query(
      "SELECT payload FROM chat_messages WHERE chat_messages.profile_id=(SELECT profile_id FROM current_profile) AND thread_id=? AND run_id=? AND role='assistant'",
      threadId,
      runId,
    ).first<PayloadRow>();
    return r ? JSON.parse(r.payload) : null;
  }
  async saveProviderThread(
    threadId: string,
    runId: string,
    providerId: string,
  ) {
    await this.query(
      "UPDATE chat_threads SET payload=json_set(payload,'$.provider_thread_id',?) WHERE chat_threads.profile_id=(SELECT profile_id FROM current_profile) AND id=? AND active_run_id=?",
      providerId,
      threadId,
      runId,
    ).run();
  }
  /** The lease and both messages commit together; losing requests never create another turn. */
  async beginTurn(
    thread: ChatThread,
    input: {
      review_links?: ChatMessage["review_links"];
      content: string;
      client_request_id: string;
      match_ids: string[];
      goal_ids: string[];
    },
    snapshot: unknown,
    inference?: CoachInference,
    sourceSnapshotId?: string,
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
      snapshotId = sourceSnapshotId ?? crypto.randomUUID();
    const message: ChatMessage = {
      id: crypto.randomUUID(),
      thread_id: thread.id,
      role: "assistant",
      ...(input.review_links?.length
        ? { review_links: input.review_links }
        : {}),
      content: "",
      status: "pending",
      created_at: new Date(Date.now() + 1).toISOString(),
      updated_at: stamp,
      run_id: runId,
      client_request_id: input.client_request_id,
      context_snapshot_id: snapshotId,
      ...(sourceSnapshotId ? { source_inventory_version: 1 as const } : {}),
      ...(inference ? { inference } : {}),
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
    const key = `profiles/${this.profileId}/coach/context/${snapshotId}.json`;
    await this.bucket.put(key, JSON.stringify(snapshot));
    const rows = [
      this.query(
        `UPDATE chat_threads SET payload=json_set(payload,'$.match_ids',json(?),
          '$.goal_ids',json(?),'$.model',coalesce(?,json_extract(payload,'$.model')),
          '$.effort',CASE WHEN ? IS NULL THEN json_extract(payload,'$.effort') ELSE ? END,
          '$.active_run_id',?,'$.updated_at',?),active_run_id=?,lease_until=?,updated_at=?
        WHERE chat_threads.profile_id=(SELECT profile_id FROM current_profile)
          AND id=? AND active_run_id IS NULL AND NOT EXISTS (
            SELECT 1 FROM chat_messages WHERE chat_messages.profile_id=(SELECT profile_id FROM current_profile)
              AND thread_id=? AND request_id=? AND role='assistant'
          )`,
        JSON.stringify(input.match_ids),
        JSON.stringify(input.goal_ids),
        inference?.model ?? null,
        inference?.model ?? null,
        inference?.effort ?? null,
        runId,
        stamp,
        runId,
        Date.now() + LEASE_MS,
        stamp,
        thread.id,
        thread.id,
        input.client_request_id,
      ),
      ...[user, message].map((m) =>
        this.query(
          "INSERT INTO chat_messages(profile_id,id,thread_id,role,request_id,run_id,payload,created_at) SELECT (SELECT profile_id FROM current_profile),?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM chat_threads WHERE chat_threads.profile_id=(SELECT profile_id FROM current_profile) AND id=? AND active_run_id=?)",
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
      this.query(
        "INSERT INTO chat_snapshots(profile_id,id,thread_id,run_id,payload_key,created_at) SELECT (SELECT profile_id FROM current_profile),?,?,?,?,? WHERE EXISTS (SELECT 1 FROM chat_threads WHERE chat_threads.profile_id=(SELECT profile_id FROM current_profile) AND id=? AND active_run_id=?)",
        snapshotId,
        thread.id,
        runId,
        key,
        stamp,
        thread.id,
        runId,
      ),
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
    return { created: true, message, thread: (await this.thread(thread.id))! };
  }
  async progress(message: ChatMessage) {
    const updated = {
      ...message,
      status: "streaming" as const,
      updated_at: now(),
    };
    await this.query(
      "UPDATE chat_messages SET payload=? WHERE chat_messages.profile_id=(SELECT profile_id FROM current_profile) AND id=? AND EXISTS (SELECT 1 FROM chat_threads WHERE chat_threads.profile_id=(SELECT profile_id FROM current_profile) AND id=? AND active_run_id=?)",
      JSON.stringify(updated),
      message.id,
      message.thread_id,
      message.run_id,
    ).run();
  }
  async finish(
    message: ChatMessage,
    status: ChatMessage["status"],
    extra: Partial<ChatMessage> = {},
    providerThreadId?: string,
  ) {
    const thread = await this.thread(message.thread_id);
    if (!thread || thread.active_run_id !== message.run_id) return null;
    const stamp = now();
    const content = extra.content ?? message.content;
    const verifiedContent =
      message.source_inventory_version && message.context_snapshot_id
        ? verifyCoachCitations(
            content,
            inventorySources(
              await this.snapshot(message.context_snapshot_id, true),
              message.context_snapshot_id,
            ),
          )
        : content;
    const nextMessage = {
      ...message,
      ...extra,
      content: verifiedContent,
      status,
      updated_at: stamp,
    };
    const result = await this.db.batch([
      this.query(
        "UPDATE chat_messages SET payload=? WHERE chat_messages.profile_id=(SELECT profile_id FROM current_profile) AND id=? AND EXISTS (SELECT 1 FROM chat_threads WHERE chat_threads.profile_id=(SELECT profile_id FROM current_profile) AND id=? AND active_run_id=?)",
        JSON.stringify(nextMessage),
        message.id,
        message.thread_id,
        message.run_id,
      ),
      this.query(
        `UPDATE chat_threads SET payload=json_patch(json_set(
          json_remove(payload,'$.pending_coaching_followup'),'$.active_run_id',NULL,'$.updated_at',?
        ),?),active_run_id=NULL,lease_until=0,updated_at=?
        WHERE chat_threads.profile_id=(SELECT profile_id FROM current_profile) AND id=? AND active_run_id=?`,
        stamp,
        JSON.stringify(
          providerThreadId ? { provider_thread_id: providerThreadId } : {},
        ),
        stamp,
        message.thread_id,
        message.run_id,
      ),
      ...(status === "completed"
        ? []
        : [
            this.query(
              `DELETE FROM chat_proposals WHERE profile_id=(SELECT profile_id FROM current_profile)
         AND thread_id=? AND run_id=? AND json_extract(payload,'$.kind') IN ('followup','goal','plan')
         AND json_extract(payload,'$.status')='pending'
         AND EXISTS (SELECT 1 FROM chat_messages WHERE profile_id=(SELECT profile_id FROM current_profile)
           AND id=? AND json_extract(payload,'$.status')=?)`,
              message.thread_id,
              message.run_id,
              message.id,
              status,
            ),
          ]),
    ]);
    return result[0].meta.changes
      ? {
          message: nextMessage,
          thread: (await this.thread(message.thread_id))!,
        }
      : null;
  }
  async proposals(threadId: string): Promise<ChatProposal[]> {
    return (
      await this.query(
        "SELECT payload FROM chat_proposals WHERE chat_proposals.profile_id=(SELECT profile_id FROM current_profile) AND thread_id=? ORDER BY created_at,id",
        threadId,
      ).all<PayloadRow>()
    ).results.map((r) => JSON.parse(r.payload));
  }
  async proposal(id: string): Promise<ChatProposal | null> {
    const r = await this.query(
      "SELECT payload FROM chat_proposals WHERE chat_proposals.profile_id=(SELECT profile_id FROM current_profile) AND id=?",
      id,
    ).first<PayloadRow>();
    return r ? JSON.parse(r.payload) : null;
  }
  async saveProposal(value: ChatProposal) {
    await this.query(
      `INSERT INTO chat_proposals(profile_id,id,thread_id,run_id,payload,created_at)
       SELECT (SELECT profile_id FROM current_profile),?,?,?,?,?
       WHERE EXISTS (SELECT 1 FROM chat_threads WHERE profile_id=(SELECT profile_id FROM current_profile)
         AND id=? AND active_run_id=?)
       ON CONFLICT(profile_id,id) DO NOTHING`,
      value.id,
      value.thread_id,
      value.run_id,
      JSON.stringify(value),
      value.created_at,
      value.thread_id,
      value.run_id,
    ).run();
    const saved = await this.proposal(value.id);
    if (!saved) throw new HttpError(409, "El turno ya terminó.");
    return saved;
  }
  async rejectProposal(proposal: ChatProposal) {
    const rejected = {
      ...proposal,
      status: "rejected" as const,
      rejected_at: now(),
    };
    const result = await this.query(
      `UPDATE chat_proposals SET payload=? WHERE profile_id=(SELECT profile_id FROM current_profile)
       AND id=? AND payload=?`,
      JSON.stringify(rejected),
      proposal.id,
      JSON.stringify(proposal),
    ).run();
    return result.meta.changes ? rejected : null;
  }
  /** Publish the context, proposals, revision and optional title in one guarded batch. */
  async applyGoals(
    entries: { proposal: GoalProposal; goal: Goal }[],
    previous: CoachingContext | null,
    next: CoachingContext | null,
    options: {
      rename?: { thread: ChatThread; title: string; userTurn: number };
      sourceRun?: Pick<ChatThread, "id" | "active_run_id" | "title_revision">;
      confirmation?: { pending: ChatProposal; applied: ChatProposal };
      followup?: {
        threadId: string;
        previous: CoachingFollowup | null;
        next: CoachingFollowup | null;
      };
      assessmentSources?: { role: string; goalIds: string[]; manifest: string };
      profile?: { role: string; label?: string };
    } = {},
  ) {
    const {
      rename,
      sourceRun,
      confirmation,
      followup,
      assessmentSources,
      profile: profileDetails,
    } = options;
    if (!confirmation && !next)
      throw new Error("Missing context for Coach write");
    const stamp = now(),
      revisionId = crypto.randomUUID();
    const key = `profiles/${this.profileId}/context/${revisionId}.json`;
    const profile = "(SELECT profile_id FROM current_profile)";
    const previousJson = JSON.stringify(previous);
    const nextJson = JSON.stringify(next);
    const recordRevision =
      !!previous &&
      (!!profileDetails || entries.length > 0 || previousJson !== nextJson);
    const revisionsRow = await this.query(
      `SELECT value FROM app_meta WHERE profile_id=${profile} AND key='context_revisions'`,
    ).first<{ value: string }>();
    const revisions = [
      ...(revisionsRow ? JSON.parse(revisionsRow.value) : []),
      { id: revisionId, changed_at: stamp, payload_key: key },
    ].slice(-200);
    const predicates = [
      `(SELECT value FROM app_meta WHERE profile_id=${profile} AND key='context') IS ?`,
      `(SELECT value FROM app_meta WHERE profile_id=${profile} AND key='context_revisions') IS ?`,
      ...entries.map(
        () =>
          `coalesce((SELECT payload FROM chat_proposals WHERE profile_id=${profile} AND id=?), ?) = ?`,
      ),
    ];
    const values: unknown[] = [
      previous ? previousJson : null,
      revisionsRow?.value ?? null,
      ...entries.flatMap(({ proposal }) => {
        const payload = JSON.stringify(proposal);
        return [proposal.id, payload, payload];
      }),
    ];
    if (sourceRun) {
      predicates.push(
        `EXISTS (SELECT 1 FROM chat_threads WHERE profile_id=${profile} AND id=? AND active_run_id IS ?
          AND coalesce(json_extract(payload,'$.title_revision'),0)=?)`,
      );
      values.push(
        sourceRun.id,
        sourceRun.active_run_id,
        sourceRun.title_revision ?? 0,
      );
    }
    if (rename) {
      predicates.push(
        `EXISTS (SELECT 1 FROM chat_threads WHERE profile_id=${profile} AND id=?
          AND active_run_id IS ? AND json_extract(payload,'$.title_source')='automatic'
          AND coalesce(json_extract(payload,'$.title_revision'),0)=?
          AND coalesce(json_extract(payload,'$.title_auto_updates'),0)<2)`,
      );
      values.push(
        rename.thread.id,
        rename.thread.active_run_id,
        rename.thread.title_revision ?? 0,
      );
    }
    if (confirmation) {
      predicates.push(
        `EXISTS (SELECT 1 FROM chat_proposals WHERE profile_id=${profile} AND id=? AND payload=?)`,
      );
      values.push(
        confirmation.pending.id,
        JSON.stringify(confirmation.pending),
      );
    }
    if (followup) {
      predicates.push(`EXISTS (SELECT 1 FROM chat_threads WHERE profile_id=${profile}
        AND id=? AND json_extract(payload,'$.coaching_followup') IS ?)`);
      values.push(
        followup.threadId,
        followup.previous ? JSON.stringify(followup.previous) : null,
      );
    }
    if (assessmentSources) {
      predicates.push(`(${assessmentSourceManifest}) = ?`);
      values.push(
        assessmentSources.role,
        JSON.stringify(assessmentSources.goalIds),
        assessmentSources.manifest,
      );
    }
    const applied = entries.map(({ proposal, goal }) => ({
      proposal: {
        ...proposal,
        status: "applied" as const,
        goal_id: goal.id,
        applied_at: stamp,
      },
      goal,
    }));
    const guard = confirmation
      ? this.query(
          `INSERT INTO chat_proposals(profile_id,id,thread_id,run_id,payload,created_at)
           VALUES(${profile},?,?,?,(SELECT ? WHERE ${predicates.join(" AND ")}),?)
           ON CONFLICT(profile_id,id) DO UPDATE SET payload=excluded.payload`,
          confirmation.applied.id,
          confirmation.applied.thread_id,
          confirmation.applied.run_id,
          JSON.stringify(confirmation.applied),
          ...values,
          confirmation.applied.created_at,
        )
      : this.query(
          `INSERT INTO app_meta(profile_id,key,value,updated_at)
       VALUES(${profile},'context',(SELECT ? WHERE ${predicates.join(" AND ")}),?)
       ON CONFLICT(profile_id,key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at`,
          nextJson,
          ...values,
          stamp,
        );
    // A stale precondition violates NOT NULL and rolls back every statement.
    try {
      await this.db.batch([
        guard,
        ...(profileDetails
          ? [
              this.query(
                `UPDATE profiles SET role=?,label=coalesce(?,label) WHERE id=${profile}`,
                profileDetails.role,
                profileDetails.label ?? null,
              ),
            ]
          : []),
        ...(confirmation && recordRevision && next
          ? [
              this.query(
                `UPDATE app_meta SET value=?,updated_at=? WHERE profile_id=${profile} AND key='context'`,
                nextJson,
                stamp,
              ),
            ]
          : []),
        ...(recordRevision
          ? await payloadWrites(this.bucket, key, previousJson)
          : []),
        ...applied
          .filter(({ proposal }) => proposal.id !== confirmation?.applied.id)
          .map(({ proposal }) =>
            this.query(
              `INSERT INTO chat_proposals(profile_id,id,thread_id,run_id,payload,created_at)
             VALUES(${profile},?,?,?,?,?) ON CONFLICT(profile_id,id) DO UPDATE SET payload=excluded.payload`,
              proposal.id,
              proposal.thread_id,
              proposal.run_id,
              JSON.stringify(proposal),
              proposal.created_at,
            ),
          ),
        ...[...new Set(entries.map(({ proposal }) => proposal.thread_id))].map(
          (threadId) =>
            this.query(
              `UPDATE chat_threads SET payload=json_set(payload,'$.goal_ids',json(?))
             WHERE profile_id=${profile} AND id=?`,
              JSON.stringify(
                (next?.active_goals ?? [])
                  .filter(
                    (goal) =>
                      goal.status === "active" &&
                      (!goal.role || goal.role === entries[0].goal.role),
                  )
                  .slice(0, 30)
                  .map((goal) => goal.id),
              ),
              threadId,
            ),
        ),
        ...(rename
          ? [
              this.query(
                `UPDATE chat_threads SET payload=json_set(payload,'$.title',?,
             '$.title_revision',coalesce(json_extract(payload,'$.title_revision'),0)+1,
             '$.title_auto_updates',coalesce(json_extract(payload,'$.title_auto_updates'),0)+1,
             '$.title_auto_turn',?) WHERE profile_id=${profile} AND id=?`,
                rename.title,
                rename.userTurn,
                rename.thread.id,
              ),
            ]
          : []),
        ...(followup
          ? [
              this.query(
                `UPDATE chat_threads SET payload=json_patch(payload,json_object('coaching_followup',json(?)))
           WHERE profile_id=${profile} AND id=?`,
                JSON.stringify(followup.next),
                followup.threadId,
              ),
            ]
          : []),
        ...(recordRevision
          ? [
              this.query(
                `INSERT INTO app_meta(profile_id,key,value,updated_at)
           VALUES(${profile},'context_revisions',?,?)
           ON CONFLICT(profile_id,key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at`,
                JSON.stringify(revisions),
                stamp,
              ),
            ]
          : []),
      ]);
    } catch (error) {
      if (
        !(error instanceof Error) ||
        !/NOT NULL constraint failed: (app_meta\.value|chat_proposals\.payload)/.test(
          error.message,
        )
      )
        throw error;
      throw new HttpError(
        409,
        "El perfil cambió o la conversación se modificó durante la revisión.",
      );
    }
    return applied;
  }
  async backup(thread?: ChatThread, byteLimit?: number): Promise<ChatBackup> {
    const threads = thread ? [thread] : await this.listThreads();
    if (thread && byteLimit !== undefined) {
      const row = await this.query(
        `SELECT (
          SELECT coalesce(sum(length(CAST(payload AS BLOB))),0) FROM chat_messages
          WHERE profile_id=(SELECT profile_id FROM current_profile) AND thread_id=?
        ) + (
          SELECT coalesce(sum(length(CAST(payload AS BLOB))),0) FROM chat_proposals
          WHERE profile_id=(SELECT profile_id FROM current_profile) AND thread_id=?
        ) + (
          WITH resources AS (
            SELECT payload_key, source_batches FROM chat_snapshots
            WHERE profile_id=(SELECT profile_id FROM current_profile) AND thread_id=?
          ), keys AS (
            SELECT payload_key AS key FROM resources
            UNION ALL SELECT value FROM resources, json_each(source_batches)
          )
          SELECT coalesce(sum(length(bytes)),0) FROM keys JOIN payload_parts USING(key)
        ) AS bytes`,
        thread.id,
        thread.id,
        thread.id,
      ).first<{ bytes: number }>();
      if (row && row.bytes > byteLimit)
        throw new HttpError(
          413,
          "Una conversación supera el tamaño de un segmento.",
        );
    }
    const filter = thread ? " AND thread_id=?" : "";
    const args = thread ? [thread.id] : [];
    const messages = (
      await this.query(
        `SELECT payload FROM chat_messages WHERE chat_messages.profile_id=(SELECT profile_id FROM current_profile)${filter} ORDER BY created_at,id`,
        ...args,
      ).all<PayloadRow>()
    ).results.map((r) => JSON.parse(r.payload));
    const proposals = (
      await this.query(
        `SELECT payload FROM chat_proposals WHERE chat_proposals.profile_id=(SELECT profile_id FROM current_profile)${filter} ORDER BY created_at,id`,
        ...args,
      ).all<PayloadRow>()
    ).results.map((r) => JSON.parse(r.payload));
    const rows = (
      await this.query(
        `SELECT id,thread_id,run_id,payload_key,created_at,source_batches FROM chat_snapshots WHERE chat_snapshots.profile_id=(SELECT profile_id FROM current_profile)${filter} ORDER BY created_at`,
        ...args,
      ).all<{
        id: string;
        thread_id: string;
        run_id: string;
        payload_key: string;
        created_at: string;
        source_batches: string;
      }>()
    ).results;
    const objects = await getPayloads(
      this.bucket,
      rows.map((row) => row.payload_key),
    );
    const snapshots = await Promise.all(
      rows.map(async (row, index) => {
        const object = objects[index];
        if (!object)
          throw new HttpError(
            409,
            "Falta una instantánea de contexto; recupera el almacenamiento antes de exportar.",
          );
        const { payload_key: _, source_batches, ...meta } = row;
        return {
          ...meta,
          data: await this.snapshotWithToolSources(
            JSON.parse(await object.text()),
            source_batches,
            true,
          ),
        };
      }),
    );
    return {
      version: threads.some((t) => t.review) ? 2 : 1,
      threads,
      messages,
      proposals,
      snapshots,
    };
  }
  async prepareImport(
    backup: ChatBackup,
    matchIds: Set<string>,
    goalIds: Set<string>,
  ) {
    await validateChatBackupReferences(backup, matchIds, goalIds);
    const statements: D1PreparedStatement[] = [];
    const snapshots = new Map(
      backup.snapshots.map((snapshot) => [snapshot.id, snapshot.data]),
    );
    const reviewIds = new Set(
      backup.threads.filter((t) => t.review).map((t) => t.id),
    );
    const incomingIds = JSON.stringify(backup.threads.map((t) => t.id));
    const collisions = await this.query(
      "SELECT payload FROM chat_threads WHERE profile_id=(SELECT profile_id FROM current_profile) AND id IN (SELECT value FROM json_each(?))",
      incomingIds,
    ).all<PayloadRow>();
    const existing = new Map(
      collisions.results.map((row) => {
        const t = JSON.parse(row.payload) as ChatThread;
        return [t.id, t];
      }),
    );
    for (const thread of backup.threads) {
      const current = existing.get(thread.id);
      if (
        current &&
        JSON.stringify(current.review) !== JSON.stringify(thread.review)
      )
        throw new HttpError(
          409,
          "La conversación ya corresponde a otra revisión.",
        );
      const { provider_thread_id: _, ...rest } = thread;
      const restored = { ...rest, active_run_id: null };
      statements.push(
        this.query(
          "INSERT INTO chat_threads(profile_id,id,payload,active_run_id,lease_until,created_at,updated_at) VALUES((SELECT profile_id FROM current_profile),?,?,NULL,0,?,?) ON CONFLICT(profile_id,id) DO NOTHING",
          thread.id,
          JSON.stringify(restored),
          thread.created_at,
          thread.updated_at,
        ),
      );
    }
    for (const m of backup.messages) {
      const snapshot = (m.context_snapshot_id &&
        snapshots.get(m.context_snapshot_id)) as
        Record<string, unknown> | undefined;
      const traceable =
        m.role === "assistant" &&
        (m.source_inventory_version === 1 ||
          (snapshot?.schema_version === 3 && !!snapshot.source_inventory));
      const restored = {
        ...m,
        ...(traceable && {
          source_inventory_version: 1,
          content: verifyCoachCitations(
            m.content,
            m.context_snapshot_id
              ? inventorySources(snapshot ?? null, m.context_snapshot_id)
              : [],
          ),
        }),
        status: ["pending", "streaming"].includes(m.status)
          ? "interrupted"
          : m.status,
      };
      statements.push(
        this.query(
          // A review must never silently adopt a different answer on either unique key.
          // A NULL payload violates NOT NULL and rolls back the import atomically.
          `INSERT INTO chat_messages(profile_id,id,thread_id,role,request_id,run_id,payload,created_at) VALUES((SELECT profile_id FROM current_profile),?,?,?,?,?,?,?) ON CONFLICT ${
            reviewIds.has(m.thread_id)
              ? `DO UPDATE SET payload=CASE WHEN
          chat_messages.id=excluded.id AND chat_messages.thread_id=excluded.thread_id AND chat_messages.role=excluded.role
          AND chat_messages.request_id=excluded.request_id AND chat_messages.run_id=excluded.run_id
          AND json_extract(chat_messages.payload,'$.content')=json_extract(excluded.payload,'$.content')
          AND json_extract(chat_messages.payload,'$.status')=json_extract(excluded.payload,'$.status')
          THEN chat_messages.payload END`
              : "DO NOTHING"
          }`,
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
        this.query(
          "INSERT INTO chat_proposals(profile_id,id,thread_id,run_id,payload,created_at) VALUES((SELECT profile_id FROM current_profile),?,?,?,?,?) ON CONFLICT(profile_id,id) DO NOTHING",
          p.id,
          p.thread_id,
          p.run_id,
          JSON.stringify(p),
          p.created_at,
        ),
      );
    const existingSnapshots = new Map(
      backup.snapshots.length
        ? (
            await this.query(
              `SELECT id,thread_id,run_id FROM chat_snapshots
             WHERE profile_id=(SELECT profile_id FROM current_profile)
             AND id IN (SELECT value FROM json_each(?))`,
              JSON.stringify(backup.snapshots.map((snapshot) => snapshot.id)),
            ).all<{ id: string; thread_id: string; run_id: string }>()
          ).results.map((row) => [row.id, row] as const)
        : [],
    );
    for (const s of backup.snapshots) {
      const key = `profiles/${this.profileId}/coach/context/${s.id}.json`;
      const previous = existingSnapshots.get(s.id);
      if (
        previous &&
        (previous.thread_id !== s.thread_id || previous.run_id !== s.run_id)
      )
        throw new HttpError(
          409,
          "Una instantánea de la copia colisiona con evidencia de otro turno.",
        );
      if (!previous)
        statements.push(
          ...(await payloadWrites(this.bucket, key, JSON.stringify(s.data))),
        );
      statements.push(
        this.query(
          "INSERT INTO chat_snapshots(profile_id,id,thread_id,run_id,payload_key,created_at) VALUES((SELECT profile_id FROM current_profile),?,?,?,?,?) ON CONFLICT(profile_id,id) DO NOTHING",
          s.id,
          s.thread_id,
          s.run_id,
          key,
          s.created_at,
        ),
      );
    }
    return statements;
  }
}
