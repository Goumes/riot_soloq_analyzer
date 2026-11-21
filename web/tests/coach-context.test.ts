import assert from "node:assert/strict";
import test from "node:test";
import {
  buildPlayerContext,
  coachingEvidence,
  compactMatch,
} from "../lib/server/coach-context.ts";
import {
  conversationMemory,
  retrieveConversation,
} from "../lib/server/coach-memory.ts";
import { Repository } from "../lib/server/repository.ts";
import { ChatRepository } from "../lib/server/chat-repository.ts";
import {
  createChatThread,
  runCoachTool,
  sendChatMessage,
  type ChatDependencies,
} from "../lib/server/chat.ts";
import { SQLiteD1, MemoryR2 } from "./helpers/storage.ts";
import { seedCoachScenario, seedExchange } from "./helpers/coach-scenario.ts";
import type { CoachBridge } from "../lib/server/chat-bridge.ts";
import type { ChatMessage } from "../lib/domain/chat.ts";
import { ProfilesRepository } from "../lib/server/profiles.ts";
import { defaultContext } from "../lib/domain/importer.ts";
import { DEFAULT_PROFILE_ID } from "../lib/domain/profiles.ts";

async function setup(t: { after(fn: () => void): void }, games = 40) {
  const db = new SQLiteD1(),
    bucket = new MemoryR2();
  t.after(() => db.close());
  const repo = new Repository(db.asD1(), bucket.asR2());
  const chats = new ChatRepository(db.asD1(), bucket.asR2());
  const seed = await seedCoachScenario(repo, games);
  const calls: Record<string, unknown>[] = [],
    work: Promise<unknown>[] = [];
  const bridge = {
    status: async () => ({
      connected: true,
      authenticated: true,
      auth_mode: "chatgpt",
      model_available: true,
      high_available: true,
    }),
    run: async () => null,
    turn: async (value: Record<string, unknown>) => {
      calls.push(value);
      return new Response(
        JSON.stringify({
          type: "done",
          text: "Respuesta sintética, sin hechos inventados.",
        }) + "\n",
      );
    },
  } as unknown as CoachBridge;
  const deps: ChatDependencies = {
    repository: repo,
    chats,
    bridge,
    appUrl: "http://127.0.0.1:5173",
    token: "private-test-token-12345678901234567890",
    keepAlive: (p) => work.push(p),
  };
  const thread = await createChatThread(deps, {});
  return { db, bucket, repo, chats, deps, thread, seed, calls, work };
}

test("new players get a usable first plan context without invented match observations", async (t) => {
  const { repo, thread, seed } = await setup(t, 0);
  await repo.setMeta("context", {
    ...seed.context,
    active_goals: [],
    hypotheses: [],
    coaching_history: [],
  });
  const value = await buildPlayerContext(
    repo,
    thread,
    "Prepara mi primer entrenamiento",
    [],
  );
  assert.equal(value.intent, "training");
  assert.deepEqual(value.focus_match_ids, []);
  assert.deepEqual(value.packet.active_goals, []);
  assert.deepEqual(value.packet.goal_progress, []);
  assert.ok(value.packet.training_options);
  assert.equal(value.packet.match_evidence, undefined);
});

test("general strategy avoids match data and unrelated dialogues while latest-match analysis keeps real evidence", async (t) => {
  const { repo, deps, thread, calls, work } = await setup(t);
  await (
    await sendChatMessage(deps, thread.id, {
      content: "¿Cómo funciona un freeze?",
      client_request_id: crypto.randomUUID(),
    })
  ).text();
  await Promise.all(work);
  assert.doesNotMatch(
    String(calls[0].prompt),
    /EUW1_|audit-hypothesis|review_sequences/,
  );
  assert.match(String(calls[0].instructions), /save_training_plan/);
  const match = await buildPlayerContext(
    repo,
    thread,
    "Analicemos mi última partida",
    [],
  );
  assert.deepEqual(match.focus_match_ids, ["EUW1_900039"]);
  const packet = JSON.stringify(match.packet);
  assert.match(packet, /review_sequences|snapshot/);
  assert.doesNotMatch(packet, /EUW1_900038|coaching_history|response_contract/);
  assert.ok(packet.length < 25000);
  const full = await repo.match("EUW1_900039");
  assert.deepEqual(compactMatch(full!).metrics, full!.metrics);
});

