// Offline audit: real SQLite/R2 boundaries, synthetic fixtures, zero inference calls.
import { writeFileSync } from "node:fs";
import { pathToFileURL, fileURLToPath } from "node:url";
const root = process.env.SOLOQ_AUDIT_ROOT
  ? pathToFileURL(process.env.SOLOQ_AUDIT_ROOT.replace(/\/$/, "") + "/")
  : new URL("../../", import.meta.url);
const moduleAt = (path) => import(new URL(path, root));
const [
  { SQLiteD1, MemoryR2 },
  { Repository },
  { ChatRepository },
  { createChatThread, sendChatMessage, runCoachTool },
  { seedCoachScenario, seedExchange },
] = await Promise.all([
  moduleAt("web/tests/helpers/storage.ts"),
  moduleAt("web/lib/server/repository.ts"),
  moduleAt("web/lib/server/chat-repository.ts"),
  moduleAt("web/lib/server/chat.ts"),
  moduleAt("web/tests/helpers/coach-scenario.ts"),
]);
const output = [];
for (const [scenario, content, games, turns] of [
  ["new_player", "Prepara mi primer entrenamiento", 0, 0],
  ["general", "¿Cómo funciona el freeze y cuándo me interesa?", 40, 0],
  ["latest_match", "Analicemos mi última partida", 40, 0],
  ["progress", "¿He mejorado respecto a mis partidas anteriores?", 40, 0],
  ["goal", "¿Cómo va mi objetivo actual?", 40, 0],
  ["long_8", "¿Qué debería haber hecho en esa jugada?", 40, 8],
  ["long_32", "¿Qué debería haber hecho en esa jugada?", 40, 32],
  ["prior_decision", "Retoma lo que acordamos en el chat anterior", 40, 0],
]) {
  const db = new SQLiteD1(),
    bucket = new MemoryR2(),
    repository = new Repository(db.asD1(), bucket.asR2()),
    chats = new ChatRepository(db.asD1(), bucket.asR2());
  try {
    const seed = await seedCoachScenario(repository, games);
    if (!games)
      await repository.setMeta("context", {
        ...seed.context,
        active_goals: [],
        hypotheses: [],
        coaching_history: [],
      });
    const calls = [],
      work = [];
    const bridge = {
      status: async () => ({
        connected: true,
        authenticated: true,
        auth_mode: "chatgpt",
        model_available: true,
        high_available: true,
        models: [
          {
            model: "catalog-benchmark",
            display_name: "Benchmark sintético",
            efforts: ["medium"],
            default_effort: "medium",
            is_default: true,
          },
        ],
      }),
      run: async () => null,
      turn: async (value) => {
        calls.push(value);
        return new Response(
          JSON.stringify({
            type: "done",
            text: "Respuesta sintética de control.",
          }) + "\n",
        );
      },
    };
    const deps = {
      repository,
      chats,
      bridge,
      appUrl: "http://127.0.0.1:5173",
      token: "synthetic-token-12345678901234567890",
      keepAlive: (p) => work.push(p),
    };
    if (games)
      for (let i = 0; i < 3; i++) {
        const thread = await createChatThread(deps, {
          title: i === 0 ? "Decidir cuándo perseguir" : "Revisión de oleadas",
        });
        for (let j = 0; j < 2; j++)
          await seedExchange(
            chats,
            thread,
            "Acordamos revisar una persecución después de ganar una pelea.",
            "Revisa dónde podría estar el jungla antes de perseguir y anota qué elegiste. ".repeat(
              20,
            ),
          );
      }
    const thread = await createChatThread(deps, {});
    for (let i = 0; i < turns; i++)
      await seedExchange(
        chats,
        thread,
        i === 0
          ? "Decidimos practicar no perseguir sin saber dónde está el jungla."
          : "¿Cuándo vuelvo a base después de empujar?",
        "Es una recomendación, no una observación verificada. Mira la oleada y dónde están los rivales antes de volver a base. ".repeat(
          20,
        ),
      );
    const started = performance.now();
    await (
      await sendChatMessage(deps, thread.id, {
        content,
        client_request_id: crypto.randomUUID(),
      })
    ).text();
    await Promise.all(work);
    const prompt = calls[0].prompt,
      instructions = calls[0].instructions ?? "";
    const data = JSON.parse(
      prompt
        .split("<coaching_data_json>")[1]
        .split("</coaching_data_json>")[0]
        .trim(),
    );
    const row = {
      scenario,
      application_characters: prompt.length + instructions.length,
      estimated_application_tokens: Math.ceil(
        (prompt.length + instructions.length) / 4,
      ),
      context_build_ms: Math.round((performance.now() - started) * 100) / 100,
      sections_characters: Object.fromEntries(
        Object.entries(data).map(([key, value]) => [
          key,
          JSON.stringify(value).length,
        ]),
      ),
      tools_characters: {},
    };
    await chats.beginTurn(
      await chats.thread(thread.id),
      {
        content: "Consulta de medición",
        client_request_id: crypto.randomUUID(),
        match_ids: [],
        goal_ids: games ? ["audit-survival"] : [],
      },
      {},
    );
    for (const [name, args] of [
      ["get_coaching_context", {}],
      ["list_matches", {}],
      ...(games
        ? [
            ["get_match", { match_id: "EUW1_900039" }],
            ["get_match_evidence", { match_id: "EUW1_900039" }],
            ["compare_recent_matches", {}],
          ]
        : []),
    ])
      row.tools_characters[name] = JSON.stringify(
        await runCoachTool(deps, thread.id, name, args),
      ).length;
    output.push(row);
  } finally {
    db.close();
  }
}
const result = {
  schema_version: 1,
  scope:
    "Application payload only; provider base instructions, tool schemas and inference excluded",
  token_estimate: "ceil(characters/4); approximate, not provider tokenization",
  scenarios: output,
};
if (process.argv[2]) {
  writeFileSync(process.argv[2], JSON.stringify(result, null, 2) + "\n");
  console.log(
    `Audit written to ${process.argv[2]} using ${fileURLToPath(root)}`,
  );
} else console.log(JSON.stringify(result, null, 2));
