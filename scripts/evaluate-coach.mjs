// Explicit opt-in: evaluate synthetic coaching turns with your ChatGPT account.
if (!process.argv.includes("--live")) {
  console.log(
    "Use node --experimental-transform-types scripts/evaluate-coach.mjs --live [--workspace|--guided|--smoke] [--model=id] [--effort=id] [output.json]. Uses synthetic temporary storage and consumes ChatGPT quota.",
  );
  process.exit(0);
}
import { fileURLToPath } from "node:url";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resolveCoachReferences } from "../web/lib/server/coach-references.ts";
import { SQLiteD1, MemoryR2 } from "../web/tests/helpers/storage.ts";
import { Repository } from "../web/lib/server/repository.ts";
import { ChatRepository } from "../web/lib/server/chat-repository.ts";
import { HttpCoachBridge } from "../web/lib/server/chat-bridge.ts";
import {
  coachChoiceSchema,
  resolveCoachModel,
} from "../web/lib/domain/chat.ts";
import { handleChatApi } from "../web/lib/server/chat-api.ts";
import { createChatThread, sendChatMessage } from "../web/lib/server/chat.ts";
import { seedCoachScenario } from "../web/tests/helpers/coach-scenario.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const outputPath =
  process.argv.find((arg, index) => index > 1 && !arg.startsWith("--")) ||
  join(tmpdir(), "soloq-coach-evaluation.json");
const runtime = mkdtempSync(join(tmpdir(), "soloq-coach-eval-"));
const token = crypto.randomUUID() + crypto.randomUUID();
const db = new SQLiteD1(),
  bucket = new MemoryR2();
const repository = new Repository(db.asD1(), bucket.asR2()),
  chats = new ChatRepository(db.asD1(), bucket.asR2());
await seedCoachScenario(repository);

const work = [];
let deps;
const app = createServer(async (req, res) => {
  try {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const url = deps.appUrl + req.url;
    const request = new Request(url, {
      method: req.method,
      headers: req.headers,
      ...(req.method === "POST" ? { body: Buffer.concat(chunks) } : {}),
    });
    const response = await handleChatApi(
      request,
      new URL(url).pathname.split("/").slice(2),
      deps,
    );
    res.writeHead(response.status, Object.fromEntries(response.headers));
    for await (const chunk of response.body) res.write(chunk);
    res.end();
  } catch (e) {
    res.writeHead(500, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: { message: String(e) } }));
  }
});
await new Promise((resolve) => app.listen(0, "127.0.0.1", resolve));
const port = app.address().port;
const reserve = createServer();
await new Promise((resolve) => reserve.listen(0, "127.0.0.1", resolve));
const bridgePort = reserve.address().port;
await new Promise((resolve) => reserve.close(resolve));
const bridge = new HttpCoachBridge(`http://127.0.0.1:${bridgePort}`, token);
deps = {
  repository,
  chats,
  bridge,
  appUrl: `http://127.0.0.1:${port}`,
  token,
  keepAlive: (p) => work.push(p),
};
const child = spawn(
  join(root, ".venv/bin/python"),
  [
    "-m",
    "coach_bridge",
    "--app-url",
    deps.appUrl,
    "--port",
    String(bridgePort),
    "--runtime",
    runtime,
    "--codex",
    join(root, "node_modules/.bin/codex"),
  ],
  {
    cwd: root,
    env: { ...process.env, SOLOQ_COACH_BRIDGE_TOKEN: token },
    stdio: ["ignore", "ignore", "ignore"],
  },
);
const output = [];
const option = (key) =>
  process.argv
    .find((arg) => arg.startsWith(`--${key}=`))
    ?.slice(key.length + 3);
