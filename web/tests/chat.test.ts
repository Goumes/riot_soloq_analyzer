import {
  TEST_ADVANCED_MODEL,
  TEST_MODEL,
  TEST_EFFORT,
  TEST_MODELS,
} from "./helpers/coach-models.ts";
import { decideCoachProposal } from "../lib/server/coach-plan.ts";
import { D1PayloadStore } from "../lib/server/payload-store.ts";
import assert from "node:assert/strict";
import test from "node:test";
import {
  chatBackupSchema,
  canAttachReplayImages,
  chatMessageInputSchema,
  type ChatProposal,
  type CoachStatus,
} from "../lib/domain/chat.ts";
import { defaultContext, parseDocument } from "../lib/domain/importer.ts";
import { Repository } from "../lib/server/repository.ts";
import { ProfilesRepository } from "../lib/server/profiles.ts";
import { ChatRepository } from "../lib/server/chat-repository.ts";
import {
  HttpCoachBridge,
  bridgeEvents,
  type CoachBridge,
} from "../lib/server/chat-bridge.ts";
import {
  chatDetail,
  cancelChat,
  completeChatRun,
  createChatThread,
  runCoachTool,
  sendChatMessage,
  type ChatDependencies,
} from "../lib/server/chat.ts";
import { handleChatApi, validCoachToken } from "../lib/server/chat-api.ts";
import { MemoryR2, SQLiteD1 } from "./helpers/storage.ts";
import { unavailableCoachUsage } from "../lib/domain/usage.ts";
import {
  evolutionSourceVersion,
  currentReviewDefinition,
} from "../lib/domain/training-review.ts";
import { mergeChatThread } from "../lib/domain/chat.ts";

const player = {
  riot_id: "Synthetic#TEST",
  puuid: "player-1",
  platform: "euw1",
  regional_routing: "europe",
};
const sample = {
  match_id: "EUW1_1",
  kills: 3,
  deaths: 2,
  assists: 7,
  participant_id: 1,
  team_id: 100,
  game_duration_seconds: 1800,
  game_start_timestamp: 1793300000000,
  win: true,
  champion: "Xayah",
  role: "BOTTOM",
  patch: "16.21",
  timeline: null,
};
const encoder = new TextEncoder();
function ndjson(events: Record<string, unknown>[]) {
  return new Response(events.map((e) => JSON.stringify(e)).join("\n") + "\n");
}
class Bridge implements CoachBridge {
  async recover() {
    return { ok: true };
  }
  async cancelLogin() {
    return { ok: true };
  }
  async usage() {
    return unavailableCoachUsage();
  }
  calls: Record<string, unknown>[] = [];
  retained: Record<string, unknown> | null = null;
  reply: (value: Record<string, unknown>) => Promise<Response> = async () =>
    ndjson([
      { type: "thread", thread_id: "provider-thread" },
      { type: "delta", text: "Revisa " },
      { type: "delta", text: "la salida." },
      { type: "done", text: "Revisa la salida.", thread_id: "provider-thread" },
    ]);
  available = true;
  async status(): Promise<CoachStatus> {
    return {
      connected: true,
      authenticated: true,
      auth_mode: "chatgpt",
      models: this.available ? TEST_MODELS : [],
    };
  }
  async login() {
    return { login_id: "login" };
  }
  async logout() {
    return { ok: true };
  }
  async turn(value: Record<string, unknown>) {
    this.calls.push(value);
    return this.reply(value);
  }
  async cancel() {
    return { ok: true };
  }
  async run() {
    return this.retained;
  }
}
async function setup(t: { after(fn: () => void): void }) {
  const db = new SQLiteD1(),
    bucket = new MemoryR2(),
    repository = new Repository(db.asD1(), bucket.asR2()),
    chats = new ChatRepository(db.asD1(), bucket.asR2()),
    bridge = new Bridge(),
    work: Promise<unknown>[] = [];
  t.after(() => db.close());
  const context = defaultContext(player);
  context.active_goals = [
    {
      id: "protect",
      focus: "Conservar ventajas",
      exercise: "Revisar cada salida",
      status: "active",
      review_after_games: 5,
    },
  ];
  await repository.importDocument(
    parseDocument({
      schema_version: 3,
      player,
      matches: [sample],
      coaching_context: context,
    }),
  );
  const deps: ChatDependencies = {
    repository,
    chats,
    bridge,
    appUrl: "http://127.0.0.1:5173",
    token: "test-coach-token-12345678901234567890",
    keepAlive: (promise) => work.push(promise),
  };
  return { db, bucket, repository, chats, bridge, deps, work };
}
async function decide(deps: ChatDependencies, id: string, reject = false) {
  return decideCoachProposal(
    deps,
    id,
    { profile_id: deps.chats.profileId, version: id },
    reject,
  );
}

async function stage(
  deps: ChatDependencies,
  threadId: string,
  tool: string,
  input: unknown,
) {
  return (await runCoachTool(deps, threadId, tool, input)) as {
    proposal?: ChatProposal;
  };
}

async function confirmTool(
  deps: ChatDependencies,
  threadId: string,
  tool: string,
  input: unknown,
) {
  const { proposal } = await stage(deps, threadId, tool, input);
  return proposal ? decide(deps, proposal.id) : undefined;
}

const question = {
  content: "¿Cómo protejo mi ventaja?",
  client_request_id: "request-123",
};

test("a coaching turn stores its exact context, streams tokens and deduplicates a completed retry", async (t) => {
  const { deps, chats, bridge, work } = await setup(t),
    thread = await createChatThread(deps, {});
  assert.deepEqual(thread.goal_ids, ["protect"]);
  const response = await sendChatMessage(deps, thread.id, question),
    events = (await response.text())
      .trim()
      .split("\n")
      .map((s) => JSON.parse(s));
  await Promise.all(work);
  assert.deepEqual(
    events.map((e) => e.type),
    ["start", "delta", "delta", "done"],
  );
  assert.equal(bridge.calls.length, 1);
  assert.equal(bridge.calls[0].model, TEST_MODEL);
  assert.equal(bridge.calls[0].effort, TEST_EFFORT);
  assert.equal(
    bridge.calls[0].tool_callback_url,
    "http://127.0.0.1:5173/api/coach/tools",
  );
  assert.match(String(bridge.calls[0].prompt), /Conservar ventajas/);
  assert.doesNotMatch(String(bridge.calls[0].prompt), /test-coach-token/);
  const messages = await chats.messages(thread.id);
  assert.equal(messages.length, 2);
  assert.equal(messages[0].role, "user");
  assert.equal(messages[1].content, "Revisa la salida.");
  assert.equal(messages[1].status, "completed");
  const backup = await chats.backup();
  assert.equal(backup.snapshots.length, 1);
  assert.equal(
    (backup.snapshots[0].data as { question: string }).question,
    question.content,
  );
  const retry = await sendChatMessage(deps, thread.id, question);
  assert.equal(JSON.parse((await retry.text()).trim()).type, "done");
  assert.equal(bridge.calls.length, 1);
  assert.equal((await chats.messages(thread.id)).length, 2);
  await assert.rejects(
    sendChatMessage(deps, thread.id, {
      ...question,
      content: "Una pregunta diferente",
    }),
    /identificador/,
  );
});

test("a dropped browser stream does not cancel background completion or central persistence", async (t) => {
  const { deps, chats, bridge, work } = await setup(t),
    thread = await createChatThread(deps, {});
  let provider!: ReadableStreamDefaultController<Uint8Array>;
  bridge.reply = async () =>
    new Response(
      new ReadableStream<Uint8Array>({
        start(c) {
          provider = c;
        },
      }),
    );
  const response = await sendChatMessage(deps, thread.id, question);
  await response.body!.cancel();
  await Promise.resolve();
  provider.enqueue(
    encoder.encode(
      JSON.stringify({ type: "delta", text: "Sigue tu plan." }) + "\n",
    ),
  );
  provider.enqueue(
    encoder.encode(
      JSON.stringify({ type: "done", text: "Sigue tu plan." }) + "\n",
    ),
  );
  provider.close();
  await Promise.all(work);
  assert.equal((await chats.messages(thread.id))[1].status, "completed");
  assert.equal((await chats.thread(thread.id))!.active_run_id, null);
});

test("an authenticated terminal callback commits a disconnected run exactly once", async (t) => {
  const { deps, chats } = await setup(t),
    thread = await createChatThread(deps, {});
  const start = await chats.beginTurn(
    thread,
    { ...question, match_ids: [], goal_ids: ["protect"] },
    { test: "snapshot" },
  );
  const value = {
    thread_id: thread.id,
    status: "completed" as const,
    text: "Tu ejercicio es revisar la salida.",
    provider_thread_id: "retained-provider-thread",
  };
  await completeChatRun(deps, start.message.run_id!, value);
  await completeChatRun(deps, start.message.run_id!, {
    ...value,
    text: "must not overwrite",
  });
  assert.equal((await chats.messages(thread.id))[1].content, value.text);
  assert.equal(
    (await chats.thread(thread.id))!.provider_thread_id,
    "retained-provider-thread",
  );
});

test("a provider completion callback racing ahead of streamed done still emits done", async (t) => {
  const { deps, chats, bridge, work } = await setup(t),
    thread = await createChatThread(deps, {});
  bridge.reply = async (value) => {
    await completeChatRun(deps, String(value.run_id), {
      thread_id: thread.id,
      status: "completed",
      text: "Respuesta guardada por callback",
    });
    return ndjson([{ type: "done", text: "Respuesta guardada por callback" }]);
  };
  const response = await sendChatMessage(deps, thread.id, question),
    events = (await response.text())
      .trim()
      .split("\n")
      .map((s) => JSON.parse(s));
  await Promise.all(work);
  assert.deepEqual(
    events.map((e) => e.type),
    ["start", "done"],
  );
  assert.equal((await chats.messages(thread.id))[1].status, "completed");
});

