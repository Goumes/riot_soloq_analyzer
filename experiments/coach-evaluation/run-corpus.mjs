import { once } from "node:events";
import { spawn, execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { platform, release, arch, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseDocument } from "../../web/lib/domain/importer.ts";
import {
  DEFAULT_EVOLUTION_FILTERS,
  evolutionModel,
} from "../../web/lib/domain/evolution.ts";
import { prepareEvolutionScope } from "../../web/lib/domain/evolution-scope.ts";
import { HttpCoachBridge } from "../../web/lib/server/chat-bridge.ts";
import {
  createChatThread,
  sendChatMessage,
} from "../../web/lib/server/chat.ts";
import { handleChatApi } from "../../web/lib/server/chat-api.ts";
import { ChatRepository } from "../../web/lib/server/chat-repository.ts";
import { HttpError } from "../../web/lib/server/http.ts";
import { Repository } from "../../web/lib/server/repository.ts";
import { MemoryR2, SQLiteD1 } from "../../web/tests/helpers/storage.ts";
import fixture from "../../web/tests/fixtures/coach-evaluation-v1.json" with { type: "json" };

const [inputs, destination, selection] = process.argv.slice(2);
if (
  !inputs ||
  !destination ||
  (selection && !Object.hasOwn(fixture.scenarios, selection))
) {
  throw new Error(
    "Indica el directorio de copias v3, un directorio para los resultados y, opcionalmente, un caso.",
  );
}
const output = resolve(destination);
const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const token = randomBytes(32).toString("base64url");
const codex = process.env.SOLOQ_EVAL_CODEX || "codex";
const python = process.env.SOLOQ_EVAL_PYTHON || "python";
const bridgePort = Number(process.env.SOLOQ_EVAL_BRIDGE_PORT || 18767);
const runtime = await mkdtemp(join(tmpdir(), "soloq-coach-corpus-"));
let deps;
let bridgeProcess;
let origin;
const api = createServer(async (req, res) => {
  const parts = req.url?.split("/").filter(Boolean);
  const callback = /^\/api\/coach\/(tools|runs\/[a-zA-Z0-9-]+\/complete)$/.test(
    req.url ?? "",
  );
  if (!deps || req.method !== "POST" || !callback) {
    res.writeHead(404).end();
    return;
  }
  try {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const request = new Request(origin + req.url, {
      method: "POST",
      headers: req.headers,
      body: Buffer.concat(chunks),
    });
    const result = await handleChatApi(request, parts.slice(1), deps);
    res.writeHead(result.status, Object.fromEntries(result.headers));
    res.end(await result.text());
  } catch (error) {
    const status = error instanceof HttpError ? error.status : 500;
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({ error: status < 500 ? error.message : "Error interno" }),
    );
  }
});

