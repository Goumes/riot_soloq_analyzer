/** Synthetic, repeatable context audit; no player exports or credentials. */
import { readFileSync } from "node:fs";
import {
  defaultContext,
  normalizeMatch,
  parseDocument,
} from "../../lib/domain/importer.ts";
import { normalizeRiotMatch } from "../../lib/domain/riot-normalizer.ts";
import type { Repository } from "../../lib/server/repository.ts";
import type { ChatRepository } from "../../lib/server/chat-repository.ts";
import type { ChatThread } from "../../lib/domain/chat.ts";

export const auditPlayer = {
  riot_id: "ContextAudit#TEST",
  puuid: "player-1",
  platform: "euw1",
  regional_routing: "europe",
};
export async function seedCoachScenario(repository: Repository, games = 40) {
  const fixture = JSON.parse(
    readFileSync(
      new URL("../fixtures/riot-parity.json", import.meta.url),
      "utf8",
    ),
  );
  const original = normalizeMatch(
    await normalizeRiotMatch(
      fixture.raw_match,
      fixture.raw_timeline,
      auditPlayer,
    ),
    auditPlayer,
  );
  const matches = Array.from({ length: games }, (_, i) => {
    const match = JSON.parse(
      JSON.stringify(original).replaceAll(
        original.match_id,
        `EUW1_${900000 + i}`,
      ),
    );
    match.game_start_timestamp = 1793300000000 + i * 3600000;
    return match;
  });
  const context = defaultContext(auditPlayer);
  context.active_goals = [
    {
      id: "audit-survival",
      focus: "Elegir cuándo dejar de perseguir",
      exercise:
        "Después de ganar una pelea, comprueba dónde pueden estar los rivales antes de seguir avanzando.",
      status: "active",
      role: "BOTTOM",
      review_after_games: 5,
      after_game_start_timestamp: 1793300000000 + 34 * 3600000,
      monitor_metrics: ["deaths_after_14"],
      success_criterion:
        "Revisar una jugada y explicar qué sabías del jungla rival.",
    },
  ];
  context.hypotheses = [
    {
      id: "audit-hypothesis",
      text: "Quizá sigo peleando sin saber dónde está el jungla",
      status: "unverified",
    },
  ];
  context.coaching_history = Array.from({ length: 8 }, (_, i) => ({
    id: `audit-history-${i}`,
    date: `2026-10-${10 + i}`,
    observation:
      "Revisar cuándo seguir después de una pelea. La victoria por sí sola no verifica el ejercicio.",
    decisions: ["Comprobar dónde están los enemigos antes de perseguir."],
  }));
  await repository.importDocument(
    parseDocument({
      schema_version: 3,
      player: auditPlayer,
      matches,
      coaching_context: context,
    }),
  );
  return { matches, context };
}
export async function seedExchange(
  chats: ChatRepository,
  thread: ChatThread,
  question: string,
  answer: string,
) {
  const start = await chats.beginTurn(
    (await chats.thread(thread.id))!,
    {
      content: question,
      client_request_id: crypto.randomUUID(),
      match_ids: thread.match_ids,
      goal_ids: thread.goal_ids,
    },
    { synthetic: true },
  );
  await chats.finish(start.message, "completed", { content: answer });
  return start.message.id;
}