test("concurrent terminal callbacks return and persist one consistent outcome", async (t) => {
  const { deps, chats } = await setup(t);
  const thread = await createChatThread(deps, {});
  const start = await chats.beginTurn(
    thread,
    { ...question, match_ids: [], goal_ids: [] },
    { test: "snapshot" },
  );
  const runId = start.message.run_id!;
  const inputs = [
    {
      thread_id: thread.id,
      status: "completed",
      text: "Primera respuesta",
      provider_thread_id: "first-provider",
    },
    {
      thread_id: thread.id,
      status: "failed",
      text: "Segundo resultado",
      provider_thread_id: "second-provider",
    },
  ] as const;
  const finish = chats.finish.bind(chats);
  const both = Promise.withResolvers<void>();
  let arrivals = 0;
  chats.finish = async (...args) => {
    arrivals += 1;
    if (arrivals === 2) both.resolve();
    await both.promise;
    return finish(...args);
  };
  const results = await Promise.all(
    inputs.map((input) => completeChatRun(deps, runId, input)),
  );
  const retained = (await chats.activeMessage(thread.id, runId))!;
  const winner = inputs.find((input) => input.status === retained.status)!;
  assert.ok(winner);
  assert.deepEqual(results, [
    { ok: true, status: winner.status },
    { ok: true, status: winner.status },
  ]);
  assert.equal(retained.content, winner.text);
  assert.equal(
    (await chats.thread(thread.id))?.provider_thread_id,
    winner.provider_thread_id,
  );
  assert.equal((await chats.messages(thread.id)).length, 2);
  assert.equal((await chats.backup()).snapshots.length, 1);
});

test("new conversations remember previous completed dialogues without resuming growing provider threads", async (t) => {
  const { deps, chats, bridge, work } = await setup(t),
    first = await createChatThread(deps, { title: "Mi primera revisión" });
  await (await sendChatMessage(deps, first.id, question)).text();
  await Promise.all(work);
  const second = await createChatThread(deps, { title: "Siguiente revisión" });
  await (
    await sendChatMessage(deps, second.id, {
      content: "Continúa con mi ejercicio anterior",
      client_request_id: "new-thread-request",
    })
  ).text();
  await Promise.all(work);
  const prompt = String(bridge.calls[1].prompt);
  assert.match(prompt, /Mi primera revisión/);
  assert.match(prompt, /Revisa la salida/);
  assert.match(prompt, /previous_dialogues/);
  assert.equal(bridge.calls[1].thread_id, undefined);
  const third = await createChatThread(deps, {});
  await chats.beginTurn(
    third,
    { ...question, match_ids: [], goal_ids: [] },
    {},
  );
  const memory = (await runCoachTool(
    deps,
    third.id,
    "get_conversation_memory",
    {},
  )) as { messages: { thread_id: string }[] };
  assert.ok(memory.messages.some((m) => m.thread_id === first.id));
  assert.ok(memory.messages.some((m) => m.thread_id === second.id));
});

test("parallel requests obtain one lease and one user/assistant pair", async (t) => {
  const { chats } = await setup(t),
    stamp = new Date().toISOString();
  const thread = await chats.createThread({
    id: "thread-concurrency",
    title: "Concurrency",
    model: TEST_MODEL,
    effort: TEST_EFFORT,
    match_ids: [],
    goal_ids: [],
    created_at: stamp,
    updated_at: stamp,
  });
  const results = await Promise.all(
    [1, 2].map(() =>
      chats.beginTurn(
        thread,
        { ...question, match_ids: [], goal_ids: [] },
        { context: "same" },
      ),
    ),
  );
  assert.equal(results.filter((r) => r.created).length, 1);
  assert.equal(results[0].message.id, results[1].message.id);
  assert.equal((await chats.messages(thread.id)).length, 2);
  await assert.rejects(
    chats.beginTurn(
      thread,
      {
        ...question,
        client_request_id: "request-other",
        match_ids: [],
        goal_ids: [],
      },
      {},
    ),
    /respuesta en curso/,
  );
});

test("snapshot storage failure happens before a turn can consume the model", async (t) => {
  const { deps, bucket, bridge, chats } = await setup(t),
    thread = await createChatThread(deps, {});
  bucket.failPutAt = bucket.puts + 1;
  await assert.rejects(
    sendChatMessage(deps, thread.id, question),
    /R2 write failure/,
  );
  assert.equal(bridge.calls.length, 0);
  assert.equal((await chats.messages(thread.id)).length, 0);
  assert.equal((await chats.thread(thread.id))!.active_run_id, null);
});

test("reopening a thread recovers the retained provider result without running inference again", async (t) => {
  const { deps, chats, bridge } = await setup(t),
    thread = await createChatThread(deps, {});
  await chats.beginTurn(
    thread,
    { ...question, match_ids: [], goal_ids: [] },
    {},
  );
  bridge.retained = {
    status: "completed",
    text: "Respuesta recuperada",
    thread_id: "provider-recovered",
  };
  const detail = await chatDetail(deps, thread.id);
  assert.equal(detail.messages[1].content, "Respuesta recuperada");
  assert.equal(detail.thread.active_run_id, null);
  assert.equal(bridge.calls.length, 0);
});

test("reopening a failed turn preserves a provider model error", async (t) => {
  const { deps, chats, bridge } = await setup(t);
  const thread = await createChatThread(deps, {});
  await chats.beginTurn(
    thread,
    { ...question, match_ids: [], goal_ids: [] },
    {},
  );
  bridge.retained = {
    status: "failed",
    code: "model_rerouted",
    error: "El proveedor cambió el modelo solicitado (GPT‑6.2 Sol).",
  };
  const detail = await chatDetail(deps, thread.id);
  assert.equal(detail.messages[1].status, "failed");
  assert.equal(detail.messages[1].error_code, "model_rerouted");
  assert.match(detail.messages[1].error_message!, /GPT‑6\.2 Sol/);
  assert.equal(bridge.calls.length, 0);
});

test("expired leases become interrupted and never silently resend a user question", async (t) => {
  const { deps, chats, db, bridge } = await setup(t),
    thread = await createChatThread(deps, {});
  await chats.beginTurn(
    thread,
    { ...question, match_ids: [], goal_ids: [] },
    {},
  );
  db.sqlite
    .prepare("UPDATE chat_threads SET lease_until=0 WHERE id=?")
    .run(thread.id);
  const detail = await chatDetail(deps, thread.id);
  assert.equal(detail.messages[1].status, "interrupted");
  assert.equal(detail.thread.active_run_id, null);
  assert.equal(bridge.calls.length, 0);
});

test("goals remain proposals until explicit apply and repeated apply cannot duplicate a goal", async (t) => {
  const { deps, chats, repository } = await setup(t),
    thread = await createChatThread(deps, {});
  await chats.beginTurn(
    thread,
    { ...question, match_ids: [], goal_ids: [] },
    {},
  );
  const args = {
    focus: "Salir después de ganar",
    exercise: "Después de cada pelea, observar el minimapa antes de avanzar",
    review_after_games: 5,
    reason: "Revisar riesgo tras una ventaja",
  };
  const first = (await stage(deps, thread.id, "propose_goal", args)).proposal!;
  const repeated = (await stage(deps, thread.id, "propose_goal", args))
    .proposal!;
  assert.equal(first.id, repeated.id);
  assert.equal((await repository.context())!.active_goals.length, 1);
  await decide(deps, first.id);
  await decide(deps, first.id);
  assert.equal((await repository.context())!.active_goals.length, 2);
  assert.equal((await chats.proposals(thread.id))[0].status, "applied");
  assert.equal(
    (await repository.meta<unknown[]>("context_revisions"))!.length,
    1,
  );
  await assert.rejects(
    runCoachTool(deps, thread.id, "list_matches", { limit: 100 }),
    /formato/,
  );
  await assert.rejects(
    runCoachTool(deps, thread.id, "run_shell", {}),
    /permitida/,
  );
});

test("reference endpoint validates requests and old proposals become readable when added to the plan", async (t) => {
  const { deps, chats, repository } = await setup(t);
  const request = (ids: unknown[]) =>
    new Request("http://localhost/api/coach/references", {
      method: "POST",
      body: JSON.stringify({ ids }),
    });
  const response = await handleChatApi(
    request(["EUW1_1", "protect", "EUW1_999:event:missing"]),
    ["coach", "references"],
    deps,
  );
  const { references } = (await response.json()) as {
    references: { kind: string; label: string }[];
  };
  assert.deepEqual(
    references.map((ref) => ref.kind),
    ["match", "goal", "unavailable"],
  );
  assert.equal(references[1].label, "Conservar ventajas");
  await assert.rejects(
    handleChatApi(
      request(Array(101).fill("EUW1_1")),
      ["coach", "references"],
      deps,
    ),
    /formato/,
  );
  const thread = await createChatThread(deps, {});
  await chats.beginTurn(
    thread,
    { ...question, match_ids: [], goal_ids: [] },
    {},
  );
  const { proposal } = await stage(deps, thread.id, "propose_goal", {
    focus: "Continuar protect",
    exercise: "Revisar EUW1_1 y las muertes post-14",
  });
  await decide(deps, proposal!.id);
  const goal = (await repository.context())!.active_goals.at(-1)!;
  assert.equal(goal.focus, "Continuar Conservar ventajas");
  assert.match(goal.exercise!, /Xayah/);
  assert.doesNotMatch(goal.exercise!, /EUW1_|post-14/);
  const [stored] = await chats.proposals(thread.id);
  assert.equal(stored.kind, "goal");
  assert.match(
    stored.goal.exercise,
    /EUW1_1/,
    "original proposal retains traceability",
  );
});

