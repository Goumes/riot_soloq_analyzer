import { TEST_MODELS } from "./helpers/coach-models.ts";
import evaluationFixture from "./fixtures/coach-evaluation-v1.json" with { type: "json" };
import assert from "node:assert/strict";
import test from "node:test";
import {
  buildPlayerContext,
  coachingEvidence,
  coachingPatternExamples,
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
import {
  auditPlayer,
  seedCoachScenario,
  seedExchange,
} from "./helpers/coach-scenario.ts";
import type { CoachBridge } from "../lib/server/chat-bridge.ts";
import { chatBackupSchema, type ChatMessage } from "../lib/domain/chat.ts";
import { ProfilesRepository } from "../lib/server/profiles.ts";
import { defaultContext, parseDocument } from "../lib/domain/importer.ts";
import { DEFAULT_PROFILE_ID } from "../lib/domain/profiles.ts";
import {
  DEFAULT_EVOLUTION_FILTERS,
  evolutionModel,
} from "../lib/domain/evolution.ts";
import { prepareEvolutionScope } from "../lib/domain/evolution-scope.ts";
import { normalizeRankSnapshot } from "../lib/domain/rank.ts";
import {
  buildCoachSourceInventory,
  inventorySources,
  type CoachSourceInventory,
} from "../lib/server/coach-evidence.ts";
import { handleChatApi } from "../lib/server/chat-api.ts";
import {
  coachTextParts,
  referenceHref,
  unverifiedSourceId,
  type CoachReference,
} from "../lib/domain/coach-references.ts";

const evaluation = evaluationFixture.scenarios;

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
      models: TEST_MODELS,
    }),
    run: async () => null,
    turn: async (value: Record<string, unknown>) => {
      calls.push(value);
      return new Response(
        JSON.stringify({
          type: "done",
          text: String(value.prompt).endsWith("¿Salgo al dragón?")
            ? "¿Hacia dónde iba la oleada?"
            : "Respuesta sintética, sin hechos inventados.",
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
  const { prompt, games } = evaluation.empty_profile;
  const { repo, thread, seed } = await setup(t, games);
  await repo.setMeta("context", {
    ...seed.context,
    active_goals: [],
    hypotheses: [],
    coaching_history: [],
  });
  const value = await buildPlayerContext(repo, thread, prompt, []);
  assert.equal(value.intent, "training");
  assert.deepEqual(value.focus_match_ids, []);
  assert.deepEqual(value.packet.active_goals, []);
  assert.deepEqual(value.packet.goal_progress, []);
  assert.ok(value.packet.training_options);
  assert.equal(value.packet.match_evidence, undefined);
});

test("a batch of pattern examples respects the selected matches, provides links and summarizes coverage", async (t) => {
  const { repo, seed, thread } = await setup(t, 5);
  const selected = seed.matches.slice(0, 2).map((match) => match.match_id);
  const result = await coachingPatternExamples(
    repo,
    [...selected, "EUW1_99999"],
    "fights",
    3,
  );
  assert.equal(result.sample_size, 2);
  assert.equal(result.usable_timelines, 2);
  assert.ok(result.examples.every((example) => example.moments.length > 0));
  assert.deepEqual(
    result.examples.map((example) => example.match.match_id).sort(),
    selected.sort(),
  );
  for (const example of result.examples)
    for (const moment of example.moments) {
      assert.ok(example.citations.some(({ id }) => id === moment.reference_id));
    }
  assert.doesNotMatch(JSON.stringify(result), /snapshots|damage_details/);
  const { packet } = await buildPlayerContext(
    repo,
    { ...thread, match_ids: selected },
    "En varias partidas persigo al rival y muero.",
    [],
  );
  assert.equal(packet.pattern_examples, undefined);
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

test("explicit LP questions receive observed, compact rank history per queue", async (t) => {
  const { repo, deps, thread, calls, work } = await setup(t, 0);
  const at = (days: number) =>
    new Date(Date.now() - days * 86_400_000).toISOString();
  const first = at(3),
    latest = at(1);
  for (const [date, lp] of [
    [first, 24],
    [latest, 52],
  ] as const) {
    await repo.saveRankObservation(
      normalizeRankSnapshot(
        [
          {
            queueType: "RANKED_SOLO_5x5",
            tier: "GOLD",
            rank: "II",
            leaguePoints: lp,
            wins: 30,
            losses: 24,
          },
          {
            queueType: "RANKED_FLEX_SR",
            tier: "SILVER",
            rank: "III",
            leaguePoints: 10,
            wins: 4,
            losses: 6,
          },
        ],
        date,
      )!,
    );
  }
  const read = repo.rankHistory.bind(repo);
  let reads = 0;
  repo.rankHistory = () => {
    reads++;
    return read();
  };
  const training = await buildPlayerContext(
    repo,
    thread,
    "Prepara mi entrenamiento sobre mi rango de ataque",
    [],
  );
  assert.equal(training.packet.rank_history, undefined);
  assert.equal(reads, 0);
  await (
    await sendChatMessage(deps, thread.id, {
      content: "¿Cómo han cambiado mis LP?",
      client_request_id: crypto.randomUUID(),
    })
  ).text();
  await Promise.all(work);
  const prompt = String(calls[0].prompt);
  assert.equal(reads, 1);
  assert.match(prompt, /"rank_history"/);
  assert.match(
    prompt,
    /"queue":"Solo\/Dúo".*"lp":52.*"change":\{"kind":"lp","value":28\}.*"observations":2/s,
  );
  assert.match(prompt, /"queue":"Flexible".*"position":"Plata III"/s);
  assert.match(prompt, new RegExp(latest.replaceAll(".", "\\.")));
  assert.doesNotMatch(prompt, /EUW1_\d+/);
  assert.match(String(calls[0].instructions), /No deduzcas LP por partida/);
});

test("followups keep their original match when a newer match arrives, with fresh annotations", async (t) => {
  const scenario = evaluation.player_statement;
  const { repo, thread, seed } = await setup(t, scenario.games);
  const newer = structuredClone(seed.matches[0]);
  newer.match_id = "EUW1_999999";
  newer.game_start_timestamp = 1799900000000;
  await repo.saveMatch(newer);
  const stamp = new Date().toISOString();
  await repo.saveAnnotation({
    id: "fresh-reflection",
    match_id: scenario.focus_match_id,
    event_id: null,
    goal_id: null,
    timestamp_seconds: 990,
    kind: "reflection",
    body: scenario.statement,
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
    [scenario.focus_match_id],
  );
  assert.deepEqual(followup.focus_match_ids, [scenario.focus_match_id]);
  assert.ok(JSON.stringify(followup.packet).includes(scenario.statement));
  assert.equal(followup.packet.match_evidence, undefined);
  const latest = await buildPlayerContext(
    repo,
    { ...thread, match_ids: [scenario.focus_match_id] },
    "Analiza mi última partida",
    [],
    followup.focus_match_ids,
  );
  assert.deepEqual(latest.focus_match_ids, ["EUW1_999999"]);
  const note = await buildPlayerContext(
    repo,
    thread,
    scenario.prompt,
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

test("an attached comparison persists the same filtered blocks, metric and cases shown in Evolución", async (t) => {
  const { repo, thread, seed, deps, chats, calls, work } = await setup(t);
  const goal = {
    ...seed.context.active_goals[0],
    after_game_start_timestamp: seed.matches[20].game_start_timestamp,
    monitor_metrics: ["deaths"],
  };
  const context = { ...seed.context, active_goals: [goal] };
  await repo.setMeta("context", context);
  const filters = {
    ...DEFAULT_EVOLUTION_FILTERS,
    champion: seed.matches[0].champion,
    patch: seed.matches[0].patch,
    size: 10 as const,
    metric: "deaths",
    mode: "mean" as const,
  };
  const matches = await repo.listMatches();
  const model = evolutionModel(
    { context, matches, annotations: [], sessions: [] },
    filters,
    goal.id,
  );
  const scope = prepareEvolutionScope(model, filters);
  assert.ok(scope);
  assert.equal(model.comparison.previous.n, 10);
  assert.equal(model.comparison.current.n, 10);
  const input = {
    content:
      "Analiza mi última partida EUW1_900001. Explícame la comparación adjunta.",
    match_ids: scope.example_ids,
    goal_ids: [goal.id],
    evolution_scope: scope,
    client_request_id: crypto.randomUUID(),
  };
  await (await sendChatMessage(deps, thread.id, input)).text();
  await Promise.all(work);
  assert.equal(calls.length, 1);
  assert.match(
    String(calls[0].instructions),
    /fija el indicador, filtros, bloques y ejemplos/,
  );
  const [snapshot] = (await chats.backup()).snapshots;
  const data = snapshot.data as {
    intent: string;
    focus_match_ids: string[];
    packet: {
      goal_metrics?: unknown;
      evolution_comparison: {
        goal_id: string;
        filters: typeof filters;
        metric: { id: string; aggregation: string };
        delta: number;
        blocks: {
          sample_size: number;
          measured_match_ids: string[];
          dates: { from: number; through: number };
          example: { match_id: string; value: number };
          value: number;
        }[];
      };
    };
  };
  assert.equal(data.intent, "progress");
  assert.deepEqual(data.focus_match_ids, scope.example_ids);
  assert.equal(data.packet.goal_metrics, undefined);
  const comparison = data.packet.evolution_comparison;
  assert.deepEqual(comparison.filters, filters);
  assert.equal(comparison.goal_id, goal.id);
  assert.equal(comparison.metric.id, "deaths");
  assert.equal(comparison.metric.aggregation, "mean");
  assert.equal(comparison.delta, model.comparison.delta);
  const [baseline, current] = comparison.blocks;
  const [quantitativeSource] = inventorySources(
    snapshot.data as Record<string, unknown>,
    snapshot.id,
  ).filter((source) => source.path.join(".") === "packet.evolution_comparison");
  assert.equal(quantitativeSource.type, "metric");
  assert.equal(quantitativeSource.unit, "muertes");
  assert.match(quantitativeSource.definition!, /Cuántas veces mueres/);
  assert.deepEqual(
    quantitativeSource.samples?.map(({ n, total, value, from, through }) => ({
      n,
      total,
      value,
      from,
      through,
    })),
    comparison.blocks.map((block) => ({
      n: block.sample_size,
      total: 10,
      value: block.value,
      ...block.dates,
    })),
  );
  assert.equal(baseline.dates.through, goal.after_game_start_timestamp);
  assert.ok(current.dates.from > goal.after_game_start_timestamp);
  for (const [block, sample, example] of [
    [baseline, model.comparison.previous, model.comparison.examples.previous],
    [current, model.comparison.current, model.comparison.examples.current],
  ] as const) {
    assert.equal(block.sample_size, 10);
    assert.equal(block.value, sample.value);
    assert.deepEqual(block.measured_match_ids, sample.matchIds);
    assert.equal(block.example.match_id, example?.match.match_id);
    assert.equal(block.example.value, example?.value);
  }

  await assert.rejects(
    sendChatMessage(deps, thread.id, {
      ...input,
      match_ids: ["EUW1_900001", scope.example_ids[1]],
      client_request_id: crypto.randomUUID(),
    }),
    /no coincide con las partidas o el objetivo/,
  );
  await assert.rejects(
    sendChatMessage(deps, thread.id, {
      ...input,
      evolution_scope: {
        ...scope,
        filters: { ...scope.filters, mode: "median" },
      },
    }),
    /ya corresponde a otra comparación/,
  );
  const newer = structuredClone(seed.matches[39]);
  newer.match_id = "EUW1_999999";
  newer.game_start_timestamp += 3600000;
  await repo.saveMatch(newer);
  await assert.rejects(
    sendChatMessage(deps, thread.id, {
      ...input,
      client_request_id: crypto.randomUUID(),
    }),
    /no coincide con las partidas o el objetivo/,
  );
  assert.equal(
    calls.length,
    1,
    "Reject stale comparisons before starting inference",
  );
});

test("the turn keeps only delivered sources, retains corrected evidence, and restores old and new snapshots", async (t) => {
  const { db, bucket, repo, chats, deps, thread, seed, work } = await setup(
    t,
    2,
  );
  const original = seed.matches[0];
  const observed = original.timeline!.events[0];
  const omitted = original.timeline!.events[1];
  const asked = {
    content: "¿Cómo practico el ejercicio?",
    client_request_id: crypto.randomUUID(),
  };
  const otherProfile = await new ProfilesRepository(
    db.asD1(),
    bucket.asR2(),
  ).create({
    label: "Otro entrenamiento",
    role: "MIDDLE",
    document: {
      schema_version: 3,
      player: { ...auditPlayer, riot_id: "Otro#TEST", puuid: "another-player" },
      matches: [],
    },
  });
  const otherChats = new ChatRepository(
    db.asD1(),
    bucket.asR2(),
    otherProfile.id,
  );
  const otherRepository = new Repository(
    db.asD1(),
    bucket.asR2(),
    otherProfile.id,
  );
  const otherDeps = { ...deps, chats: otherChats, repository: otherRepository };
  const foreignThread = await createChatThread(otherDeps, {});
  const foreignId = crypto.randomUUID();
  const foreignInventory = await buildCoachSourceInventory(foreignId, [
    {
      type: "player",
      path: ["packet", "statement"],
      label: "Dato ajeno",
      record: "Privado",
    },
  ]);
  const foreignTurn = await otherChats.beginTurn(
    foreignThread,
    {
      ...asked,
      match_ids: [],
      goal_ids: [],
    },
    { schema_version: 3, source_inventory: foreignInventory },
    undefined,
    foreignId,
  );
  await otherChats.finish(foreignTurn.message, "completed");
  const foreign = foreignInventory.sources[0].id;
  const forged = `source:${crypto.randomUUID()}:${"f".repeat(32)}`;
  let historical = "";
  deps.bridge.turn = async (input) => {
    const [page, comparison] = (await Promise.all([
      runCoachTool(
        deps,
        thread.id,
        "get_match_evidence",
        {
          match_id: original.match_id,
          event_id: observed.event_id,
          limit: 1,
        },
        String(input.run_id),
      ),
      runCoachTool(
        deps,
        thread.id,
        "compare_recent_matches",
        {
          games: 1,
        },
        String(input.run_id),
      ),
    ])) as { source_inventory: CoachSourceInventory }[];
    historical = page.source_inventory.sources.find(
      (source) => source.path.join(".") === "events.0",
    )!.id;
    assert.ok(
      comparison.source_inventory.sources.some(
        (source) => source.type === "metric",
      ),
    );
    const text = [
      historical,
      forged,
      foreign,
      omitted.event_id,
      evaluation.unknown_reference.citation,
    ]
      .map((id) => `[cita](${referenceHref(id)})`)
      .join(" ");
    return new Response(JSON.stringify({ type: "done", text }) + "\n");
  };
  const result = await (await sendChatMessage(deps, thread.id, asked)).text();
  await Promise.all(work);
  const answer = JSON.parse(result.trim().split("\n").at(-1)!)
    .message as ChatMessage;
  assert.equal(answer.source_inventory_version, 1);
  assert.deepEqual(
    coachTextParts(answer.content)
      .map((part) => part.referenceId)
      .filter(Boolean),
    [historical, ...Array(4).fill(unverifiedSourceId)],
  );
  const backup = chatBackupSchema.parse(await chats.backup());
  const data = backup.snapshots[0].data as Record<string, unknown>;
  assert.equal(data.schema_version, 3);
  assert.equal((data.tool_source_inventories as unknown[]).length, 2);
  assert.ok(
    inventorySources(data, backup.snapshots[0].id).some(
      (source) => source.id === historical,
    ),
  );

  const resolve = async (scope: ChatDependencies, ids: string[]) => {
    const response = await handleChatApi(
      new Request("http://local.invalid/api/coach/references", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ids }),
      }),
      ["coach", "references"],
      scope,
    );
    return ((await response.json()) as { references: CoachReference[] })
      .references;
  };
  const [first, fabricated, unauthorized] = await resolve(deps, [
    historical,
    forged,
    foreign,
  ]);
  assert.equal(first.kind, "source");
  assert.equal(first.freshness, "current");
  assert.equal(fabricated.kind, "unverified");
  assert.equal(unauthorized.kind, "unverified");
  assert.equal((await resolve(otherDeps, [historical]))[0].kind, "unverified");

  const corrected = structuredClone(original);
  corrected.timeline!.events[0].position = { x: 1234, y: 5678 };
  await repo.saveMatch(corrected);
  const [updated] = await resolve(deps, [historical]);
  assert.equal(updated.kind, "source");
  assert.equal(updated.freshness, "changed");
  assert.equal(updated.source.version, first.source.version);
  assert.deepEqual(updated.source.record, first.source.record);

  deps.bridge.turn = async () =>
    new Response(
      JSON.stringify({
        type: "done",
        text: `[otra consulta](${referenceHref(historical)})`,
      }) + "\n",
    );
  await (
    await sendChatMessage(deps, thread.id, {
      ...asked,
      client_request_id: crypto.randomUUID(),
    })
  ).text();
  const currentAnswer = (await chats.messages(thread.id)).at(-1)!;
  assert.equal(
    coachTextParts(currentAnswer.content)[0].referenceId,
    unverifiedSourceId,
  );

  const legacyId = await seedExchange(
    chats,
    thread,
    "Una cita anterior",
    `[partida](${referenceHref(original.match_id)})`,
  );
  const restored = await setup(t, 0);
  await restored.repo.importDocument(
    parseDocument({
      schema_version: 3,
      player: auditPlayer,
      matches: [corrected, seed.matches[1]],
      coaching_context: seed.context,
      web_coaching: chatBackupSchema.parse(await chats.backup()),
    }),
  );
  const restoredHistory = await restored.chats.messages(thread.id);
  assert.equal(
    restoredHistory.find((message) => message.id === answer.id)?.content,
    answer.content,
  );
  const legacy = restoredHistory.find((message) => message.id === legacyId);
  assert.ok(legacy);
  assert.equal(legacy.source_inventory_version, undefined);
  assert.equal(
    coachTextParts(legacy.content)[0].referenceId,
    original.match_id,
  );
  assert.deepEqual(await resolve(restored.deps, [historical]), [updated]);
});

test("the attached CS/min comparison shares its conditional interval or insufficient evidence", async (t) => {
  const { repo, seed } = await setup(t);
  await repo.saveMatches(
    seed.matches.map((match, index) => ({
      ...match,
      game_start_timestamp: 1793300000000 + index * 4 * 3_600_000,
      cs_per_min: (index % 20) / 2 + (index < 20 ? 0 : 1),
    })),
  );
  const history = {
    context: await repo.context(),
    matches: await repo.listMatches(),
  };
  for (const size of [20, 10] as const) {
    const filters = {
      ...DEFAULT_EVOLUTION_FILTERS,
      metric: "cs_per_min",
      size,
    };
    const model = evolutionModel(
      { ...history, annotations: [], sessions: [] },
      filters,
      "general",
    );
    const scope = prepareEvolutionScope(model, filters);
    assert.ok(scope);
    assert.equal(
      model.comparison.uncertainty?.status,
      size === 20 ? "available" : "insufficient",
    );
    const context = await buildPlayerContext(
      repo,
      { match_ids: scope.example_ids, goal_ids: [] },
      "Explícame la comparación adjunta.",
      [],
      [],
      { evolutionScope: scope },
    );
    const comparison = context.packet.evolution_comparison as {
      uncertainty: unknown;
    };
    assert.deepEqual(comparison.uncertainty, model.comparison.uncertainty);
  }
});

test("the evaluation fixture retains cohort drift and measured denominators in Coach context", async (t) => {
  const fixture = evaluation.different_cohorts;
  const size = fixture.size;
  assert(size === 20);
  const { repo, seed } = await setup(t, fixture.games);
  await repo.saveMatches(
    seed.matches.map((match, index) => {
      const group = index < size ? fixture.previous : fixture.current;
      return {
        ...match,
        game_start_timestamp: 1793300000000 + index * 4 * 3_600_000,
        champion: group.champion,
        patch: group.patch,
        cs_per_min: group.value,
      };
    }),
  );
  const filters = {
    ...DEFAULT_EVOLUTION_FILTERS,
    metric: fixture.metric,
    size,
  } as const;
  const model = evolutionModel(
    {
      context: await repo.context(),
      matches: await repo.listMatches(),
      annotations: [],
      sessions: [],
    },
    filters,
    "general",
  );
  assert.equal(model.comparison.mixed, true);
  assert.equal(model.comparison.delta, fixture.delta);
  const scope = prepareEvolutionScope(model, filters);
  assert.ok(scope);
  const { packet } = await buildPlayerContext(
    repo,
    { match_ids: scope.example_ids, goal_ids: [] },
    fixture.prompt,
    [],
    [],
    { evolutionScope: scope },
  );
  const comparison = packet.evolution_comparison as {
    delta: number;
    limitation: string;
    blocks: { value: number; sample_size: number; total_matches: number }[];
  };
  assert.equal(comparison.delta, fixture.delta);
  assert.match(comparison.limitation, /distintos campeones o parches/);
  assert.deepEqual(
    comparison.blocks.map(({ value, sample_size, total_matches }) => ({
      value,
      sample_size,
      total_matches,
    })),
    [fixture.previous, fixture.current].map(({ value, n }) => ({
      value,
      sample_size: n,
      total_matches: size,
    })),
  );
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
  const { prompt, games, timeline } = evaluation.missing_timeline;
  const { repo, thread, seed } = await setup(t, games);
  await repo.saveMatch({
    ...seed.matches[0],
    timeline,
    timeline_available: false,
  });
  const value = await buildPlayerContext(repo, thread, prompt, []);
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

test("ventanas de bajas propias separan cobertura, empates, ceros y extremos inclusivos", async (t) => {
  const { postKillWindows } = await import("../lib/domain/post-kill.ts");
  const { repo, seed } = await setup(t, 1);
  const match = (await repo.match(seed.matches[0].match_id))!;
  const timeline = match.timeline!;
  const event = timeline.events.find((e) => e.type === "CHAMPION_KILL")!;
  const own = match.participant_id;
  const rival = own === 1 ? 2 : 1;
  function sample(kills: number[], deaths: number[]) {
    const events = [...kills, ...deaths].map((s, i) => ({
      ...event,
      type: "CHAMPION_KILL",
      event_id: String(i),
      timestamp_seconds: s,
      killer_participant_id: i < kills.length ? own : rival,
      victim_participant_id: i < kills.length ? rival : own,
      assisting_participant_ids: [],
    }));
    return {
      ...match,
      kills: kills.length,
      deaths: deaths.length,
      assists: 0,
      timeline: { ...timeline, events },
    };
  }
  const clean = sample(
    [50, 55, 60, 100, match.game_duration_seconds - 4],
    [70, 100],
  );
  assert.deepEqual(postKillWindows(clean), [
    { seconds: 10, observed: 3, followed: 1, survived: 2, excluded: 2 },
    { seconds: 15, observed: 3, followed: 2, survived: 1, excluded: 2 },
    { seconds: 30, observed: 3, followed: 3, survived: 0, excluded: 2 },
  ]);
  assert.equal(postKillWindows(sample([10], [41]))![2].followed, 0);
  assert.equal(postKillWindows(sample([10], [40]))![2].followed, 1);
  assert.equal(postKillWindows(sample([], []))![0].observed, 0);
  assert.equal(postKillWindows({ ...clean, kills: 0 }), null);
  assert.equal(postKillWindows({ ...clean, timeline_available: false }), null);
  assert.equal(
    postKillWindows({
      ...clean,
      timeline: { ...clean.timeline, snapshots: [] },
    }),
    null,
  );
  const result = await coachingPatternExamples(repo, [], "fights", 5);
  const { collectCoachSourceDrafts } =
    await import("../lib/server/coach-evidence.ts");
  const inventory = await buildCoachSourceInventory(
    crypto.randomUUID(),
    collectCoachSourceDrafts(
      result,
      await repo.listMatches(),
      "get_pattern_examples",
    ),
  );
  const source = inventory.sources.find((s) => s.path.at(-1) === "post_kill");
  assert.ok(source);
  assert.match(String(source.record), /10 s .*15 s .*30 s /);
  assert.equal(
    source.match_versions?.[match.match_id],
    result.examples[0].timeline_evidence_version,
  );
  assert.equal(result.post_kill_coverage, 1);
  assert.equal(result.examples[0].post_kill?.length, 3);
});

test("decisión a 12:34 · el proveedor solo distingue los desenlaces al contrastar", async (t) => {
  const { decisionWindow } = await import("../lib/domain/decision-review.ts");
  const { repo, seed, deps, calls } = await setup(t, 1);
  const match = (await repo.match(seed.matches[0].match_id))!;
  const timeline = match.timeline!;
  const review = {
    version: 1 as const,
    match_id: match.match_id,
    seconds: 754,
  };
  const detail = {
    ...match,
    kills: 0,
    deaths: 0,
    assists: 0,
    game_duration_seconds: 1800,
    evidence_version: "v1",
    timeline: {
      ...timeline,
      data_quality: { valid_for_event_metrics: true },
      snapshots: [0, 720, 780, 1800].map((timestamp_seconds) => ({
        ...timeline.snapshots[0],
        timestamp_seconds,
        snapshot_id: "sample" + timestamp_seconds,
      })),
      events: [
        {
          event_id: "before",
          type: "WARD_PLACED",
          timestamp_seconds: 710,
          state_after: "FUTURO",
        },
        { event_id: "same", type: "ITEM_PURCHASED", timestamp_seconds: 754.5 },
        {
          event_id: "dragon",
          type: "ELITE_MONSTER_KILL",
          timestamp_seconds: 770,
          killer_team_id: 100,
        },
      ],
    },
  };
  const event = detail.timeline.events[2];
  t.mock.method(repo, "match", async () => detail);
  const thread = await createChatThread(deps, { review, title: "FUTURO" });
  const before = decisionWindow(detail, review, false);
  assert.equal(before.before?.offset_seconds, -34);
  assert.equal(before.events.length, 1);
  assert.equal(decisionWindow(detail, { seconds: 0 }, false).before, null);
  assert.equal(
    decisionWindow({ ...detail, timeline: null }, review, false).omitted,
    null,
  );
  assert.equal(
    decisionWindow({ ...detail, deaths: 1 }, review, false).coverage,
    "scoreboard",
  );
  const malformed = structuredClone(detail);
  Object.assign(malformed.timeline.events[0], {
    type: { result: "FUTURO" },
    assisting_participant_ids: [{ result: "FUTURO" }],
  });
  Object.assign(malformed.timeline.snapshots[1], {
    player: { x: { result: "FUTURO" } },
    team_state: { gold_diff: { result: "FUTURO" } },
  });
  assert.doesNotMatch(
    JSON.stringify(decisionWindow(malformed, review, false)),
    /FUTURO/,
  );
  const after = decisionWindow(detail, review, true);
  assert.equal(after.after?.timestamp_seconds, 780);
  assert.equal(after.events[1].phase, "uncertain");
  const original = deps.bridge.turn.bind(deps.bridge);
  deps.bridge.turn = async (input) => {
    await assert.rejects(
      runCoachTool(deps, thread.id, "get_match", { match_id: match.match_id }),
      /solo admite/,
    );
    return original(input);
  };
  async function ask(
    phase: "initial" | "contrast",
    method: "direct" | "explain" | "question" | "hint" = "direct",
    content = "Quería ir al río. ¿Qué coste tenía salir?",
  ) {
    const n = calls.length;
    const response = await sendChatMessage(deps, thread.id, {
      content,
      client_request_id: crypto.randomUUID(),
      decision: { phase, method },
    });
    await response.text();
    assert.equal(calls.length, n + 1);
    return String(calls.at(-1)!.prompt);
  }
  const plan = await repo.context();
  const first = await ask("initial");
  assert.doesNotMatch(
    first,
    /FUTURO|770|780|ITEM_PURCHASED|"win"|Respuesta sintética/,
  );
  const contrast = await ask("contrast");
  assert.match(contrast, /Respuesta sintética/);
  assert.match(String(calls.at(-1)!.instructions), /criterio medible/);
  assert.deepEqual(await repo.context(), plan);
  event.killer_team_id = 200;
  detail.win = !detail.win;
  detail.evidence_version = "v2";
  assert.equal(await ask("initial"), first);
  assert.notEqual(await ask("contrast"), contrast);
  for (const method of ["explain", "question", "hint"] as const) {
    await ask("initial", method);
    assert.notEqual(calls.at(-1)!.instructions, calls[0].instructions);
  }
  const fight = await ask(
    "initial",
    "direct",
    "¿Esquivé la habilidad en la pelea?",
  );
  assert.doesNotMatch(fight, /damage_details|state_after|770|780/);
  const freeze = await ask(
    "initial",
    "hint",
    "¿Cómo reconozco una congelación?",
  );
  assert.match(freeze, /congelación/);
  const clarification = await ask(
    "initial",
    "direct",
    "Quería cubrir la retirada. No recuerdo la oleada.",
  );
  assert.doesNotMatch(clarification, /770|780/);
  assert.match(clarification, /congelación/);
  const natural = async (content: string, id = thread.id) => {
    await (
      await sendChatMessage(deps, id, {
        client_request_id: crypto.randomUUID(),
        content,
      })
    ).text();
    return JSON.parse(
      String(calls.at(-1)!.prompt)
        .split("<coaching_data_json>")[1]
        .split("</coaching_data_json>")[0],
    ).packet;
  };
  const other = await createChatThread(deps, { review });
  await natural("¿Salgo al dragón?");
  await natural("Otra jugada", other.id);
  const memory = await natural("No lo recuerdo");
  assert.equal(memory.decision.method, "direct");
  assert.equal(memory.dialogue.at(-1).coach, "¿Hacia dónde iba la oleada?");
  assert.doesNotMatch(JSON.stringify(memory), /Otra jugada/);
  assert.equal((await natural("Dame una pista")).decision.method, "hint");
  assert.equal((await natural("Explícamelo tú")).decision.method, "direct");
  const later = await natural(
    "Ahora veamos qué pasó y qué podría haber hecho mejor",
  );
  assert.equal(later.decision.phase, "contrast");
  assert.equal(later.window.after.timestamp_seconds, 780);
  const resumed = await natural("No me acuerdo");
  assert.doesNotMatch(
    JSON.stringify(resumed),
    /Otra jugada|770|780|veamos qué pasó|FUTURO/,
  );
  assert.match(JSON.stringify(resumed), /cubrir la retirada/);
  assert.equal(
    (await natural("No me digas qué pasó después")).decision.phase,
    "initial",
  );
  await assert.rejects(
    sendChatMessage(deps, thread.id, {
      content: "lista",
      client_request_id: crypto.randomUUID(),
      suggest_moments: "all",
    }),
    /retrospectiva/,
  );
  const dense = {
    ...detail,
    deaths: 1,
    timeline: {
      ...detail.timeline,
      events: [
        ...Array.from({ length: 12 }, (_, i) => ({
          event_id: String(i),
          type: "WARD_PLACED",
          timestamp_seconds: 700 + i,
        })),
        {
          event_id: "death",
          type: "CHAMPION_KILL",
          timestamp_seconds: 754,
          victim_participant_id: detail.participant_id,
        },
      ],
    },
  };
  const point = { ...review, event_id: "death" };
  const old = await coachingEvidence(
    repo,
    match.match_id,
    { at_seconds: 754 },
    dense,
  );
  const selected = decisionWindow(dense, point, true);
  assert.ok(
    old && old.events && !old.events.some((e) => e.event_id === "death"),
  );
  assert.equal(selected.events[11].selected, true);
  assert.equal(selected.omitted, 1);
  const twelfth = structuredClone(dense);
  twelfth.timeline.events.shift();
  assert.equal(decisionWindow(twelfth, point, true).events[11].selected, true);
  assert.equal(decisionWindow(twelfth, point, true).omitted, 0);
  assert.equal(
    decisionWindow(dense, point, true, 1).events[0].timestamp_seconds,
    700,
  );
  const burst = structuredClone(dense);
  burst.timeline.events.push(
    ...Array.from({ length: 47 }, (_, i) => ({
      event_id: "buy" + i,
      type: "ITEM_PURCHASED",
      timestamp_seconds: 751 + i / 20,
    })),
  );
  burst.timeline.events.push({
    event_id: "later-buy",
    type: "ITEM_PURCHASED",
    timestamp_seconds: 783,
  });
  const contrastBurst = decisionWindow(burst, point, true);
  assert.ok(contrastBurst.events.some((e) => e.selected));
  assert.ok(
    contrastBurst.events.some(
      (e) => e.phase === "after" && e.timestamp_seconds === 783,
    ),
  );
  const prior = decisionWindow(burst, point, false);
  assert.ok(prior.events.every((e) => e.phase === "before"));
  assert.equal(prior.events.length, 12);
  assert.ok(prior.events.some((e) => e.timestamp_seconds === 711));
  t.diagnostic(
    JSON.stringify({
      initialBytes: Buffer.byteLength(first),
      contrastBytes: Buffer.byteLength(contrast),
      oldDenseBytes: Buffer.byteLength(JSON.stringify(old)),
      denseBytes: Buffer.byteLength(JSON.stringify(selected)),
      requests: calls.length,
      fightBytes: Buffer.byteLength(fight),
      freezeBytes: Buffer.byteLength(freeze),
      clarificationBytes: Buffer.byteLength(clarification),
    }),
  );
});

test("una nota solo entra en el contraste de su instante y se revisa tras una corrección", async (t) => {
  const { repo, seed, deps, calls } = await setup(t, 1);
  const match_id = seed.matches[0].match_id;
  const stamp = new Date().toISOString();
  const note = {
    id: "note-zero",
    match_id,
    event_id: null,
    goal_id: null,
    timestamp_seconds: 0,
    kind: "reflection" as const,
    body: "PERDIMOS_RÍO",
    decision: "INTENCIÓN_PROPIA",
    exercise_applied: null,
    vod_url: "https://example.org/privado",
    vod_offset_seconds: 0,
    created_at: stamp,
    updated_at: stamp,
  };
  await repo.saveAnnotation(note);
  const thread = await createChatThread(deps, {
    review: { version: 1, match_id, seconds: 0, annotation_id: note.id },
  });
  async function ask(phase: "initial" | "contrast", content: string) {
    const response = await sendChatMessage(deps, thread.id, {
      content,
      client_request_id: crypto.randomUUID(),
      decision: { phase, method: "direct" },
    });
    await response.text();
    return String(calls.at(-1)!.prompt);
  }
  assert.doesNotMatch(
    await ask("initial", "¿Qué opciones tenía?"),
    /PERDIMOS|INTENCIÓN_PROPIA|privado/,
  );
  const contrast = await ask("contrast", "CONTRASTE_ANTIGUO");
  assert.match(contrast, /PERDIMOS_RÍO/);
  assert.match(contrast, /INTENCIÓN_PROPIA/);
  assert.doesNotMatch(contrast, /privado/);
  await repo.saveAnnotation({ ...note, body: "CORRECCIÓN" });
  const updated = await ask("contrast", "¿Qué pasó después?");
  assert.match(updated, /CORRECCIÓN/);
  assert.doesNotMatch(updated, /PERDIMOS|CONTRASTE_ANTIGUO/);
  await repo.saveAnnotation({ ...note, timestamp_seconds: 1 });
  assert.doesNotMatch(
    await ask("contrast", "Revisa de nuevo"),
    /PERDIMOS|CORRECCIÓN|INTENCIÓN_PROPIA/,
  );
});

test("el contraste solo se abre ante una petición explícita, incluso si se pide una mejora", async () => {
  const { reviewIntent } = await import("../lib/domain/decision-review.ts");
  for (const text of [
    "Veamos qué pasó",
    "Ahora veamos qué pasó y qué podría haber hecho mejor",
    "Ahora, veamos qué pasó después y qué puedo mejorar.",
    "Por favor, dime el desenlace y qué debería haber hecho diferente",
    "¿Qué ocurrió después y qué practicarías?",
  ])
    assert.equal(reviewIntent(text).phase, "contrast", text);
  for (const text of [
    "No veamos qué pasó",
    "¿Qué podría haber hecho mejor?",
    "Ahora no me digas qué pasó después",
    "Veamos qué pasó sin contar el desenlace",
    "Si te pregunto qué ocurrió después, dame una pista",
    "No lo recuerdo",
  ])
    assert.equal(reviewIntent(text).phase, "initial", text);
});
