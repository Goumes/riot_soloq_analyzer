import type { ChatProposal, ChatThread } from "../domain/chat.ts";
import type { CoachingContext } from "../domain/types.ts";
import type { ChatRepository } from "./chat-repository.ts";
import { HttpError } from "./http.ts";

export async function versionOf(value: unknown) {
  const hash = new Uint8Array(
    await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(JSON.stringify(value)),
    ),
  );
  return Array.from(hash, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

type Draft =
  | Pick<Extract<ChatProposal, { kind: "plan" }>, "kind" | "plan" | "replaces">
  | Pick<Extract<ChatProposal, { kind: "workspace" }>, "kind" | "workspace">
  | Pick<
      Extract<ChatProposal, { kind: "followup" }>,
      "kind" | "followup" | "previous_followup"
    >;

export async function stageCoachMutation(
  chats: ChatRepository,
  thread: ChatThread,
  previous: CoachingContext | null,
  draft: Draft,
) {
  if (!thread.active_run_id) throw new HttpError(409, "El turno ya terminó.");
  const context_version = await versionOf(previous);
  const title_revision = thread.title_revision ?? 0;
  const id =
    "change-" +
    (await versionOf([
      thread.active_run_id,
      context_version,
      title_revision,
      draft,
    ]));
  const proposal = await chats.saveProposal({
    ...draft,
    id,
    context_version,
    title_revision,
    status: "pending",
    thread_id: thread.id,
    run_id: thread.active_run_id,
    created_at: new Date().toISOString(),
  });
  return {
    proposal,
    message:
      "Cambio preparado para revisión. El jugador debe confirmarlo en la conversación.",
  };
}