test("conversation backup restores messages, proposals and context snapshots without reviving active turns", async (t) => {
  const original = await setup(t),
    thread = await createChatThread(original.deps, {});
  original.db.sqlite
    .prepare(
      "UPDATE chat_threads SET payload=json_set(payload,'$.model',?) WHERE id=?",
    )
    .run("gpt-6.1-sol", thread.id);
  await original.chats.beginTurn(
    thread,
    { ...question, match_ids: ["EUW1_1"], goal_ids: ["protect"] },
    { data: "audit" },
  );
  await runCoachTool(original.deps, thread.id, "propose_goal", {
    focus: "Revisar la salida",
    exercise: "Comprobar minimapa antes de avanzar",
  });
  const backup = chatBackupSchema.parse(await original.chats.backup());
  const restored = await setup(t),
    doc = parseDocument({
      schema_version: 3,
      player,
      matches: [sample],
      coaching_context: await original.repository.context(),
      web_coaching: backup,
    });
  await restored.repository.importDocument(doc);
  await restored.repository.importDocument(doc);
  assert.equal((await restored.chats.listThreads()).length, 1);
  assert.equal((await restored.chats.messages(thread.id)).length, 2);
  assert.equal(
    (await restored.chats.messages(thread.id))[1].status,
    "interrupted",
  );
  assert.equal((await restored.chats.thread(thread.id))!.active_run_id, null);
  assert.equal((await restored.chats.thread(thread.id))!.model, "gpt-6.1-sol");
  assert.equal((await restored.chats.proposals(thread.id)).length, 1);
  assert.deepEqual((await restored.chats.backup()).snapshots[0].data, {
    data: "audit",
  });
  const malformed = structuredClone(doc);
  malformed.chat!.messages[0].thread_id = "missing-thread";
  await assert.rejects(
    restored.repository.importDocument(malformed),
    /referencias inválidas/,
  );
  assert.equal((await restored.chats.messages(thread.id)).length, 2);
  await (
    await sendChatMessage(restored.deps, thread.id, {
      ...question,
      client_request_id: crypto.randomUUID(),
    })
  ).text();
  assert.equal(restored.bridge.calls[0].model, TEST_MODEL);
});

test("unavailable requested model never falls back or creates a consumed turn", async (t) => {
  const { deps, chats, bridge } = await setup(t),
    thread = await createChatThread(deps, {});
  bridge.available = false;
  await assert.rejects(
    sendChatMessage(deps, thread.id, question),
    /no ofrece un modelo disponible/,
  );
  assert.equal(bridge.calls.length, 0);
  assert.equal((await chats.messages(thread.id)).length, 0);
});

test("callback authentication and run binding reject wrong tokens and stale tools", async (t) => {
  const { deps, chats } = await setup(t),
    thread = await createChatThread(deps, {});
  await chats.beginTurn(
    thread,
    { ...question, match_ids: [], goal_ids: [] },
    {},
  );
  const make = (token: string, run = "old-run") =>
    new Request("http://127.0.0.1:5173/api/coach/tools", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        thread_id: thread.id,
        run_id: run,
        name: "list_matches",
        arguments: { limit: 1 },
      }),
    });
  assert.equal(await validCoachToken(make(deps.token), deps.token), true);
  assert.equal(await validCoachToken(make("wrong"), deps.token), false);
  await assert.rejects(
    handleChatApi(make("wrong"), ["coach", "tools"], deps),
    /autorizada/,
  );
  await assert.rejects(
    handleChatApi(make(deps.token), ["coach", "tools"], deps),
    /ya terminó/,
  );
  const response = await handleChatApi(
    make(deps.token, (await chats.thread(thread.id))!.active_run_id!),
    ["coach", "tools"],
    deps,
  );
  assert.equal(
    ((await response.json()) as { result: unknown[] }).result.length,
    1,
  );
});

test("bridge framing handles split Unicode and safe status strips provider secrets", async () => {
  const bytes = encoder.encode(
    '{"type":"delta","text":"visión"}\n{"type":"done","text":"visión"}\n',
  );
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      for (let i = 0; i < bytes.length; i += 3)
        c.enqueue(bytes.slice(i, i + 3));
      c.close();
    },
  });
  const events = [];
  for await (const event of bridgeEvents(new Response(stream)))
    events.push(event);
  assert.equal(events[0].text, "visión");
  assert.equal(events[1].type, "done");
  const bridge = new HttpCoachBridge(
    "http://127.0.0.1:8767",
    "private-token-1234567890123456789012",
    async () =>
      Response.json({
        connected: true,
        authenticated: true,
        auth_mode: "chatgpt",
        models: [
          { ...TEST_MODELS[0], email: "private@example.com" },
          TEST_MODELS[1],
        ],
        access_token: "secret",
        account: { plan_type: "plus", email: "private@example.com" },
      }),
  );
  const status = await bridge.status();
  assert.equal(status.authenticated, true);
  assert.deepEqual(status.models, TEST_MODELS);
  assert.deepEqual(status.account, { plan_type: "plus" });
  assert.doesNotMatch(JSON.stringify(status), /secret|private@example/);
});

test("an outdated bridge cannot invent a catalogue from its former model", async () => {
  const bridge = new HttpCoachBridge(
    "http://127.0.0.1:8767",
    "private-token-1234567890123456789012",
    async () =>
      Response.json({
        connected: true,
        authenticated: true,
        state: "ready",
        model: "gpt-6.1-sol",
        effort: "high",
        model_available: true,
        high_available: true,
      }),
  );
  const status = await bridge.status();
  assert.equal(status.authenticated, true);
  assert.equal(status.state, "unavailable");
  assert.equal(status.code, "model_mismatch");
  assert.deepEqual(status.models, []);
});

test("the provider default and an explicit higher effort can share a conversation", async (t) => {
  const { deps, chats, bridge } = await setup(t);
  const thread = await createChatThread(deps, {});
  await (await sendChatMessage(deps, thread.id, question)).text();
  const preferred = { model: TEST_ADVANCED_MODEL, effort: "xhigh" };
  const next = {
    content: "Sigamos revisando",
    client_request_id: "test-inference-2",
    inference: preferred,
  };
  await (await sendChatMessage(deps, thread.id, next)).text();
  assert.deepEqual(
    bridge.calls.map(({ model, effort }) => ({ model, effort })),
    [{ model: TEST_MODEL, effort: TEST_EFFORT }, preferred],
  );
  const assistant = (await chats.messages(thread.id)).filter(
    ({ role }) => role === "assistant",
  );
  assert.deepEqual(assistant.at(-1)?.inference, preferred);
  assert.equal((await chats.thread(thread.id))?.model, TEST_ADVANCED_MODEL);
  await assert.rejects(
    sendChatMessage(deps, thread.id, {
      ...next,
      inference: { model: TEST_ADVANCED_MODEL, effort: "high" },
    }),
    /otra selección de modelo/,
  );
  await assert.rejects(
    sendChatMessage(deps, thread.id, {
      ...next,
      client_request_id: "test-inference-3",
      inference: { model: TEST_MODEL, effort: "xhigh" },
    }),
    /ya no está disponible/,
  );
  assert.equal(bridge.calls.length, 2);
});

test("a successful HTTP status cannot conceal a disconnected provider", async () => {
  const token = "private-token-1234567890123456789012";
  const bridge = new HttpCoachBridge("http://127.0.0.1:8767", token, async () =>
    Response.json({
      connected: false,
      authenticated: false,
      error: `Unavailable Bearer ${token}`,
    }),
  );
  const status = await bridge.status();
  assert.equal(status.connected, false);
  assert.match(status.message!, /Unavailable/);
  assert.doesNotMatch(status.message!, new RegExp(token));
});

test("usage API forwards explicit refresh only and rejects unsupported query parameters", async (t) => {
  const { deps, bridge } = await setup(t);
  const forced: boolean[] = [];
  bridge.usage = async (force = false) => {
    forced.push(force);
    return unavailableCoachUsage();
  };
  const response = await handleChatApi(
    new Request("http://127.0.0.1:5173/api/coach/usage?force=true"),
    ["coach", "usage"],
    deps,
  );
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), unavailableCoachUsage());
  await handleChatApi(
    new Request("http://127.0.0.1:5173/api/coach/usage"),
    ["coach", "usage"],
    deps,
  );
  assert.deepEqual(forced, [true, false]);
  for (const query of [
    "force=invalid",
    "force=true&force=false",
    "accountId=private",
  ]) {
    await assert.rejects(
      handleChatApi(
        new Request(`http://127.0.0.1:5173/api/coach/usage?${query}`),
        ["coach", "usage"],
        deps,
      ),
      /formato válido/,
    );
  }
});

test("a compound plan waits for confirmation and retries do not duplicate goals", async (t) => {
  const { deps, chats, repository } = await setup(t);
  const thread = await createChatThread(deps, {});
  await chats.beginTurn(
    thread,
    { ...question, match_ids: [], goal_ids: [] },
    {},
  );
  const plan = {
    goals: [
      {
        focus: "Volver a base después de la pelea",
        exercise:
          "Después de ganar una pelea, mira el mapa y decide si puedes seguir o te conviene volver a base.",
        success_criterion:
          "Revisa una pelea y apunta qué rivales veías antes de seguir.",
        skill: "survival",
        monitor_metrics: ["deaths_per_10min_after_14"],
        review_after_games: 4,
      },
      {
        focus: "No perder súbditos al volver",
        exercise: "Antes de volver a base, mira dónde está tu oleada.",
        skill: "waves",
        monitor_metrics: [],
        review_after_games: 4,
      },
    ],
    replace_goal_ids: ["protect"],
  };
  const before = await repository.context();
  const first = await stage(deps, thread.id, "save_training_plan", plan);
  assert.equal(first.proposal?.status, "pending");
  assert.deepEqual(await repository.context(), before);
  const [applied, concurrent] = await Promise.all([
    decide(deps, first.proposal!.id),
    decide(deps, first.proposal!.id),
  ]);
  assert.deepEqual(concurrent, applied);
  assert.equal(applied.proposal.kind, "plan");
  assert.equal(applied.proposal.goal_ids?.length, 2);
  assert.deepEqual(await decide(deps, first.proposal!.id), applied);
  const context = (await repository.context())!;
  assert.equal(
    context.active_goals.find((goal) => goal.id === "protect")!.status,
    "retired",
  );
  const active = context.active_goals.filter(
    (goal) => goal.status === "active",
  );
  assert.equal(active.length, 2);
  assert.ok(
    active.every(
      (goal) =>
        goal.role === "BOTTOM" &&
        goal.after_game_start_timestamp! > sample.game_start_timestamp,
    ),
  );
  assert.equal(active[0].success_criterion, plan.goals[0].success_criterion);
  assert.deepEqual(active[0].monitor_metrics, ["deaths_per_10min_after_14"]);
  assert.deepEqual(active[1].monitor_metrics, []);
  assert.deepEqual(
    (await chats.thread(thread.id))!.goal_ids,
    active.map((goal) => goal.id),
  );
  assert.ok(
    (await chats.proposals(thread.id)).every(
      (proposal) => proposal.status === "applied",
    ),
  );
  await confirmTool(deps, thread.id, "save_training_plan", {
    ...plan,
    conversation_title: "Cómo preparar la vuelta a base",
  });
  assert.equal(
    (await chats.thread(thread.id))!.title,
    "Cómo preparar la vuelta a base",
  );
  assert.deepEqual(
    (await repository.context())!.active_goals,
    context.active_goals,
  );
  assert.equal(
    (await repository.meta<unknown[]>("context_revisions"))!.length,
    1,
  );
  assert.equal(chatBackupSchema.safeParse(await chats.backup()).success, true);
});