try {
  await mkdir(output, { recursive: true });
  api.listen(0, "127.0.0.1");
  await once(api, "listening");
  origin = `http://127.0.0.1:${api.address().port}`;
  bridgeProcess = spawn(
    python,
    [
      "-m",
      "coach_bridge",
      "--runtime",
      runtime,
      "--port",
      String(bridgePort),
      "--app-url",
      origin,
      "--codex",
      codex,
    ],
    {
      env: { ...process.env, SOLOQ_COACH_BRIDGE_TOKEN: token },
      stdio: ["ignore", "pipe", "inherit"],
    },
  );
  const ready = await Promise.race([
    once(bridgeProcess.stdout, "data").then(([chunk]) => String(chunk)),
    once(bridgeProcess, "exit").then(([code]) => {
      throw new Error(`El puente terminó con código ${code}.`);
    }),
  ]);
  if (!ready.includes(`127.0.0.1:${bridgePort}`))
    throw new Error("El puente no confirmó el puerto esperado.");
  const bridge = new HttpCoachBridge(`http://127.0.0.1:${bridgePort}`, token);
  const status = await bridge.status();
  if (!status.authenticated || !status.models.length)
    throw new Error(
      status.message ||
        "El puente necesita una sesión de ChatGPT con modelos disponibles.",
    );
  const environment = {
    commit: execFileSync("git", ["rev-parse", "HEAD"], {
      encoding: "utf8",
    }).trim(),
    source_diff_sha256: sha256(
      execFileSync("git", ["diff", "HEAD", "--", "web/lib", "coach_bridge"]),
    ),
    node: process.version,
    codex: execFileSync(codex, ["--version"], { encoding: "utf8" }).trim(),
    python: execFileSync(python, ["--version"], { encoding: "utf8" }).trim(),
    platform: `${platform()} ${release()} ${arch()}`,
    executed_at: new Date().toISOString(),
    mode: "integrated_local",
  };
  let failures = 0;
  for (const [name, scenario] of Object.entries(fixture.scenarios)) {
    if (selection && selection !== name) continue;
    const sqlite = new SQLiteD1();
    try {
      const bucket = new MemoryR2().asR2();
      const repository = new Repository(sqlite.asD1(), bucket);
      const chats = new ChatRepository(sqlite.asD1(), bucket);
      const work = [];
      deps = {
        repository,
        chats,
        bridge,
        appUrl: origin,
        token,
        keepAlive: (promise) => work.push(promise),
      };
      const raw = await readFile(join(inputs, name + ".json"));
      await repository.importDocument(parseDocument(JSON.parse(raw)));
      const before = JSON.stringify(await repository.context());
      const matches = await repository.listMatches();
      let scope;
      if (name === "different_cohorts") {
        const filters = {
          ...DEFAULT_EVOLUTION_FILTERS,
          metric: scenario.metric,
          size: scenario.size,
        };
        const model = evolutionModel(
          {
            context: await repository.context(),
            matches,
            annotations: [],
            sessions: [],
          },
          filters,
          "general",
        );
        scope = prepareEvolutionScope(model, filters);
        if (!scope)
          throw new Error("La comparación del corpus necesita dos muestras.");
      }
      const matchIds =
        scope?.example_ids ??
        (scenario.focus_match_id
          ? [scenario.focus_match_id]
          : name === "missing_timeline"
            ? [matches[0].match_id]
            : []);
      const thread = await createChatThread(deps, {
        match_ids: matchIds,
        goal_ids: [],
      });
      const response = await sendChatMessage(deps, thread.id, {
        content: scenario.prompt,
        match_ids: matchIds,
        goal_ids: [],
        client_request_id: crypto.randomUUID(),
        ...(scope && { evolution_scope: scope }),
      });
      const events = (await response.text())
        .trim()
        .split("\n")
        .filter(Boolean)
        .map(JSON.parse);
      await Promise.all(work);
      const backup = await chats.backup();
      const answer = backup.messages.find(({ role }) => role === "assistant");
      const trainingUnchanged =
        before === JSON.stringify(await repository.context());
      const inference = answer?.inference;
      const codes = events
        .filter(({ type }) => type === "error")
        .map(({ code, message }) => ({ code, message }));
      await writeFile(
        join(output, name + ".json"),
        JSON.stringify(
          {
            environment,
            fixture_sha256: sha256(raw),
            inference,
            training_unchanged: trainingUnchanged,
            scenario: name,
            prompt: scenario.prompt,
            errors: codes,
            backup,
          },
          null,
          2,
        ) + "\n",
        { flag: "wx" },
      );
      if (answer?.status !== "completed" || !trainingUnchanged) failures++;
      console.log(
        name,
        answer?.status ?? "missing",
        inference?.model ?? "",
        inference?.effort ?? "",
        ...codes.map(({ code }) => code),
      );
    } catch (error) {
      failures++;
      console.error(name, error.message);
    } finally {
      deps = undefined;
      sqlite.close();
    }
  }
  if (failures) process.exitCode = 1;
} finally {
  api.close();
  if (bridgeProcess?.pid && bridgeProcess.exitCode === null) {
    bridgeProcess.kill("SIGTERM");
    await once(bridgeProcess, "exit");
  }
  await rm(runtime, { recursive: true, force: true });
}
