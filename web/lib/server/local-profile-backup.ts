import type { PracticeMatch } from "../domain/personal-records.ts";
import { validateImportReferences } from "./profile-import.ts";
import { MAX_BACKUP_STATEMENTS } from "../domain/backup-limits.ts";
import {
  parseDocument,
  validatePersonalReferences,
  record,
  ValidationError,
  type ImportDocument,
} from "../domain/importer.ts";
import type { Player, CoachingContext } from "../domain/types.ts";
import { restoreStatementCount } from "./backup.ts";
import {
  ChatRepository,
  validateChatBackupReferences,
} from "./chat-repository.ts";
import { HttpError, json } from "./http.ts";
import { D1PayloadStore } from "./payload-store.ts";
import { Repository } from "./repository.ts";
import {
  backupDigest,
  type BackupManifest,
  type BackupSection,
  encodeBackupSegment,
  MAX_BACKUP_SEGMENT_BYTES,
  MAX_BACKUP_SEGMENT_MATCHES,
  MAX_SEGMENTED_BACKUP_BYTES,
  parseBackupManifest,
  readBackupFrames,
  SEGMENTED_BACKUP_VERSION,
  verifyBackupSegment,
} from "./segmented-backup.ts";

interface BackupProgress {
  segments: number;
  bytes: number;
}
interface BackupResume {
  key: string;
  segments: number;
}

interface StagedBackup {
  write(index: number, bytes: Uint8Array): Promise<void>;
  read(index: number): Promise<Uint8Array<ArrayBuffer>>;
  close(point?: BackupProgress): Promise<void>;
}

export interface LocalBackupRuntime {
  stage(resume?: BackupResume): Promise<StagedBackup | undefined>;
  progress(key: string): BackupProgress | undefined;
  transaction<T>(
    mode: "read" | "write",
    visit: (db: D1Database) => Promise<T>,
  ): Promise<T>;
}
const utf8 = new TextEncoder();
const newline = utf8.encode("\n");

async function openStage(runtime: LocalBackupRuntime, resume?: BackupResume) {
  const stage = await runtime.stage(resume);
  if (!stage) throw new HttpError(409, "Ya hay una copia segmentada en curso.");
  return stage;
}

function backupRepository(db: D1Database, profileId: string, ownerId: string) {
  return new Repository(db, new D1PayloadStore(db), profileId, ownerId);
}

function requireBackupAccount(
  player: Player | null,
  account: BackupManifest["account"],
) {
  if (
    player &&
    (account.platform !== player.platform ||
      (account.puuid !== player.puuid &&
        !player.previous_puuids?.includes(account.puuid)))
  )
    throw new ValidationError("La copia pertenece a otro perfil.");
}

function parseBackupRecords(
  section: BackupSection,
  records: unknown[],
  player?: Player,
) {
  const base = {
    schema_version: 3,
    export_kind: "full_analysis",
    player,
    matches: [],
  };
  switch (section) {
    case "profile": {
      const row = record(records[0]);
      return parseDocument(
        {
          ...base,
          player: row.player,
          coaching_context: row.coaching_context,
          static_data: row.static_data,
          web_workspace: row.web_workspace,
        },
        { segment: true },
      );
    }
    case "matches":
      return parseDocument({ ...base, matches: records });
    case "rank":
      return parseDocument({ ...base, rank_history: records });
    case "annotations":
      return parseDocument(
        { ...base, web_annotations: records },
        { segment: true },
      );
    case "sessions":
      return parseDocument({ ...base, web_sessions: records });
    case "chat":
      if (records.length !== 1)
        throw new ValidationError(
          "El segmento de chat debe contener una conversación.",
        );
      return parseDocument({ ...base, web_coaching: records[0] });
  }
}