test("invalid or foreign-role plans leave the stored training unchanged", async (t) => {
  const { deps, chats, repository } = await setup(t),
    thread = await createChatThread(deps, {});
  await chats.beginTurn(
    thread,
    { ...question, match_ids: [], goal_ids: [] },
    {},
  );
  const before = (await repository.context())!;
  before.active_goals.push({
    id: "mid-only",
    status: "active",
    role: "MIDDLE",
    focus: "Preparar una vuelta a base",
  });
  await repository.saveContextRecord(before);
  const goal = {
    focus: "Revisar el mapa",
    exercise: "Mira dónde están los rivales antes de avanzar.",
  };
  for (const input of [
    { goals: [] },
    { goals: [goal, goal, goal] },
    { goals: [{ ...goal, skill: "invented" }] },
    { goals: [{ ...goal, monitor_metrics: ["made_up_score"] }] },
    { goals: [goal], replace_goal_ids: ["not-this-account"] },
    { goals: [goal], replace_goal_ids: ["mid-only"] },
  ])
    await assert.rejects(
      runCoachTool(deps, thread.id, "save_training_plan", input),
    );
  const withReview = (title: string, question: string) => ({
    ...goal,
    evolution_definition: {
      version: 1,
      sections: [{ kind: "reflections", title, questions: [question] }],
    },
  });
  await assert.rejects(
    runCoachTool(deps, thread.id, "save_training_plan", {
      goals: [
        withReview("El mapa", "¿Qué rivales veías?"),
        withReview("La siguiente jugada", "¿Adónde podías ir?"),
      ],
    }),
    /objetivos distintos/,
  );
  assert.deepEqual(await repository.context(), before);
  assert.equal((await chats.proposals(thread.id)).length, 0);
});

test("the browser decision checks origin, proposal version and profile even if IDs collide", async (t) => {
  const { db, bucket, deps, chats, repository } = await setup(t);
  const thread = await createChatThread(deps, {});
  const begun = await chats.beginTurn(
    thread,
    { ...question, match_ids: [], goal_ids: [] },
    {},
  );
  const before = (await repository.context())!;
  const { proposal } = await stage(deps, thread.id, "save_training_plan", {
    goals: [
      {
        focus: "Revisar el mapa",
        exercise: "Observa dónde están los rivales.",
      },
    ],
    replace_goal_ids: ["protect"],
    conversation_title: "Lo que sabemos del mapa",
  });
  assert.ok(proposal);
  await chats.finish(begun.message, "completed");
  const player2 = { ...player, riot_id: "Other#TEST", puuid: "player-2" };
  const other = await new ProfilesRepository(db.asD1(), bucket.asR2()).create({
    label: "Otro perfil",
    role: "BOTTOM",
    document: {
      schema_version: 3,
      player: player2,
      matches: [],
      coaching_context: defaultContext(player2),
    },
  });
  const foreign = {
    ...deps,
    chats: new ChatRepository(db.asD1(), bucket.asR2(), other.id),
    repository: new Repository(db.asD1(), bucket.asR2(), other.id),
  };
  const restored = await foreign.chats.prepareImport(
    await chats.backup(),
    new Set(),
    new Set(["protect"]),
  );
  await db.asD1().batch(restored);
  assert.equal((await foreign.chats.proposal(proposal.id))?.id, proposal.id);

  const request = (
    scope: ChatDependencies,
    action: "apply" | "reject",
    data: unknown,
    headers: Record<string, string> = { Origin: deps.appUrl },
  ) =>
    handleChatApi(
      new Request(
        `${deps.appUrl}/api/coach/proposals/${proposal.id}/${action}`,
        {
          method: "POST",
          body: JSON.stringify(data),
          headers: { "Content-Type": "application/json", ...headers },
        },
      ),
      ["coach", "proposals", proposal.id, action],
      scope,
    );
  const decision = { profile_id: chats.profileId, version: proposal.id };
  await assert.rejects(request(deps, "apply", {}), { status: 400 });
  await assert.rejects(request(deps, "apply", decision, {}), { status: 403 });
  await assert.rejects(
    request(deps, "apply", decision, {
      Origin: deps.appUrl,
      Authorization: `Bearer ${deps.token}`,
    }),
    { status: 403 },
  );
  await assert.rejects(request(foreign, "apply", decision), { status: 409 });
  await assert.rejects(
    request(deps, "apply", { ...decision, version: "older" }),
    { status: 409 },
  );
  await assert.rejects(
    runCoachTool(deps, thread.id, "apply_proposal", decision),
    { status: 409 },
  );
  assert.equal((await chats.proposal(proposal.id))?.status, "pending");
  assert.equal((await foreign.chats.proposal(proposal.id))?.status, "pending");
  const [rejected, repeated] = await Promise.all([
    request(deps, "reject", decision),
    request(deps, "reject", decision),
  ]);
  const result = (await rejected.json()) as { proposal: ChatProposal };
  assert.equal(result.proposal.status, "rejected");
  assert.deepEqual(result, await repeated.json());
  await assert.rejects(request(deps, "apply", decision), { status: 409 });
  assert.deepEqual(await repository.context(), before);
  assert.equal((await chats.thread(thread.id))?.title, thread.title);
  assert.equal(await repository.meta("context_revisions"), null);
});

test("a profile edit cannot replace the exercise confirmed while the edit was in flight", async (t) => {
  const { db, bucket, deps, chats, repository } = await setup(t);
  const thread = await createChatThread(deps, {});
  const begun = await chats.beginTurn(
    thread,
    { ...question, match_ids: [], goal_ids: [] },
    {},
  );
  const { proposal } = await stage(deps, thread.id, "save_training_plan", {
    goals: [
      {
        focus: "Revisar el mapa",
        exercise: "Observa dónde están los rivales.",
      },
    ],
  });
  assert.ok(proposal);
  await chats.finish(begun.message, "completed");
  const profileDb = {
    prepare: db.asD1().prepare.bind(db),
    async batch<T>(statements: D1PreparedStatement[]) {
      await decide(deps, proposal.id);
      return db.asD1().batch<T>(statements);
    },
  } as D1Database;
  const profiles = new ProfilesRepository(profileDb, bucket.asR2());
  const before = await profiles.list();
  await assert.rejects(
    profiles.update(chats.profileId, {
      label: "Edición concurrente",
      role: "MIDDLE",
    }),
    { status: 409 },
  );
  assert.deepEqual(await profiles.list(), before);
  assert.equal((await chats.proposal(proposal.id))?.status, "applied");
  const goals = new Set(
    (await repository.context())?.active_goals.map(({ id }) => id),
  );
  assert.equal(goals.size, 2);
  await chats.prepareImport(await chats.backup(), new Set(), goals);
});

test("a proposal stays pending when its underlying context or title revision becomes stale", async (t) => {
  const { deps, chats, repository } = await setup(t);
  const thread = await createChatThread(deps, {});
  const begun = await chats.beginTurn(
    thread,
    { ...question, match_ids: [], goal_ids: [] },
    {},
  );
  const goal = (
    await stage(deps, thread.id, "propose_goal", {
      focus: "Revisar el mapa",
      exercise: "Observa dónde están los rivales.",
    })
  ).proposal!;
  const before = (await repository.context())!;
  const edited = {
    ...before,
    player_profile: { ...before.player_profile, primary_champion: "Jinx" },
  };
  await repository.saveContextRecord(edited);
  await assert.rejects(decide(deps, goal.id), { status: 409 });
  const workspace = (
    await stage(deps, thread.id, "update_coaching_workspace", {
      conversation_title: "Lo que sabemos del mapa",
    })
  ).proposal!;
  await chats.finish(begun.message, "completed");
  await chats.renameThread(thread.id, "Mis ejercicios", true);
  await assert.rejects(decide(deps, workspace.id), { status: 409 });
  assert.deepEqual(await repository.context(), edited);
  assert.equal((await chats.thread(thread.id))?.title, "Mis ejercicios");
  assert.ok(
    (await chats.proposals(thread.id)).every(
      ({ status }) => status === "pending",
    ),
  );
});

test("legacy pending goals remain readable and rejectable but require a new proposal to apply", async (t) => {
  const { db, deps, chats, repository } = await setup(t);
  const thread = await createChatThread(deps, {});
  await chats.beginTurn(
    thread,
    { ...question, match_ids: [], goal_ids: [] },
    {},
  );
  const { proposal } = await stage(deps, thread.id, "propose_goal", {
    focus: "Revisar el mapa",
    exercise: "Observa dónde están los rivales.",
  });
  assert.ok(proposal);
  db.sqlite
    .prepare(
      "UPDATE chat_proposals SET payload=json_remove(payload,'$.context_version') WHERE id=?",
    )
    .run(proposal.id);
  const before = await repository.context();
  await assert.rejects(decide(deps, proposal.id), { status: 409 });
  await decide(deps, proposal.id, true);
  assert.equal((await chats.proposal(proposal.id))?.status, "rejected");
  assert.deepEqual(await repository.context(), before);
});