test("followups keep their original match when a newer match arrives, with fresh annotations", async (t) => {
  const { repo, thread, seed } = await setup(t);
  const newer = structuredClone(seed.matches[0]);
  newer.match_id = "EUW1_999999";
  newer.game_start_timestamp = 1799900000000;
  await repo.saveMatch(newer);
  const stamp = new Date().toISOString();
  await repo.saveAnnotation({
    id: "fresh-reflection",
    match_id: "EUW1_900039",
    event_id: null,
    goal_id: null,
    timestamp_seconds: 990,
    kind: "reflection",
    body: "No sabía dónde estaba el jungla.",
    exercise_applied: false,
    vod_url: null,
    vod_offset_seconds: 0,
    created_at: stamp,
    updated_at: stamp,
  });
  const followup = await buildPlayerContext(
    repo,
    thread,
    "¿Qué debería haber hecho?",
    [],
    ["EUW1_900039"],
  );
  assert.deepEqual(followup.focus_match_ids, ["EUW1_900039"]);
  assert.match(
    JSON.stringify(followup.packet),
    /No sabía dónde estaba el jungla/,
  );
  assert.equal(followup.packet.match_evidence, undefined);
  const latest = await buildPlayerContext(
    repo,
    { ...thread, match_ids: ["EUW1_900039"] },
    "Analiza mi última partida",
    [],
    followup.focus_match_ids,
  );
  assert.deepEqual(latest.focus_match_ids, ["EUW1_999999"]);
  const note = await buildPlayerContext(
    repo,
    thread,
    "He añadido una reflexión a ese evento",
    [],
    followup.focus_match_ids,
  );
  assert.match(JSON.stringify(note.packet.match_evidence), /fresh-reflection/);
});

test("goal tracking counts practice declarations, preserves uncertainty and refreshes changed training", async (t) => {
  const { repo, thread, seed } = await setup(t);
  const before = await buildPlayerContext(
    repo,
    thread,
    "¿Cómo va mi objetivo?",
    [],
  );
  const progress = before.packet.goal_progress as {
    count: number;
    applied: number;
    review_due: boolean;
  }[];
  assert.equal(progress[0].count, 5);
  assert.equal(progress[0].applied, 0);
  assert.equal(progress[0].review_due, true);
  assert.match(
    JSON.stringify(before.packet.goal_metrics),
    /current|previous|enough/,
  );
  const changed = structuredClone(seed.context);
  changed.player_profile.main_role = "MIDDLE";
  changed.active_goals[0].status = "retired";
  changed.active_goals.push({
    id: "mid-goal",
    status: "active",
    role: "MIDDLE",
    focus: "Preparar la vuelta a base",
    monitor_metrics: [],
    after_game_start_timestamp: 0,
  });
  await repo.setMeta("context", changed);
  const after = await buildPlayerContext(
    repo,
    thread,
    "¿Cómo va mi entrenamiento?",
    [],
  );
  assert.match(JSON.stringify(after.packet.active_goals), /mid-goal/);
  assert.doesNotMatch(
    JSON.stringify(after.packet.active_goals),
    /audit-survival/,
  );
  assert.equal((after.packet.goal_progress as { count: number }[])[0].count, 0);
});

test("historical comparison uses disjoint earlier observations with explicit scope", async (t) => {
  const { repo, thread } = await setup(t);
  const value = await buildPlayerContext(
    repo,
    thread,
    "¿He mejorado respecto a mis partidas anteriores?",
    [],
  );
  const comparison = value.packet.comparison as {
    current: { match_ids: string[] };
    reference: { match_ids: string[] };
    overlap: number;
    scope: { champion: string };
  };
  assert.equal(comparison.overlap, 0);
  assert.equal(comparison.scope.champion, "Xayah");
  assert.ok(
    comparison.current.match_ids.every(
      (id) => !comparison.reference.match_ids.includes(id),
    ),
  );
});

