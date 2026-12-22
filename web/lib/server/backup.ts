import { validateImportReferences } from "./profile-import.ts";
import {
  MAX_BACKUP_FILE_BYTES,
  MAX_BACKUP_STATEMENTS,
} from "../domain/backup-limits.ts";
import { parseDocument, type ImportDocument } from "../domain/importer.ts";
import { mergeRankHistory } from "../domain/rank.ts";
import {
  validateChatBackupReferences,
  type ChatRepository,
} from "./chat-repository.ts";
import { HttpError } from "./http.ts";
import { payloadPartCount } from "./payload-store.ts";
import { storedMatchDetail, type Repository } from "./repository.ts";

const utf8 = new TextEncoder();
const payloadStatements = (value: unknown) =>
  1 + payloadPartCount(utf8.encode(JSON.stringify(value)).byteLength);

export function restoreStatementCount(document: ImportDocument) {
  const chat = document.chat;
  // A fresh profile writes the profile row and four metadata records.
  return (
    5 +
    Object.keys(document.workspace ?? {}).length +
    mergeRankHistory([], document.rank_history).length +
    (document.annotations?.length ?? 0) +
    (document.sessions?.length ?? 0) +
    document.matches.reduce(
      (count, match) => count + payloadStatements(storedMatchDetail(match)),
      0,
    ) +
    (chat
      ? chat.threads.length +
        chat.messages.length +
        chat.proposals.length +
        chat.snapshots.reduce(
          (count, snapshot) => count + payloadStatements(snapshot.data),
          0,
        )
      : 0)
  );
}

export async function exportProfileBackup(
  repo: Repository,
  chats: ChatRepository,
) {
  const player = await repo.player();
  if (!player) throw new HttpError(400, "No hay datos para exportar.");
  const matches = await repo.backupMatches();
  const document = {
    schema_version: 3,
    export_kind: "full_analysis",
    generated_at: new Date().toISOString(),
    player,
    coaching_context: await repo.context(),
    matches,
    rank_history: await repo.rankHistory(),
    static_data: (await repo.meta("static_data")) || {},
    web_annotations: await repo.listAnnotations(),
    web_sessions: await repo.listSessions(),
    web_coaching: await chats.backup(),
    web_workspace: await repo.workspace(),
  };
  const serialized = utf8.encode(JSON.stringify(document));
  if (serialized.byteLength > MAX_BACKUP_FILE_BYTES)
    throw new HttpError(413, "La copia completa supera el límite de 25 MiB.");
  const parsed = parseDocument(document);
  const details = new Map(
    parsed.matches.map((match) => [match.match_id, match]),
  );
  const matchIds = new Set(details.keys());
  const goalIds = new Set(parsed.context?.active_goals.map((goal) => goal.id));
  validateImportReferences(
    parsed,
    matchIds,
    goalIds,
    (id, eventId) =>
      details
        .get(id)
        ?.timeline?.events.some((event) => event.event_id === eventId) ?? false,
  );
  if (parsed.chat)
    await validateChatBackupReferences(parsed.chat, matchIds, goalIds);
  if (restoreStatementCount(parsed) > MAX_BACKUP_STATEMENTS)
    throw new HttpError(
      413,
      "La copia completa supera el límite de registros restaurables.",
    );
  return new Response(serialized, {
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "application/json",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