function backupRelations() {
  const matchIds = new Set<string>();
  const events = new Map<string, Set<string>>();
  const goalIds = new Set<string>();
  const annotationIds = new Set<string>();
  const practiceKeys = new Set<string>();
  const population = new Map<string, PracticeMatch>();
  const sessionIds = new Set<string>();
  const chatIds = new Set<string>();
  function addId(ids: Set<string>, id: string) {
    if (ids.has(id))
      throw new ValidationError(
        "La copia segmentada contiene registros duplicados.",
      );
    ids.add(id);
  }
  let context: CoachingContext | undefined;
  const finish = () => validatePersonalReferences(context, population, []);
  async function check(
    section: BackupSection,
    doc: ImportDocument,
    records: unknown[],
  ) {
    if (section === "profile") context = doc.context;
    if (section === "annotations")
      validatePersonalReferences(
        context,
        population,
        doc.annotations,
        practiceKeys,
      );
    if (section === "matches" && doc.matches.length !== records.length)
      throw new ValidationError(
        "La copia segmentada contiene partidas duplicadas.",
      );
    for (const goal of doc.context?.active_goals ?? []) goalIds.add(goal.id);
    for (const match of doc.matches) {
      addId(matchIds, match.match_id);
      const { game_start_timestamp, champion, role, queue_id, patch } = match;
      population.set(match.match_id, {
        game_start_timestamp,
        champion,
        role,
        queue_id,
        patch,
      });
      if (match.timeline?.events.length)
        events.set(
          match.match_id,
          new Set(match.timeline.events.map((event) => event.event_id)),
        );
    }
    for (const annotation of doc.annotations)
      addId(annotationIds, annotation.id);
    for (const session of doc.sessions) addId(sessionIds, session.id);
    validateImportReferences(
      doc,
      matchIds,
      goalIds,
      (matchId, eventId) => events.get(matchId)?.has(eventId) ?? false,
    );
    if (doc.chat) {
      if (doc.chat.threads.length !== 1)
        throw new ValidationError(
          "El segmento de chat debe contener una conversación.",
        );
      await validateChatBackupReferences(doc.chat, matchIds, goalIds);
      for (const thread of doc.chat.threads)
        addId(chatIds, "thread:" + thread.id);
      for (const message of doc.chat.messages)
        addId(chatIds, "message:" + message.id);
      for (const snapshot of doc.chat.snapshots)
        addId(chatIds, "snapshot:" + snapshot.id);
      for (const proposal of doc.chat.proposals)
        addId(chatIds, "proposal:" + proposal.id);
    }
  }
  return { check, finish };
}