test("a prepared comparison sends the two displayed matches in order and only the selected training", async (t) => {
  const { repo, thread, seed } = await setup(t, 10);
  const selected = {
    ...seed.context.active_goals[0],
    id: "late-survival",
    focus: "Sobrevivir desde el minuto 20",
    skill: "late_survival",
    monitor_metrics: ["deaths_per_10min_after_20"],
  };
  await repo.setMeta("context", {
    ...seed.context,
    active_goals: [...seed.context.active_goals, selected],
  });
  const pair = ["EUW1_900001", "EUW1_900008"];
  const value = await buildPlayerContext(
    repo,
    { ...thread, match_ids: pair, goal_ids: [selected.id] },
    "Explícame el riesgo al comparar estas dos partidas seleccionadas.",
    [],
  );
  assert.deepEqual(value.focus_match_ids, pair);
  assert.deepEqual(
    (value.packet.match_briefs as { match_id: string }[]).map(
      (m) => m.match_id,
    ),
    pair,
  );
  assert.deepEqual(value.packet.selected_goal_ids, [selected.id]);
  assert.doesNotMatch(
    JSON.stringify(value.packet),
    /audit-survival|audit-hypothesis/,
  );
  assert.equal(value.packet.comparison, undefined);
});

test("long multi-topic conversations retain earlier player decisions as attributed quotes, with bounded input", () => {
  const messages = Array.from({ length: 80 }, (_, i) => ({
    id: `message-${i}`,
    role: i % 2 ? "assistant" : "user",
    status: "completed",
    content:
      i === 0
        ? "Decidimos practicar dejar de perseguir sin saber dónde está el jungla."
        : i === 1
          ? "Creo que tu problema son las persecuciones; es una hipótesis."
          : "Hablamos de volver a base después de empujar la oleada. ".repeat(
              60,
            ),
  })) as ChatMessage[];
  const memory = conversationMemory(
    messages,
    "¿Qué debería recordar al perseguir?",
  );
  assert.ok(
    memory.earlier_decisions.some(
      (m) => m.message_id === "message-0" && m.source === "player_statement",
    ),
  );
  assert.ok(
    memory.recent.every(
      (m) => m.role === "user" || m.source === "coach_statement_not_verified",
    ),
  );
  assert.ok(memory.omitted_messages > 0);
  assert.ok(JSON.stringify(memory).length < 16000);
});

test("old messages can be recovered completely, including text beyond the excerpt boundary", async (t) => {
  const { chats, thread } = await setup(t, 0);
  const text =
    "Inicio de la decisión. " +
    "x".repeat(8500) +
    " Decidimos conservar el objetivo de farmear.";
  await seedExchange(chats, thread, text, "Es sólo una propuesta del coach.");
  const user = (await chats.messages(thread.id)).find(
    (m) => m.role === "user",
  )!;
  const first = await retrieveConversation(chats, thread.id, {
    message_id: user.id,
  });
  assert.equal(first.next_offset, 6000);
  const second = await retrieveConversation(chats, thread.id, {
    message_id: user.id,
    offset: 6000,
  });
  assert.equal(first.messages[0].content + second.messages[0].content, text);
  assert.equal(second.next_offset, null);
});

test("two accounts cannot share selected matches, goals, snapshots or retrieved dialogue", async (t) => {
  const { db, bucket, repo, chats, thread } = await setup(t);
  await seedExchange(
    chats,
    thread,
    "Mi decisión privada: practicar con Xayah.",
    "Consejo privado de ADC.",
  );
  const player = {
    riot_id: "OtherMid#TEST",
    puuid: "other-mid-player",
    platform: "euw1",
    regional_routing: "europe",
  };
  const midContext = defaultContext(player, "MIDDLE");
  midContext.active_goals = [
    {
      id: "mid-only",
      status: "active",
      role: "MIDDLE",
      focus: "Preparar la vuelta a base",
    },
  ];
  const created = await new ProfilesRepository(db.asD1(), bucket.asR2()).create(
    {
      label: "Entrenamiento de mid",
      role: "MIDDLE",
      document: {
        schema_version: 3,
        player,
        matches: [],
        coaching_context: midContext,
      },
    },
  );
  const profile = created.id;
  const other = new Repository(db.asD1(), bucket.asR2(), profile);
  const otherChats = new ChatRepository(db.asD1(), bucket.asR2(), profile);
  assert.notEqual(profile, DEFAULT_PROFILE_ID);
  assert.equal(await other.match("EUW1_900039"), null);
  assert.equal(await otherChats.thread(thread.id), null);
  assert.deepEqual(
    (await retrieveConversation(otherChats, thread.id, { query: "Xayah" }))
      .messages,
    [],
  );
  const snapshot = (await chats.backup()).snapshots[0];
  assert.equal(await otherChats.snapshot(snapshot.id), null);
  assert.equal((await repo.listMatches()).length, 40);
  const otherContext = await buildPlayerContext(
    other,
    { match_ids: [], goal_ids: [] },
    "¿Cómo va mi objetivo?",
    [],
  );
  assert.match(JSON.stringify(otherContext.packet), /OtherMid|mid-only/);
  assert.doesNotMatch(
    JSON.stringify(otherContext.packet),
    /audit-survival|Consejo privado|ContextAudit/,
  );
});