test("confirming a plan does not apply a different pending review definition", async (t) => {
  const { deps, chats, repository } = await setup(t);
  const thread = await createChatThread(deps, {});
  await chats.beginTurn(
    thread,
    { ...question, match_ids: [], goal_ids: [] },
    {},
  );
  const exercise = {
    focus: "Revisar el mapa",
    exercise: "Observa dónde están los rivales.",
    evolution_definition: {
      version: 1,
      sections: [
        {
          kind: "reflections",
          title: "Reflexión",
          questions: ["¿Qué rivales veías?"],
        },
      ],
    },
  };
  const standalone = (await stage(deps, thread.id, "propose_goal", exercise))
    .proposal!;
  const planDefinition = {
    version: 1,
    sections: [
      {
        kind: "reflections",
        title: "Decisión",
        questions: ["¿Qué camino podías tomar?"],
      },
    ],
  };
  await confirmTool(deps, thread.id, "save_training_plan", {
    goals: [{ ...exercise, evolution_definition: planDefinition }],
  });
  assert.equal((await chats.proposal(standalone.id))?.status, "pending");
  assert.deepEqual(
    (await repository.context())?.active_goals.at(-1)?.evolution_definition,
    planDefinition,
  );
});

test("confirming a plan does not decide a separate proposal for the same exercise", async (t) => {
  const { deps, chats, repository } = await setup(t),
    thread = await createChatThread(deps, {});
  await chats.beginTurn(
    thread,
    { ...question, match_ids: [], goal_ids: [] },
    {},
  );
  const goal = {
    focus: "Mirar antes de avanzar",
    exercise: "Después de tirar una torre, busca a los rivales en el mapa.",
    review_after_games: 3,
  };
  const { proposal } = await stage(deps, thread.id, "propose_goal", {
    ...goal,
    reason: "Una cosa concreta para probar",
  });
  await confirmTool(deps, thread.id, "save_training_plan", { goals: [goal] });
  await confirmTool(deps, thread.id, "save_training_plan", { goals: [goal] });
  const proposals = await chats.proposals(thread.id);
  assert.equal(proposals.filter(({ kind }) => kind === "plan").length, 1);
  assert.equal((await chats.proposal(proposal!.id))?.status, "pending");
  assert.equal(
    (await repository.context())!.active_goals.filter(
      (item) => item.focus === goal.focus,
    ).length,
    1,
  );
});

test("a concurrent context edit prevents a plan from partially overwriting it", async (t) => {
  const { deps, chats, repository } = await setup(t),
    thread = await createChatThread(deps, {});
  await chats.beginTurn(
    thread,
    { ...question, match_ids: [], goal_ids: [] },
    {},
  );
  const current = await chats.thread(thread.id);
  const { proposal } = await stage(deps, thread.id, "propose_goal", {
    focus: "Revisar una pelea",
    exercise: "Mira el mapa antes de seguir.",
  });
  assert.equal(proposal?.kind, "goal");
  const before = (await repository.context())!;
  const edited = {
    ...before,
    player_profile: { ...before.player_profile, primary_champion: "Jinx" },
  };
  await repository.saveContextRecord(edited);
  const goal = {
    ...proposal.goal,
    status: "active" as const,
    role: "BOTTOM",
  };
  await assert.rejects(
    chats.applyGoals([{ proposal, goal }], before, {
      ...before,
      active_goals: [...before.active_goals, goal],
    }),
    /perfil cambió/,
  );
  assert.deepEqual(await repository.context(), edited);
  assert.equal((await chats.proposal(proposal.id))!.status, "pending");
  assert.deepEqual(
    (await chats.thread(thread.id))!.goal_ids,
    current!.goal_ids,
  );
});

test("a connected new account can ask the coach for a first plan before importing matches", async (t) => {
  const { deps, repository, bridge, work } = await setup(t);
  const empty = defaultContext(player);
  await repository.importDocument(
    parseDocument({
      schema_version: 3,
      player,
      matches: [],
      coaching_context: empty,
    }),
  );
  // Remove the original fixture match to simulate a genuinely new installation.
  const isolated = new SQLiteD1(),
    bucket = new MemoryR2();
  t.after(() => isolated.close());
  deps.repository = new Repository(isolated.asD1(), bucket.asR2());
  deps.chats = new ChatRepository(isolated.asD1(), bucket.asR2());
  await deps.repository.importDocument(
    parseDocument({
      schema_version: 3,
      player,
      matches: [],
      coaching_context: empty,
    }),
  );
  const thread = await createChatThread(deps, {});
  const response = await sendChatMessage(deps, thread.id, {
    ...question,
    content: "Créame un primer plan para mid; todavía no tengo partidas.",
  });
  await response.text();
  await Promise.all(work);
  assert.match(String(bridge.calls[0].instructions), /save_training_plan/);
  assert.match(
    String(bridge.calls[0].instructions),
    /sin inventar estadísticas/,
  );
  assert.match(String(bridge.calls[0].instructions), /monitor_metrics/);
});

test("cancelled and recovered failed turns retain their measured usage without inference retries", async (t) => {
  const { deps, chats, bridge } = await setup(t);
  const thread = await createChatThread(deps, {});
  const start = await chats.beginTurn(
    thread,
    { ...question, match_ids: [], goal_ids: [] },
    {},
  );
  bridge.retained = {
    status: "interrupted",
    text: "Contenido parcial",
    usage: {
      inputTokens: 600,
      outputTokens: 20,
      scope: "app_turn",
      diagnostics: { elapsed_ms: 3000 },
    },
  };
  await cancelChat(deps, thread.id);
  const message = await chats.activeMessage(thread.id, start.message.run_id!);
  assert.equal(message!.usage!.inputTokens, 600);
  assert.equal(message!.status, "interrupted");
  assert.equal(bridge.calls.length, 0);
});

test("automatic titles describe a topic within the normal turn, are bounded and manual renames win races", async (t) => {
  const { deps, chats, bridge } = await setup(t);
  const thread = await createChatThread(deps, {});
  assert.equal(thread.title_source, "automatic");
  const begun = await chats.beginTurn(
    thread,
    { ...question, match_ids: [], goal_ids: [] },
    {},
  );
  await assert.rejects(
    runCoachTool(deps, thread.id, "update_coaching_workspace", {
      conversation_title: question.content,
    }),
    /título breve/,
  );
  await confirmTool(deps, thread.id, "update_coaching_workspace", {
    conversation_title: "Elegir cuándo seguir peleando",
  });
  const generated = (await chats.thread(thread.id))!;
  assert.equal(generated.title, "Elegir cuándo seguir peleando");
  assert.equal(generated.title_auto_updates, 1);
  await confirmTool(deps, thread.id, "update_coaching_workspace", {
    conversation_title: "Plan para controlar las oleadas",
  });
  assert.equal(
    (await chats.thread(thread.id))!.title,
    generated.title,
    "no renaming every turn",
  );
  const renamed = await chats.renameThread(thread.id, "Mi bloque de noviembre");
  await chats.automaticTitle(generated, "Un título en vuelo", 3);
  await chats.saveProviderThread(
    thread.id,
    begun.message.run_id!,
    "provider-thread",
  );
  await chats.finish(begun.message, "completed", {
    content: "Tu ejercicio está preparado.",
  });
  const saved = (await chats.thread(thread.id))!;
  assert.equal(saved.title, renamed.title);
  assert.equal(saved.title_source, "manual");
  assert.equal(saved.provider_thread_id, "provider-thread");
  assert.equal(mergeChatThread(renamed, generated).title, renamed.title);
  assert.equal(
    bridge.calls.length,
    0,
    "metadata tools and renames never call the LLM themselves",
  );
  await assert.rejects(
    chats.renameThread("unknown-thread", "Otro nombre"),
    /no existe/,
  );
});

test("guided follow-up awaits confirmation after a completed turn and survives a detour", async (t) => {
  const { deps, chats, bridge } = await setup(t);
  const thread = await createChatThread(deps, {});
  const other = await createChatThread(deps, {});
  const followup = {
    phase: "diagnosis",
    topic: "Perseguir después de una pelea",
    checkpoint:
      "El jugador perdió de vista al jungla. Falta saber qué podía ver.",
    question: "¿Cuándo viste al jungla por última vez?",
  } as const;
  let mode = "stage";
  bridge.reply = async (turn) => {
    if (mode !== "detour")
      await runCoachTool(
        deps,
        thread.id,
        "save_coaching_followup",
        { followup: mode === "stage" ? followup : { phase: "closed" } },
        String(turn.run_id),
      );
    assert.equal(
      (await chats.thread(thread.id))?.coaching_followup?.phase,
      mode === "stage" ? undefined : followup.phase,
    );
    return mode === "fail"
      ? ndjson([{ type: "error", message: "Interrumpido" }])
      : ndjson([{ type: "done", text: "Respuesta de prueba." }]);
  };
  const send = async (content: string) =>
    (
      await sendChatMessage(deps, thread.id, {
        content,
        client_request_id: crypto.randomUUID(),
      })
    ).text();
  await send("Me muero cuando persigo después de ganar una pelea");
  assert.equal((await chats.thread(thread.id))?.coaching_followup, undefined);
  const [pending] = await chats.proposals(thread.id);
  assert.equal(pending?.kind, "followup");
  assert.equal(pending.status, "pending");
  await decide(deps, pending.id);
  assert.deepEqual(
    (await chats.thread(thread.id))?.coaching_followup,
    followup,
  );
  assert.equal((await chats.thread(other.id))?.coaching_followup, undefined);
  mode = "detour";
  await send("¿Cómo funciona un freeze?");
  assert.match(String(bridge.calls.at(-1)?.prompt), /Cuándo viste al jungla/);
  assert.match(
    String(bridge.calls.at(-1)?.instructions),
    /investiga antes de prescribir/,
  );
  assert.deepEqual(
    (await chats.thread(thread.id))?.coaching_followup,
    followup,
  );
  mode = "fail";
  await send("Cierra el seguimiento");
  assert.deepEqual(
    (await chats.thread(thread.id))?.coaching_followup,
    followup,
  );
  assert.deepEqual(
    chatBackupSchema
      .parse(await chats.backup())
      .threads.find(({ id }) => id === thread.id)?.coaching_followup,
    followup,
  );
  mode = "close";
  await send("Cierra ese seguimiento");
  assert.deepEqual(
    (await chats.thread(thread.id))?.coaching_followup,
    followup,
  );
  const closures = (await chats.proposals(thread.id)).filter(
    ({ status }) => status === "pending",
  );
  assert.equal(closures.length, 1, "failed turn did not retain a proposal");
  await decide(deps, closures[0].id);
  assert.equal((await chats.thread(thread.id))?.coaching_followup, undefined);
});

