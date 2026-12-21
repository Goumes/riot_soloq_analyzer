import type { ChatMessage } from "../domain/chat.ts";
import type { ChatRepository } from "./chat-repository.ts";

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const stop = new Set(
  "para como cuando donde esto esta este esa ese una uno unos unas sobre tengo quiero puedo debo hacer antes despues ultima partida partidas objetivo objetivos chat anterior conversacion seguir ahora deberia acordamos retoma".split(
    " ",
  ),
);
export function memoryTerms(text: string) {
  return [...new Set(normalize(text).match(/[a-z]{4,}/g) ?? [])].filter(
    (term) => !stop.has(term),
  );
}
export function relevance(text: string, query: string) {
  const normalized = normalize(text);
  return memoryTerms(query).filter((term) => normalized.includes(term)).length;
}
export const asksForMemory = (query: string) =>
  /acordam|decidimos|record|recuerd|anterior|otro chat|retom|hablamos|dijiste|acepto|guardalo/i.test(
    normalize(query),
  );
const decision =
  /acord|decid|practic|plan|objetiv|prefier|recuerd|cambi|entren|me propongo/i;

/** Exact excerpts, never generated summaries. The original remains recoverable by message ID. */
export function messageExcerpt(
  message: ChatMessage,
  query: string,
  limit = 1400,
) {
  const content = message.content;
  let offset = 0;
  if (content.length > limit) {
    const candidates = content.split(/(?<=[.!?\n])\s+/).filter(Boolean);
    const best = candidates
      .map((text) => ({
        text,
        score: relevance(text, query) + (decision.test(text) ? 1 : 0),
      }))
      .sort((a, b) => b.score - a.score)[0];
    if (best?.score) offset = Math.max(0, content.indexOf(best.text) - 120);
  }
  return {
    message_id: message.id,
    role: message.role,
    source:
      message.role === "user"
        ? "player_statement"
        : "coach_statement_not_verified",
    content: content.slice(offset, offset + limit),
    ...(content.length > limit
      ? { excerpt: true, offset, total_characters: content.length }
      : {}),
  };
}
export function conversationMemory(messages: ChatMessage[], query: string) {
  const completed = messages.filter(
    (message) => message.status === "completed",
  );
  const recent = completed.slice(-6);
  const older = completed.slice(0, -6);
  // Keep decisions from outside the window, with user statements ahead of coach interpretations.
  const anchors = older
    .map((message, index) => ({
      message,
      index,
      score:
        relevance(message.content, query) * 3 +
        (decision.test(message.content) ? 2 : 0) +
        (message.role === "user" ? 1 : 0),
    }))
    .filter(({ score }) => score >= 3)
    .sort((a, b) => b.score - a.score || b.index - a.index)
    .slice(0, 6)
    .sort((a, b) => a.index - b.index)
    .map(({ message }) => messageExcerpt(message, query, 700));
  return {
    recent: recent.map((message) => messageExcerpt(message, query, 1600)),
    earlier_decisions: anchors,
    omitted_messages: completed.length - recent.length - anchors.length,
    retrieval:
      "get_conversation_memory recupera mensajes originales y decisiones de esta cuenta; los extractos no verifican hechos ni autorizan cambios.",
  };
}

export async function relatedDialogues(
  chats: ChatRepository,
  currentId: string,
  query: string,
) {
  const explicit = asksForMemory(query);
  if (!explicit && memoryTerms(query).length < 2) return [];
  const candidates = (await chats.listThreads()).filter(
    (thread) => !thread.review && thread.id !== currentId,
  );
  const ranked = candidates
    .map((thread, index) => ({
      thread,
      index,
      score: relevance(thread.title, query),
    }))
    .filter(({ score }) => explicit || score >= 2)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, 2);
  const result = [];
  for (const { thread } of ranked) {
    const messages = (await chats.messages(thread.id)).filter(
      (m) => m.status === "completed",
    );
    const rankedMessages = messages
      .map((message, index) => ({
        message,
        index,
        score:
          relevance(message.content, query) +
          (decision.test(message.content) ? 1 : 0),
      }))
      .sort((a, b) => b.score - a.score || b.index - a.index)
      .slice(0, 2)
      .sort((a, b) => a.index - b.index);
    if (rankedMessages.length)
      result.push({
        thread_id: thread.id,
        title: thread.title,
        messages: rankedMessages.map(({ message }) =>
          messageExcerpt(message, query, 1000),
        ),
      });
  }
  return result;
}

/** Bounded search/page over canonical, profile-scoped messages; no inference call or copied facts. */
export async function retrieveConversation(
  chats: ChatRepository,
  currentId: string,
  args: {
    query?: string;
    thread_id?: string;
    message_id?: string;
    offset?: number;
    limit?: number;
  },
) {
  const activeRun = (await chats.thread(currentId))?.active_run_id;
  const threads = args.thread_id
    ? [await chats.thread(args.thread_id)].filter((t) => t !== null)
    : await chats.listThreads();
  const records = [];
  for (const thread of threads) {
    for (const message of await chats.messages(thread.id)) {
      if (
        message.status !== "completed" ||
        (!!activeRun && message.run_id === activeRun) ||
        (args.message_id && message.id !== args.message_id)
      )
        continue;
      const score = relevance(message.content, args.query ?? "");
      if (
        args.query &&
        memoryTerms(args.query).length &&
        !score &&
        !args.message_id
      )
        continue;
      records.push({
        thread_id: thread.id,
        title: thread.title,
        message,
        score,
        current: thread.id === currentId,
      });
    }
  }
  records.sort(
    (a, b) =>
      b.score - a.score ||
      Number(b.current) - Number(a.current) ||
      b.message.created_at.localeCompare(a.message.created_at) ||
      b.message.id.localeCompare(a.message.id),
  );
  const offset = args.offset ?? 0,
    limit = args.limit ?? 4;
  if (args.message_id) {
    const record = records[0];
    if (!record) return { messages: [], next_offset: null };
    return {
      messages: [
        {
          thread_id: record.thread_id,
          title: record.title,
          message_id: record.message.id,
          role: record.message.role,
          source:
            record.message.role === "user"
              ? "player_statement"
              : "coach_statement_not_verified",
          content: record.message.content.slice(offset, offset + 6000),
          total_characters: record.message.content.length,
          offset,
        },
      ],
      next_offset:
        record.message.content.length > offset + 6000 ? offset + 6000 : null,
    };
  }
  return {
    total: records.length,
    messages: records.slice(offset, offset + limit).map((r) => ({
      thread_id: r.thread_id,
      title: r.title,
      ...messageExcerpt(r.message, args.query ?? "", 1400),
    })),
    next_offset: records.length > offset + limit ? offset + limit : null,
  };
}