try {
  let status;
  for (let attempt = 0; attempt < 30; attempt++) {
    await new Promise((r) => setTimeout(r, 500));
    status = await bridge.status();
    if (status.authenticated || status.connected) break;
  }
  const choice = coachChoiceSchema.parse({
    model: option("model"),
    effort: option("effort"),
  });
  const selection = resolveCoachModel(status?.models ?? [], choice);
  console.log(
    JSON.stringify({
      ready: Boolean(status?.authenticated && selection),
      model: selection?.model.model,
      effort: selection?.effort,
    }),
  );
  if (!status?.authenticated || !selection)
    throw new Error(
      "La sesión no ofrece la configuración de coaching elegida.",
    );
  const cases = process.argv.includes("--smoke")
    ? [
        "Explica en una frase cómo puedo saber si una oleada se acerca a mi torre.",
      ]
    : process.argv.includes("--guided")
      ? [
          "En varias partidas de ADC persigo a un rival tocado después de ganar una pelea y termino muriendo. Investiga posibles causas en mis partidas y en guías públicas. Quiero trabajarlo contigo, pregúntame qué necesitas saber antes de darlo por resuelto.",
          "En la jugada vi al jungla rival lejos, pero yo no tenía Destello y mi Support iba a volver a base. Pensé que podía rematar al rival antes de que llegara ayuda. ¿Cambia eso tu hipótesis? Propón una regla para la siguiente partida. Aún no guardes un objetivo.",
          "Por cierto, ¿qué es una oleada lenta?",
        ]
      : process.argv.includes("--workspace")
        ? [
            "¿Cómo va mi entrenamiento de decidir cuándo dejar de perseguir? Revisa mi progreso y dime qué practicar ahora.",
            "Prepara y guarda un nuevo plan para elegir qué peleas aceptar según los rivales que veo y la ayuda que tengo. Sustituye mi objetivo activo y prepara una revisión que me ayude a practicarlo.",
          ]
        : [
            "Analicemos mi última partida. Resume dos cosas útiles y la jugada más importante.",
            "No sabía dónde estaba el jungla y seguí persiguiendo al rival porque parecía una baja gratis. ¿Qué debería haber hecho?",
            "Crea y guarda un nuevo plan más general para elegir cuándo pelear y cuándo parar. Sustituye el objetivo que tengo activo.",
          ];
  const thread = await createChatThread(deps, {});
  for (const [index, content] of cases.entries()) {
    const started = performance.now();
    const response = await sendChatMessage(deps, thread.id, {
      content,
      inference: choice,
      client_request_id: crypto.randomUUID(),
    });
    const events = (await response.text())
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    await Promise.all(work);
    const messages = await chats.messages(thread.id);
    const answer = messages
      .filter((message) => message.role === "assistant")
      .at(-1);
    const references = [
      ...answer.content.matchAll(/soloq:\/\/reference\/([^\s)]+)/g),
    ].map((match) => decodeURIComponent(match[1]));
    const resolved = await resolveCoachReferences(repository, references);
    if (resolved.some((ref) => ref.kind === "unavailable"))
      throw new Error(
        "The coach cited a reference outside the synthetic account.",
      );
    if (answer.status !== "completed")
      throw new Error("The coach did not complete the turn.");
    const result = {
      case: index + 1,
      valid_references: true,
      question: content,
      status: answer.status,
      text: answer.content,
      tools: events
        .filter((event) => event.type === "tool")
        .map((event) => event.name),
      goals: (await repository.context()).active_goals,
      thread: await chats.thread(thread.id),
      proposals: await chats.proposals(thread.id),
      usage: answer.usage,
      milliseconds: Math.round(performance.now() - started),
      run: answer.run_id,
    };
    output.push(result);
    console.log(
      JSON.stringify({
        case: index + 1,
        status: result.status,
        tools: result.tools,
        goals: result.goals.length,
        followup_phase: result.thread?.coaching_followup?.phase,
        usage: result.usage,
        milliseconds: result.milliseconds,
      }),
    );
    writeFileSync(outputPath, JSON.stringify(output, null, 2), { mode: 0o600 });
  }
  console.log(`Synthetic evaluation written to ${outputPath}`);
} finally {
  if (child.exitCode === null && child.signalCode === null) {
    const exited = new Promise((resolve) => child.once("exit", resolve));
    child.kill("SIGTERM");
    await exited;
  }
  await new Promise((resolve) => app.close(resolve));
  db.close();
  rmSync(runtime, { recursive: true, force: true });
}