test("manual titles persist in backups and stale begin/finish writes cannot overwrite them", async (t) => {
  const { deps, chats, db, bucket } = await setup(t);
  const thread = await createChatThread(deps, {});
  await handleChatApi(
    new Request(`http://app/api/coach/threads/${thread.id}`, {
      method: "PATCH",
      body: JSON.stringify({ title: "Mi plan personal" }),
    }),
    ["coach", "threads", thread.id],
    deps,
  );
  const begun = await chats.beginTurn(
    thread,
    { ...question, match_ids: [], goal_ids: [] },
    {},
  );
  assert.equal(begun.thread.title, "Mi plan personal");
  const fresh = new ChatRepository(db.asD1(), bucket.asR2());
  assert.equal((await fresh.thread(thread.id))!.title_source, "manual");
  const backup = chatBackupSchema.parse(await chats.backup());
  assert.equal(backup.threads[0].title, "Mi plan personal");
  const foreign = new ChatRepository(
    db.asD1(),
    bucket.asR2(),
    "foreign-profile",
  );
  await assert.rejects(
    foreign.renameThread(thread.id, "Cuenta ajena"),
    /no existe/,
  );
  await assert.rejects(
    runCoachTool(
      { ...deps, chats: foreign },
      thread.id,
      "update_coaching_workspace",
      { conversation_title: "Otro título" },
    ),
    /turno activo/,
  );
  await chats.finish(begun.message, "completed");
  assert.equal((await fresh.thread(thread.id))!.title, "Mi plan personal");
});

test("evolution definitions and dated readings are validated, account scoped and reject stale data", async (t) => {
  const { deps, chats, repository, bridge } = await setup(t);
  const thread = await createChatThread(deps, {});
  await chats.beginTurn(
    thread,
    { ...question, match_ids: [], goal_ids: [] },
    {},
  );
  const goal = (await repository.context())!.active_goals[0];
  const matches = await repository.listMatches();
  const source = await evolutionSourceVersion(goal, matches, []);
  const definition = {
    version: 1,
    sections: [
      {
        kind: "reflections",
        title: "Lo que sabías antes de pelear",
        questions: ["¿Qué rivales veías antes de avanzar?"],
      },
      {
        kind: "moments",
        title: "Ventajas que conviene revisar",
        sources: ["advantage_followups"],
      },
    ],
  };
  const assessment = {
    source_version: source,
    summary: "Faltan notas para saber qué viste antes de decidir.",
    recommendation: "Revisa una pelea y cuenta qué sabías.",
    match_ids: [sample.match_id],
  };
  const update = (payload: unknown) =>
    confirmTool(deps, thread.id, "update_coaching_workspace", payload);
  await update({
    evolution_reviews: [{ goal_id: goal.id, definition, assessment }],
  });
  const saved = (await repository.context())!.active_goals[0];
  assert.deepEqual(currentReviewDefinition(saved), definition);
  assert.deepEqual(
    [saved.exercise, saved.after_game_start_timestamp, saved.status],
    [goal.exercise, goal.after_game_start_timestamp, goal.status],
  );
  assert.equal(saved.coach_assessment!.summary, assessment.summary);
  assert.ok(saved.coach_assessment!.created_at);
  assert.equal(
    await evolutionSourceVersion(saved, matches, []),
    source,
    "presentation does not change source facts",
  );
  for (const invalid of [
    { goal_id: "foreign-goal", definition },
    {
      goal_id: goal.id,
      definition: {
        version: 1,
        sections: [
          { kind: "code", title: "Ejecutar código", html: "<script>" },
        ],
      },
    },
    {
      goal_id: goal.id,
      definition: {
        version: 1,
        sections: [
          {
            kind: "metrics",
            title: "Peleas buenas",
            metric_ids: ["avoidable_deaths"],
          },
        ],
      },
    },
    {
      goal_id: goal.id,
      assessment: { ...assessment, match_ids: ["EUW1_999"] },
    },
    {
      goal_id: goal.id,
      assessment: { ...assessment, source_version: "0".repeat(64) },
    },
  ])
    await assert.rejects(update({ evolution_reviews: [invalid] }));
  assert.deepEqual((await repository.context())!.active_goals[0], saved);
  assert.equal(bridge.calls.length, 0);
  assert.equal(
    currentReviewDefinition({ ...saved, exercise: "Nuevo ejercicio" }),
    null,
  );
});

test("a concurrent note edit rolls back a compound assessment and title", async (t) => {
  const { deps, chats, repository } = await setup(t);
  const thread = await createChatThread(deps, {});
  const begun = await chats.beginTurn(
    thread,
    { ...question, match_ids: [], goal_ids: [] },
    {},
  );
  const before = (await repository.context())!;
  const goal = before.active_goals[0];
  const assessment = {
    source_version: await evolutionSourceVersion(
      goal,
      await repository.listMatches(),
      [],
    ),
    summary: "Faltan notas para evaluar la decisión.",
    recommendation: "Selecciona un momento para revisarlo.",
    match_ids: [sample.match_id],
  };
  const { proposal } = await stage(
    deps,
    thread.id,
    "update_coaching_workspace",
    {
      conversation_title: "Revisar la decisión de avanzar",
      evolution_reviews: [{ goal_id: goal.id, assessment }],
    },
  );
  assert.ok(proposal);
  await chats.finish(begun.message, "completed");
  const apply = chats.applyGoals.bind(chats);
  chats.applyGoals = async (...args) => {
    const stamp = new Date().toISOString();
    await repository.saveAnnotation({
      id: "concurrent-note",
      kind: "reflection",
      match_id: sample.match_id,
      goal_id: goal.id,
      event_id: null,
      timestamp_seconds: 900,
      exercise_applied: null,
      vod_url: null,
      vod_offset_seconds: 0,
      body: "Ya encontré la decisión que quería revisar.",
      created_at: stamp,
      updated_at: stamp,
    });
    return apply(...args);
  };
  await assert.rejects(decide(deps, proposal.id), { status: 409 });
  assert.deepEqual(await repository.context(), before);
  assert.equal((await chats.thread(thread.id))?.title, thread.title);
  assert.equal((await chats.proposal(proposal.id))?.status, "pending");
  assert.equal((await repository.listAnnotations()).length, 1);
});

test("confirming a plan persists its evolution sections and title together", async (t) => {
  const { deps, chats, repository } = await setup(t);
  const thread = await createChatThread(deps, {});
  await chats.beginTurn(
    thread,
    { ...question, match_ids: [], goal_ids: [] },
    {},
  );
  await confirmTool(deps, thread.id, "save_training_plan", {
    conversation_title: "Cuándo aceptar una pelea",
    goals: [
      {
        focus: "Elegir peleas con información",
        exercise: "Antes de entrar mira dónde están los rivales.",
        skill: "custom",
        monitor_metrics: [],
        evolution_definition: {
          version: 1,
          sections: [
            {
              kind: "reflections",
              title: "Qué viste al decidir",
              questions: ["¿A qué rivales veías?"],
            },
          ],
        },
      },
    ],
    replace_goal_ids: ["protect"],
  });
  const goal = (await repository.context())!.active_goals.find(
    (g) => g.status === "active",
  )!;
  assert.equal(
    currentReviewDefinition(goal)!.sections[0].title,
    "Qué viste al decidir",
  );
  assert.equal(
    (await chats.thread(thread.id))!.title,
    "Cuándo aceptar una pelea",
  );
});

test("compound Coach writes leave title, context, proposals and revisions unchanged on rejection", async (t) => {
  const { deps, chats, repository } = await setup(t);
  const thread = await createChatThread(deps, {});
  await chats.beginTurn(
    thread,
    { ...question, match_ids: [], goal_ids: [] },
    {},
  );
  const before = (await repository.context())!;
  const original = await chats.thread(thread.id);
  const revisions = await repository.meta("context_revisions");
  const goal = {
    focus: "Revisar el mapa",
    exercise: "Mira dónde están los rivales antes de avanzar.",
  };
  const definition = {
    version: 1,
    sections: [
      {
        kind: "reflections",
        title: "Revisar información",
        questions: ["¿Qué rivales veías?"],
      },
    ],
  };
  for (const [tool, input] of [
    [
      "save_training_plan",
      {
        goals: [goal],
        replace_goal_ids: ["foreign"],
        conversation_title: "Revisión de la partida",
      },
    ],
    [
      "update_coaching_workspace",
      {
        evolution_reviews: [{ goal_id: before.active_goals[0].id, definition }],
        conversation_title: "Nueva conversación",
      },
    ],
  ] as const) {
    await assert.rejects(runCoachTool(deps, thread.id, tool, input));
    assert.deepEqual(await repository.context(), before);
    assert.deepEqual(await repository.meta("context_revisions"), revisions);
    assert.deepEqual(await chats.thread(thread.id), original);
    assert.deepEqual(await chats.proposals(thread.id), []);
  }
});

test("a manual title edit racing a compound Coach write rolls back all Coach changes", async (t) => {
  const { deps, chats, repository } = await setup(t);
  const thread = await createChatThread(deps, {});
  await chats.beginTurn(
    thread,
    { ...question, match_ids: [], goal_ids: [] },
    {},
  );
  const before = await repository.context();
  const revisions = await repository.meta("context_revisions");
  const apply = chats.applyGoals.bind(chats);
  chats.applyGoals = async (...args) => {
    await chats.renameThread(thread.id, "Título manual concurrente");
    return apply(...args);
  };
  await assert.rejects(
    confirmTool(deps, thread.id, "save_training_plan", {
      goals: [
        {
          focus: "Revisar el mapa",
          exercise: "Observa dónde están los rivales.",
        },
      ],
      replace_goal_ids: ["protect"],
      conversation_title: "Lo que sabemos del mapa",
    }),
    /conversación se modificó/,
  );
  assert.equal(
    (await chats.thread(thread.id))!.title,
    "Título manual concurrente",
  );
  assert.deepEqual(await repository.context(), before);
  assert.deepEqual(await repository.meta("context_revisions"), revisions);
  assert.deepEqual(
    (await chats.proposals(thread.id)).map(({ status }) => status),
    ["pending"],
  );
});