export async function exportSegmentedProfile(
  runtime: LocalBackupRuntime,
  profileId: string,
  ownerId: string,
) {
  const stage = await openStage(runtime);
  try {
    const { header, count } = await runtime.transaction("read", async (db) => {
      const repo = backupRepository(db, profileId, ownerId);
      await repo.checkBackupMetadataSize("profile", MAX_BACKUP_SEGMENT_BYTES);
      const player = await repo.player();
      if (!player) throw new HttpError(400, "No hay datos para exportar.");
      const chat = new ChatRepository(db, new D1PayloadStore(db), profileId);
      const account = { platform: player.platform, puuid: player.puuid };
      const validateRelations = backupRelations();
      const segments: BackupManifest["segments"] = [];
      let total = 0;
      async function write(section: BackupSection, rows: unknown[]) {
        const { bytes, descriptor } = await encodeBackupSegment(
          section,
          account,
          rows,
        );
        const doc = parseBackupRecords(section, rows, player!);
        await validateRelations.check(section, doc, rows);
        if (restoreStatementCount(doc) > MAX_BACKUP_STATEMENTS)
          throw new HttpError(
            413,
            "Un segmento supera el límite de registros restaurables.",
          );
        total += bytes.byteLength + 1;
        if (total >= MAX_SEGMENTED_BACKUP_BYTES || segments.length >= 1024)
          throw new HttpError(
            413,
            "La copia segmentada supera el límite total.",
          );
        await stage.write(segments.length, bytes);
        segments.push(descriptor);
      }
      async function writeRows(section: BackupSection, rows: unknown[]) {
        const overhead = utf8.encode(
          JSON.stringify({ section, account, records: [] }),
        ).length;
        let size = overhead;
        let batch: unknown[] = [];
        for (const row of rows) {
          const rowSize = utf8.encode(JSON.stringify(row)).length;
          if (
            batch.length &&
            (size + rowSize + 1 > MAX_BACKUP_SEGMENT_BYTES ||
              batch.length === MAX_BACKUP_SEGMENT_MATCHES)
          ) {
            await write(section, batch);
            batch = [];
            size = overhead;
          }
          size += rowSize + (batch.length ? 1 : 0);
          batch.push(row);
        }
        if (batch.length) await write(section, batch);
      }
      await write("profile", [
        {
          player,
          coaching_context: await repo.context(),
          static_data: (await repo.meta("static_data")) || {},
          web_workspace: await repo.workspace(),
        },
      ]);
      for (let offset = 0; ;) {
        const page = await repo.backupMatchPage(
          MAX_BACKUP_SEGMENT_MATCHES,
          offset,
          MAX_BACKUP_SEGMENT_BYTES,
        );
        if (!page.length) break;
        await writeRows("matches", page);
        offset += page.length;
      }
      await repo.checkBackupMetadataSize("rank", MAX_BACKUP_SEGMENT_BYTES);
      await writeRows("rank", await repo.rankHistory());
      for (const section of ["annotations", "sessions"] as const) {
        for (let offset = 0; ;) {
          const page = await repo.backupRecordPage(
            section,
            MAX_BACKUP_SEGMENT_MATCHES,
            offset,
            MAX_BACKUP_SEGMENT_BYTES,
          );
          if (!page.length) break;
          await writeRows(section, page);
          offset += page.length;
        }
      }
      for (const thread of await chat.listThreads()) {
        const packet = await chat.backup(thread, MAX_BACKUP_SEGMENT_BYTES);
        packet.threads = packet.threads.map(
          ({ provider_thread_id: _, ...portable }) => ({
            ...portable,
            active_run_id: null,
          }),
        );
        packet.messages = packet.messages.map((message) =>
          message.status === "pending" || message.status === "streaming"
            ? { ...message, status: "interrupted" }
            : message,
        );
        await write("chat", [packet]);
      }
      validateRelations.finish();
      const header = utf8.encode(
        JSON.stringify({
          schema_version: SEGMENTED_BACKUP_VERSION,
          export_kind: "segmented_profile",
          account,
          segments,
        }),
      );
      parseBackupManifest(header);
      return { header, count: segments.length };
    });
    let position = -1;
    return new Response(
      new ReadableStream<Uint8Array>({
        async pull(controller) {
          try {
            if (position === count) {
              await stage.close();
              controller.close();
              return;
            }
            controller.enqueue(
              position === -1 ? header : await stage.read(position),
            );
            controller.enqueue(newline);
            position += 1;
          } catch (error) {
            await stage.close();
            controller.error(error);
          }
        },
        cancel: () => stage.close(),
      }),
      {
        headers: {
          "Cache-Control": "no-store",
          "Content-Type": "application/x-ndjson",
          "X-Content-Type-Options": "nosniff",
        },
      },
    );
  } catch (error) {
    await stage.close();
    throw error;
  }
}

function checkpointKey(profileId: string, id: string) {
  if (!/^[a-f0-9]{64}$/.test(id))
    throw new ValidationError("La huella del manifiesto no es válida.");
  return `${profileId}:${id}`;
}

export function segmentedBackupProgress(
  runtime: LocalBackupRuntime,
  profileId: string,
  id: string,
) {
  return json(
    runtime.progress(checkpointKey(profileId, id)) ?? { segments: 0, bytes: 0 },
  );
}

