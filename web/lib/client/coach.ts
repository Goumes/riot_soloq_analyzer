import { ApiError, profileHeaders } from "./api.ts";
import type { ChatStreamEvent, CoachStatus } from "../domain/chat.ts";
import { PROFILE_HEADER } from "../domain/profiles.ts";

export type CoachConnection = CoachStatus;

export interface CoachLogin {
  login_id: string;
  auth_url?: string;
  verification_url?: string;
  user_code?: string;
}

export type CoachStreamEvent = ChatStreamEvent;

/** Decode each complete event, including UTF-8 characters split across chunks. */
export async function readCoachStream(
  response: Response,
  onEvent: (event: CoachStreamEvent) => void,
): Promise<void> {
  if (!response.ok) {
    let message =
      "El coach no pudo iniciar la respuesta. Tu pregunta se ha conservado.";
    try {
      const payload = (await response.json()) as {
        error?: unknown;
        message?: string;
      };
      if (typeof payload.error === "string") message = payload.error;
      else if (payload.message) message = payload.message;
    } catch {
      /* A proxy may return an HTML error page. */
    }
    throw new ApiError(response.status, message);
  }
  if (!response.body) throw new Error("No se recibió la respuesta del coach.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let terminal = false;
  function dispatch(line: string) {
    if (!line.trim()) return;
    let event: CoachStreamEvent;
    try {
      event = JSON.parse(line) as CoachStreamEvent;
    } catch {
      throw new Error(
        "La conexión devolvió una respuesta incompleta. Puedes recuperar la conversación.",
      );
    }
    if (terminal) return;
    if (!["start", "delta", "tool", "done", "error"].includes(event.type))
      return;
    onEvent(event);
    if (event.type === "done" || event.type === "error") terminal = true;
  }
  try {
    for (;;) {
      const { done, value } = await reader.read();
      buffer += done
        ? decoder.decode()
        : decoder.decode(value, { stream: true });
      if (buffer.length > 2_000_000)
        throw new Error(
          "La respuesta supera el tamaño admitido. Recupera la conversación guardada.",
        );
      let newline: number;
      while ((newline = buffer.indexOf("\n")) >= 0) {
        dispatch(buffer.slice(0, newline));
        buffer = buffer.slice(newline + 1);
      }
      if (terminal) {
        await reader.cancel();
        return;
      }
      if (done) break;
    }
    if (buffer.trim()) dispatch(buffer);
    if (!terminal)
      throw new Error(
        "Se interrumpió la conexión. La conversación se conserva; recupérala antes de continuar.",
      );
  } finally {
    reader.releaseLock();
  }
}

export async function sendCoachMessage(
  threadId: string,
  input: {
    content: string;
    match_ids: string[];
    goal_ids: string[];
    client_request_id: string;
  },
  onEvent: (event: CoachStreamEvent) => void,
  signal?: AbortSignal,
  profileId?: string,
) {
  const response = await fetch(
    `/api/coach/threads/${encodeURIComponent(threadId)}/messages`,
    {
      method: "POST",
      headers: {
        ...(profileId ? { [PROFILE_HEADER]: profileId } : profileHeaders()),
        "Content-Type": "application/json",
        Accept: "application/x-ndjson",
      },
      body: JSON.stringify(input),
      signal,
    },
  );
  await readCoachStream(response, onEvent);
}

export function officialLoginUrl(value?: string): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    const allowed = ["openai.com", "chatgpt.com"];
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      !allowed.some(
        (host) => url.hostname === host || url.hostname.endsWith(`.${host}`),
      )
    )
      return null;
    return url.href;
  } catch {
    return null;
  }
}