test("a failed compound batch rolls back the D1 payload and every SQL effect", async (t) => {
  const { db, deps, repository } = await setup(t);
  const chats = new ChatRepository(db.asD1(), new D1PayloadStore(db.asD1()));
  const local = { ...deps, chats };
  const thread = await createChatThread(local, {});
  await chats.beginTurn(
    thread,
    { ...question, match_ids: [], goal_ids: [] },
    {},
  );
  const before = await repository.context();
  const original = await chats.thread(thread.id);
  const revisions = await repository.meta("context_revisions");
  const parts = () =>
    db
      .asD1()
      .prepare("SELECT count(*) AS total FROM payload_parts")
      .first<{ total: number }>();
  const beforeParts = await parts();
  db.failBatchAt = 5;
  await assert.rejects(
    confirmTool(local, thread.id, "save_training_plan", {
      goals: [
        {
          focus: "Revisar el mapa",
          exercise: "Observa dónde están los rivales.",
        },
      ],
      replace_goal_ids: ["protect"],
      conversation_title: "Lo que sabemos del mapa",
    }),
    /injected/i,
  );
  assert.deepEqual(await parts(), beforeParts);
  assert.deepEqual(await repository.context(), before);
  assert.deepEqual(await repository.meta("context_revisions"), revisions);
  assert.deepEqual(await chats.thread(thread.id), original);
  assert.deepEqual(
    (await chats.proposals(thread.id)).map(({ status }) => status),
    ["pending"],
  );
});

test("finishing an active turn during confirmation cancels an in-flight batch", async (t) => {
  const { deps, chats, repository } = await setup(t);
  const thread = await createChatThread(deps, {});
  const begun = await chats.beginTurn(
    thread,
    { ...question, match_ids: [], goal_ids: [] },
    {},
  );
  const before = await repository.context();
  const write = chats.applyGoals.bind(chats);
  chats.applyGoals = async (...args) => {
    assert.ok(begun);
    await chats.finish(begun.message, "completed");
    return write(...args);
  };
  await assert.rejects(
    confirmTool(deps, thread.id, "save_training_plan", {
      goals: [
        {
          focus: "Revisar el mapa",
          exercise: "Observa dónde están los rivales.",
        },
      ],
      replace_goal_ids: ["protect"],
    }),
    /perfil cambió/,
  );
  assert.deepEqual(await repository.context(), before);
  assert.deepEqual(
    (await chats.proposals(thread.id)).map(({ status }) => status),
    ["pending"],
  );
});

test("a topic can change once later in a conversation, while legacy names need an explicit opt-in", async (t) => {
  const { deps, chats } = await setup(t);
  const thread = await createChatThread(deps, {
    title: "Mi conversación anterior",
  });
  let current = thread;
  const title = (text: string) =>
    confirmTool(deps, thread.id, "update_coaching_workspace", {
      conversation_title: text,
    });
  let begun = await chats.beginTurn(
    current,
    { ...question, match_ids: [], goal_ids: [] },
    {},
  );
  await title("Revisar las persecuciones");
  assert.equal((await chats.thread(thread.id))!.title, thread.title);
  await chats.renameThread(thread.id, thread.title, true);
  await title("Revisar las persecuciones");
  for (let turn = 2; turn <= 4; turn++) {
    await chats.finish(begun.message, "completed", {
      content: "Respuesta de control.",
    });
    current = (await chats.thread(thread.id))!;
    begun = await chats.beginTurn(
      current,
      {
        ...question,
        client_request_id: `request-turn-${turn}`,
        match_ids: [],
        goal_ids: [],
      },
      {},
    );
    await title(
      turn === 4 ? "Controlar las oleadas" : "Preparar las siguientes peleas",
    );
    assert.equal(
      (await chats.thread(thread.id))!.title_auto_updates,
      turn === 2 ? 1 : 2,
    );
  }
  assert.equal(
    (await chats.thread(thread.id))!.title,
    "Preparar las siguientes peleas",
  );
});

test("el Coach confirma una única versión personal sin inventar un plazo", async (t) => {
  const { deps, chats, repository } = await setup(t);
  const thread = await createChatThread(deps, {});
  await chats.beginTurn(
    thread,
    { ...question, match_ids: [], goal_ids: [] },
    {},
  );
  const { readFileSync } = await import("node:fs");
  const input = JSON.parse(
    readFileSync(
      new URL("./fixtures/personal-proposal.json", import.meta.url),
      "utf8",
    ),
  );
  const measure = {
    unit: "muertes",
    reference: 3,
    minimumGames: 2,
    target: { direction: "down", threshold: 1 },
    rule: { source: "metric", metric: "deaths", aggregate: "mean" },
  };
  const { proposedGoalSchema } = await import("../lib/domain/chat.ts");
  for (const question of [input.terms.question, undefined]) {
    const mixed = { ...input, terms: { ...input.terms, measure, question } };
    assert.ok(proposedGoalSchema.safeParse(mixed).success);
    await assert.rejects(
      stage(deps, thread.id, "propose_goal", {
        ...mixed,
        terms: { ...mixed.terms, measure: { ...measure, unit: "oro" } },
      }),
    );
  }
  const draft = (await stage(deps, thread.id, "propose_goal", input)).proposal!;
  await decide(deps, draft.id);
  await decide(deps, draft.id);
  const goals = (await repository.context())!.active_goals.filter(
    (g) => g.agreement,
  );
  assert.equal(goals.length, 1);
  assert.equal(goals[0].review_after_games, undefined);
  assert.deepEqual(goals[0].agreement?.terms, input.terms);
});

test("descubrir una prioridad conserva la elección del jugador y recupera el turno solicitado una vez", async (t) => {
  const { deps, bridge, work, repository } = await setup(t);
  const thread = await createChatThread(deps, { match_ids: [], goal_ids: [] });
  const before = await repository.context();
  assert.equal(bridge.calls.length, 0);
  for (const [index, content] of [
    "No sé qué entrenar",
    "Creo que muero demasiado, ¿lo contradicen mis datos?",
    "Prefiero trabajar comunicación. Aplazar el cambio.",
  ].entries()) {
    const input = {
      content,
      goal_ids: [],
      match_ids: [],
      client_request_id: "discover-" + index,
      training_turn: { mode: "discover" as const },
    };
    await (await sendChatMessage(deps, thread.id, input)).text();
    await Promise.all(work);
    await (await sendChatMessage(deps, thread.id, input)).text();
    assert.equal(bridge.calls.length, index + 1);
    assert.doesNotMatch(
      String(bridge.calls[index].prompt),
      /"pattern_examples":/,
    );
    assert.match(String(bridge.calls[index].prompt), /"training_options":/);
    await assert.rejects(
      sendChatMessage(deps, thread.id, {
        ...input,
        training_turn: { mode: "session" },
      }),
    );
  }
  assert.deepEqual(await repository.context(), before);
});

test("consejo y sesión usan la versión elegida y el reintento no lanza otra inferencia", async (t) => {
  const { deps, bridge, work, repository } = await setup(t);
  const { savePersonalRecord } =
    await import("../lib/server/personal-records.ts");
  const { readFileSync } = await import("node:fs");
  const { terms } = JSON.parse(
    readFileSync(
      new URL("./fixtures/personal-proposal.json", import.meta.url),
      "utf8",
    ),
  );
  const document = parseDocument({
    schema_version: 3,
    player,
    matches: [{ ...sample, match_id: "EUW1_32", queue_id: 420 }],
    coaching_context: defaultContext(player),
  });
  await repository.importDocument(document);
  const profile = repository.profileId;
  await savePersonalRecord(
    repository,
    { profile, request: "plan", action: "start", confirmed: true, terms },
    sample.game_start_timestamp - 1,
  );
  const selection = { goal_ids: ["plan"], match_ids: ["EUW1_32"] };
  const thread = await createChatThread(deps, selection);
  const before = await repository.context();
  for (const mode of ["brief", "session"] as const) {
    if (mode === "session")
      await savePersonalRecord(repository, {
        profile,
        action: "practice",
        goalId: "plan",
        agreementId: "plan",
        matchId: "EUW1_32",
        previousRequest: null,
        response: "tried",
        note: "Aviso desde el río",
        request: "reflexion",
      });
    const input = {
      ...selection,
      client_request_id: "request-personal-" + mode,
      content: "Mi ejercicio",
      training_turn: { mode, agreementId: "plan" },
    };
    await (await sendChatMessage(deps, thread.id, input)).text();
    await Promise.all(work);
    await (await sendChatMessage(deps, thread.id, input)).text();
    const prompt = String(bridge.calls.at(-1)?.prompt);
    assert.match(prompt, /Avisar antes de iniciar/);
    assert.equal(prompt.includes("Aviso desde el río"), mode === "session");
    assert.equal(prompt.includes("closed_comparisons"), mode === "session");
    await assert.rejects(
      sendChatMessage(deps, thread.id, { ...input, match_ids: [] }),
    );
  }
  assert.equal(bridge.calls.length, 2);
  assert.deepEqual(await repository.context(), before);
});