export async function restoreSegmentedProfile(
  runtime: LocalBackupRuntime,
  profileId: string,
  ownerId: string,
  request: Request,
  target: Player | null,
) {
  if (!request.body) throw new HttpError(400, "La solicitud está vacía.");
  if (
    Number(request.headers.get("content-length")) > MAX_SEGMENTED_BACKUP_BYTES
  )
    throw new HttpError(413, "La copia segmentada supera el límite total.");
  const backupId = request.headers.get("X-SoloQ-Backup-Id");
  const segments = Number(request.headers.get("X-SoloQ-Backup-From") || 0);
  if (!Number.isInteger(segments) || segments < 0 || (segments && !backupId))
    throw new ValidationError("La posición de reanudación no es válida.");
  const resume = backupId
    ? { key: checkpointKey(profileId, backupId), segments }
    : undefined;
  const stage = await openStage(runtime, resume);
  let manifest: BackupManifest | undefined;
  let index = segments;
  let savedBytes = 0;
  let point: BackupProgress | undefined;
  let rejected: ValidationError | undefined;
  try {
    for await (const bytes of readBackupFrames(request.body, segments)) {
      request.signal.throwIfAborted();
      if (rejected) continue;
      try {
        if (!manifest) {
          if (backupId && backupId !== (await backupDigest(bytes)))
            throw new ValidationError("La huella del manifiesto no coincide.");
          const incoming = parseBackupManifest(bytes);
          requireBackupAccount(target, incoming.account);
          manifest = incoming;
          savedBytes =
            bytes.length +
            1 +
            manifest.segments
              .slice(0, segments)
              .reduce((sum, segment) => sum + segment.bytes + 1, 0);
        } else {
          await verifyBackupSegment(manifest, index, bytes);
          await stage.write(index, bytes);
          index += 1;
          savedBytes += bytes.length + 1;
        }
      } catch (error) {
        if (!(error instanceof ValidationError)) throw error;
        // On Windows a TCP close with unread upload bytes can reset the
        // response. Finish reading the bounded frames without staging more.
        rejected = error;
      }
    }
    if (rejected) throw rejected;
    if (!manifest)
      throw new ValidationError("Falta el manifiesto de la copia.");
    const verified = manifest;
    return await runtime.transaction("write", async (db) => {
      const repo = backupRepository(db, profileId, ownerId);
      requireBackupAccount(await repo.player(), verified.account);
      const validateRelations = backupRelations();
      const counts = { imported: 0, updated: 0, excluded: 0 };
      let player: Player | undefined;
      for (let i = 0; i < verified.segments.length; i++) {
        request.signal.throwIfAborted();
        const segment = await verifyBackupSegment(
          verified,
          i,
          await stage.read(i),
        );
        const doc = parseBackupRecords(
          segment.section,
          segment.records,
          player,
        );
        if (segment.section === "profile") {
          if (
            doc.player.platform !== verified.account.platform ||
            doc.player.puuid !== verified.account.puuid
          )
            throw new ValidationError(
              "El segmento identifica una cuenta distinta de la copia.",
            );
          player = doc.player;
        }
        await validateRelations.check(segment.section, doc, segment.records);
        const result = await repo.importDocument(doc);
        counts.imported += result.imported;
        counts.updated += result.updated;
        counts.excluded += result.excluded;
      }
      request.signal.throwIfAborted();
      validateRelations.finish();
      return json(counts);
    });
  } catch (error) {
    if (
      request.signal.aborted ||
      (error as NodeJS.ErrnoException)?.code === "ECONNRESET"
    ) {
      if (!rejected && manifest && index)
        point = { segments: index, bytes: savedBytes };
      throw new HttpError(
        400,
        "Se interrumpió la transferencia de la copia segmentada.",
      );
    }
    throw error;
  } finally {
    // Cleanup can be retried on reopen, including after a successful commit.
    await stage.close(point).catch(() => undefined);
  }
}