test("event lookup and pagination preserve traceable IDs, timestamps, samples and human links", async (t) => {
  const { repo } = await setup(t);
  const detail = (await repo.match("EUW1_900039"))!;
  const event = detail.timeline!.events.find(
    (e) => e.type === "CHAMPION_KILL",
  )!;
  const result = await coachingEvidence(repo, detail.match_id, {
    event_id: event.event_id,
  });
  assert.ok(result && "events" in result && result.events);
  assert.equal(result.events[0].event_id, event.event_id);
  assert.equal(result.events[0].timestamp_seconds, event.timestamp_seconds);
  assert.ok(
    result!.citations.some(
      (r) => r.id === event.event_id && r.href.startsWith("soloq://reference/"),
    ),
  );
  const page = await coachingEvidence(repo, detail.match_id, {
    offset: 0,
    limit: 1,
  });
  assert.ok(page && "events" in page && page.events);
  assert.equal(page.events.length, 1);
  assert.equal(page!.next_offset, 1);
});

test("a missing or invalid timeline stays explicitly unavailable instead of supplying invented events", async (t) => {
  const { repo, thread, seed } = await setup(t, 1);
  await repo.saveMatch({
    ...seed.matches[0],
    timeline: null,
    timeline_available: false,
  });
  const value = await buildPlayerContext(
    repo,
    thread,
    "Analiza mi última partida",
    [],
  );
  assert.match(
    JSON.stringify(value.packet.match_evidence),
    /timeline_unavailable/,
  );
  assert.doesNotMatch(
    JSON.stringify(value.packet.match_evidence),
    /CHAMPION_KILL/,
  );
});

test("match tools paginate history and recover original fields without embedding every timeline", async (t) => {
  const { repo, deps, chats, thread } = await setup(t);
  await chats.beginTurn(
    thread,
    {
      content: "Revisemos el historial",
      client_request_id: crypto.randomUUID(),
      match_ids: [],
      goal_ids: [],
    },
    {},
  );
  const first = (await runCoachTool(deps, thread.id, "list_matches", {
    limit: 10,
  })) as unknown as { match_id: string }[];
  const second = (await runCoachTool(deps, thread.id, "list_matches", {
    limit: 10,
    offset: 10,
  })) as unknown as { match_id: string }[];
  assert.ok(first.every((m) => !second.some((n) => n.match_id === m.match_id)));
  assert.ok(JSON.stringify(first).length < 10000);
  const original = (await repo.match(first[0].match_id))!;
  const result = (await runCoachTool(deps, thread.id, "get_match", {
    match_id: original.match_id,
    section: "details",
    field: "checkpoint_deltas",
  })) as { content: string };
  assert.deepEqual(JSON.parse(result.content), original.checkpoint_deltas);
  const context = (await repo.context())!;
  context.active_goals[0].status = "retired";
  context.custom_preferences = {
    practice: "Sesiones cortas, con una sola decisión por partida.",
  };
  await repo.setMeta("context", context);
  const archived = (await runCoachTool(
    deps,
    thread.id,
    "get_coaching_context",
    { section: "goals" },
  )) as unknown as { records: { status: string }[] };
  assert.equal(archived.records[0].status, "retired");
  const custom = (await runCoachTool(deps, thread.id, "get_coaching_context", {
    section: "details",
    field: "custom_preferences",
  })) as { content: string };
  assert.deepEqual(JSON.parse(custom.content), context.custom_preferences);
});