test("escritorio exige una tarjeta terminada y la decisión del perfil antes de recuperar el ejercicio en otra conversación", async (t) => {
  const { deps, chats, repository } = await setup(t);
  deps.desktop = true;
  const thread = await createChatThread(deps, {});
  const begun = await chats.beginTurn(
    thread,
    { ...question, match_ids: [], goal_ids: [] },
    {},
  );
  const { default: input } = await import("./fixtures/personal-proposal.json", {
    with: { type: "json" },
  });
  const before = await repository.context();
  await assert.rejects(
    stage(deps, thread.id, "update_coaching_workspace", {}),
    { status: 403 },
  );
  await assert.rejects(stage(deps, thread.id, "apply_proposal", {}), {
    status: 403,
  });
  await assert.rejects(
    stage(deps, thread.id, "propose_goal", { focus: "ABC" }),
    { status: 400 },
  );
  const draft = (await stage(deps, thread.id, "propose_goal", input)).proposal!;
  const wrongRole = {
    ...input,
    terms: { ...input.terms, population: { queue: 420, role: "TOP" } },
  };
  await assert.rejects(stage(deps, thread.id, "propose_goal", wrongRole), {
    status: 409,
  });
  await assert.rejects(
    stage(deps, thread.id, "save_training_plan", { goals: [wrongRole] }),
    { status: 409 },
  );
  const decision = (
    headers: Record<string, string> = {},
    profile_id = chats.profileId,
  ) =>
    handleChatApi(
      new Request(deps.appUrl + "/api/coach/proposals/" + draft.id + "/apply", {
        method: "POST",
        headers: { Origin: deps.appUrl, ...headers },
        body: JSON.stringify({ profile_id, version: draft.id }),
      }),
      ["coach", "proposals", draft.id, "apply"],
      deps,
    );
  await assert.rejects(decision(), { status: 409 });
  await chats.finish(begun.message, "completed");
  await assert.rejects(decision({ Authorization: "Bearer " + deps.token }), {
    status: 403,
  });
  await assert.rejects(decision({ Origin: "https://other.invalid" }), {
    status: 403,
  });
  await assert.rejects(decision({}, "other"), { status: 409 });
  assert.deepEqual(await repository.context(), before);
  await decision();
  await decision();
  const other = await createChatThread(deps, {});
  const { buildPlayerContext } = await import("../lib/server/coach-context.ts");
  const { packet } = await buildPlayerContext(
    repository,
    other,
    "¿Cómo estoy progresando respecto al ejercicio?",
    [],
  );
  assert.equal((packet.personal_training as unknown[]).length, 1);
  assert.match(JSON.stringify(packet.active_goals), /Coordinar la entrada/);
});

test("una jugada fija el tiempo, distingue hipótesis de confirmaciones y no comparte turnos entre perfiles", async (t) => {
  const { db, bucket, deps, chats, bridge, repository } = await setup(t);
  const review = {
    version: 1 as const,
    match_id: sample.match_id,
    seconds: 754,
  };
  for (const invalid of [
    { ...review, seconds: 1801 },
    { ...review, event_id: "foreign" },
    { ...review, annotation_id: "missing" },
  ])
    await assert.rejects(createChatThread(deps, { review: invalid }));
  const thread = await createChatThread(deps, { review });
  await chatDetail(deps, thread.id);
  assert.equal(bridge.calls.length, 0);
  const before = await repository.context();
  const ask = async (id: string, content: string) => {
    await (
      await sendChatMessage(deps, id, {
        content,
        client_request_id: crypto.randomUUID(),
      })
    ).text();
    const call = bridge.calls.at(-1)!;
    return JSON.parse(
      String(call.prompt)
        .split("<coaching_data_json>")[1]
        .split("</coaching_data_json>")[0],
    );
  };
  const first = await ask(thread.id, "¿Tenía visión del arbusto del dragón?");
  assert.equal(first.packet.review.seconds, 754);
  assert.equal(first.packet.images_received, 0);
  assert.equal(first.packet.coverage, "missing");
  assert.deepEqual(first.previous_reviews, []);
  assert.match(String(bridge.calls[0].instructions), /no has visto imágenes/);
  const messages = (await chatDetail(deps, thread.id)).messages;
  assert.equal(bridge.calls.length, 1);
  const other = await new ProfilesRepository(db.asD1(), bucket.asR2()).create({
    label: "Otro perfil",
    role: "BOTTOM",
    document: {
      schema_version: 3,
      player: { ...player, puuid: "foreign-player" },
      matches: [sample],
    },
  });
  const foreign = new ChatRepository(db.asD1(), bucket.asR2(), other.id);
  await foreign.createThread({ ...thread, review: { ...review, seconds: 0 } });
  assert.equal((await foreign.thread(thread.id))?.review?.seconds, 0);
  assert.equal((await chats.thread(thread.id))?.review?.seconds, 754);
  await assert.rejects(foreign.confirmReview(thread.id, messages[1].id));
  await assert.rejects(chats.confirmReview(thread.id, messages[0].id));
  const follow = async (content: string) =>
    ask((await createChatThread(deps, {})).id, content);
  const related = await follow("¿Cómo preparar el arbusto del dragón?");
  assert.equal(related.previous_reviews[0].status, "hypothesis");
  assert.equal(related.previous_reviews[0].link.seconds, 754);
  assert.equal(related.previous_reviews[0].evidence_status, "current");
  await repository.importDocument(
    parseDocument({
      schema_version: 3,
      player,
      matches: [{ ...sample, kills: 5 }],
    }),
  );
  const confirm = (profile_id: string, token?: string) =>
    handleChatApi(
      new Request(
        deps.appUrl + "/api/coach/threads/" + thread.id + "/confirm-review",
        {
          method: "POST",
          headers: {
            Origin: deps.appUrl,
            "Content-Type": "application/json",
            ...(token ? { Authorization: "Bearer " + token } : {}),
          },
          body: JSON.stringify({ profile_id, message_id: messages[1].id }),
        },
      ),
      ["coach", "threads", thread.id, "confirm-review"],
      deps,
    );
  await assert.rejects(confirm(other.id), /perfil/);
  await assert.rejects(confirm(chats.profileId, deps.token), /conversación/);
  await confirm(chats.profileId);
  const confirmed = (await follow("¿Puedo entrar al arbusto del dragón?"))
    .previous_reviews[0];
  assert.equal(confirmed.status, "player_confirmed");
  assert.equal(confirmed.evidence_status, "corrected");
  assert.deepEqual(
    (await follow("¿Cómo mejorar mi farmeo bajo torre?")).previous_reviews,
    [],
  );
  assert.equal(bridge.calls.length, 4);
  assert.deepEqual(await repository.context(), before);
  const backup = await chats.backup();
  assert.equal(backup.version, 2);
  assert.ok(!chatBackupSchema.safeParse({ ...backup, version: 1 }).success);
  assert.deepEqual(
    chatBackupSchema.parse(backup).threads.find((t) => t.id === thread.id)
      ?.review,
    { ...review, confirmed_message_id: messages[1].id },
  );
});

test("una nota en el segundo cero conserva su instante y una sugerencia solo consume el turno solicitado", async (t) => {
  const { deps, bridge, repository, chats } = await setup(t);
  const stamp = new Date().toISOString();
  const review = {
    version: 1 as const,
    match_id: sample.match_id,
    seconds: 0,
    annotation_id: "opening",
  };
  await repository.saveAnnotation({
    id: "opening",
    match_id: sample.match_id,
    kind: "question",
    timestamp_seconds: 0,
    body: "¿Y la entrada al río?",
    event_id: null,
    goal_id: null,
    vod_url: "https://private.invalid/video",
    vod_offset_seconds: 12,
    created_at: stamp,
    updated_at: stamp,
    exercise_applied: null,
  });
  await assert.rejects(
    createChatThread(deps, { review: { ...review, seconds: 12 } }),
  );
  const thread = await createChatThread(deps, { review });
  const input = { ...question, suggest_moments: "all" as const };
  await (await sendChatMessage(deps, thread.id, input)).text();
  await (await sendChatMessage(deps, thread.id, input)).text();
  assert.equal(bridge.calls.length, 1);
  const prompt = String(bridge.calls[0].prompt);
  assert.match(prompt, /entrada al río/);
  assert.doesNotMatch(prompt, /private.invalid/);
  assert.match(prompt, /"review_candidates":\[\]/);
  await assert.rejects(
    sendChatMessage(deps, thread.id, {
      ...input,
      suggest_moments: "objective_events",
    }),
    /selección de jugadas/,
  );
  const saved = await chats.thread(thread.id);
  assert.deepEqual(saved?.review, review);
});

test("el catálogo visual y el transporte se verifican por separado sin perder la opción de texto", async () => {
  for (const [image_input, replay_image_transport, expected] of [
    [undefined, true, false],
    [true, undefined, false],
    ["true", true, false],
    [true, false, false],
    [false, true, false],
    [true, true, true],
  ] as const) {
    const bridge = new HttpCoachBridge(
      "http://127.0.0.1:8767",
      "private-token-1234567890123456789012",
      async () =>
        Response.json({
          connected: true,
          authenticated: true,
          replay_image_transport,
          models: [{ ...TEST_MODELS[0], image_input }, TEST_MODELS[1]],
        }),
    );
    const status = await bridge.status();
    assert.equal(status.models.length, 2);
    assert.equal(
      canAttachReplayImages(status, { model: TEST_ADVANCED_MODEL }),
      expected,
    );
    assert.equal(canAttachReplayImages(status, {}), false);
  }
  const message = { content: "¿Qué pasó?", client_request_id: "request_1" };
  assert.ok(chatMessageInputSchema.safeParse(message).success);
  assert.equal(
    chatMessageInputSchema.safeParse({
      ...message,
      images: [{ url: "file:///test.png" }],
    }).success,
    false,
  );
});

test("el puente mide el cuerpo completo en bytes y no envía ni reintenta un exceso", async () => {
  let calls = 0;
  const bridge = new HttpCoachBridge(
    "http://127.0.0.1:8767",
    "a".repeat(64),
    async (_input, init) => {
      calls++;
      assert.equal(Buffer.byteLength(String(init?.body)), 2_000_000);
      return new Response("ok");
    },
  );
  const turn = { prompt: "¿Qué pasó?", run_id: "example", instructions: "" };
  turn.instructions = "a".repeat(
    2_000_000 - Buffer.byteLength(JSON.stringify(turn)),
  );
  await bridge.turn(turn);
  await assert.rejects(
    bridge.turn({ ...turn, prompt: "¿Qué pasó?ñ" }),
    /supera el límite/,
  );
  const replay = {
    confirmed: [0],
    duration: 900,
    point: 754,
    phase: "initial",
    frames: [{ time: 0, width: 1, height: 1, rgb: "AAAA" }],
  };
  await assert.rejects(
    bridge.turn({ ...turn, replay }),
    /Quita alguna captura/,
  );
  assert.equal(
    chatMessageInputSchema.safeParse({
      content: "¿Qué pasó?",
      client_request_id: "request_2",
      replay,
    }).success,
    false,
  );
  assert.equal(calls, 1);
});
