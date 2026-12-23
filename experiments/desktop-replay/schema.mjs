// Standalone, player-initiated probe. No route or credentials from the caller.
import { request } from "node:https";
import { createInterface } from "node:readline/promises";
import { guardReplayRequest } from "../../desktop/replay.mjs";
import { owner, riotRoot, sameOwner } from "../../desktop/replay-windows.mjs";

export async function fetchSchema(stage, check = owner, send = request) {
  const signal = AbortSignal.timeout(22000);
  stage("Raiz");
  const ca = await riotRoot();
  stage("Proceso y escucha");
  const instance = await check(0, signal);
  stage("TLS");
  return new Promise((resolve, reject) => {
    let verified = false;
    const req = send(
      {
        hostname: "127.0.0.1",
        port: 2999,
        method: "GET",
        path: "/swagger/v3/openapi.json",
        agent: false,
        ca,
        rejectUnauthorized: true,
        signal,
        maxHeaderSize: 16384,
        headers: { Accept: "application/json", "Accept-Encoding": "identity" },
      },
      async (response) => {
        try {
          if (
            !verified ||
            response.statusCode !== 200 ||
            response.headers["content-encoding"]
          )
            throw new Error();
          stage("Lectura del esquema");
          const chunks = [];
          let size = 0;
          for await (const chunk of response) {
            size += chunk.length;
            if (size > 2 * 1024 * 1024) throw new Error();
            chunks.push(chunk);
          }
          if (!response.complete) throw new Error();
          stage("Estabilidad");
          if ((await check(0, signal)) !== instance) throw new Error();
          signal.throwIfAborted();
          stage("Formato OpenAPI");
          resolve(
            JSON.parse(
              new TextDecoder("utf-8", { fatal: true }).decode(
                Buffer.concat(chunks),
              ),
            ),
          );
        } catch {
          if (!verified) req.destroy();
          response.destroy();
          reject(new Error());
        }
      },
    );
    req.on("error", reject);
    req.once("socket", (socket) => {
      const ready = guardReplayRequest(req, socket, reject);
      socket.once("secureConnect", async () => {
        try {
          stage("Propietario de conexion");
          if (!(await sameOwner(instance, socket, signal, check)))
            throw new Error();
          signal.throwIfAborted();
          ready();
          stage("HTTP");
          verified = true;
          req.end();
        } catch {
          req.destroy(new Error());
          reject(new Error());
        }
      });
    });
  });
}

const fields = [
  "processID",
  "gameId",
  "matchId",
  "platformId",
  "gameVersion",
  "version",
  "mode",
  "gameMode",
  "replay",
  "isReplay",
  "isSpectator",
  "isLive",
  "replayId",
  "replayFile",
  "paused",
  "time",
  "speed",
  "length",
  "seeking",
];

export function describeSchema(doc) {
  if (!/^3\./.test(doc?.openapi) || !doc.paths || typeof doc.paths !== "object")
    throw new Error();
  function resolve(value) {
    for (let i = 0; i < 8 && value?.$ref; i++) {
      if (
        !/^#\/components\/(schemas|responses|requestBodies)\/[\w.-]+$/.test(
          value.$ref,
        )
      )
        return;
      const keys = value.$ref.slice(2).split("/");
      value = doc;
      for (const key of keys) {
        if (!value || !Object.hasOwn(value, key)) return;
        value = value[key];
      }
    }
    if (!value?.$ref) return value;
  }
  function describe(route, method, detected) {
    const operation = doc.paths[route]?.[method];
    if (!operation) return "ausente";
    const source = resolve(
      method === "get"
        ? (operation.responses?.["200"] ?? operation.responses?.default)
        : operation.requestBody,
    );
    const content = source?.content;
    const model = resolve(
      (content?.["application/json"] ?? content?.["*/*"])?.schema,
    );
    const properties = model?.properties;
    if (
      !properties ||
      typeof properties !== "object" ||
      Array.isArray(properties)
    )
      return "sin detalle";
    const names = Object.keys(properties);
    const known = names
      .map((name) =>
        fields.find((field) => field.toLowerCase() === name.toLowerCase()),
      )
      .filter(Boolean);
    if (detected) for (const name of known) detected.add(name);
    return [...known, "otros=" + (names.length - known.length)].join(" ");
  }
  // Inspect declarations only. Never fetch extra endpoints or print their
  // names, examples, or arbitrary field names from the local service.
  const additional = Object.keys(doc.paths).filter(
    (path) =>
      path.startsWith("/replay/") &&
      ![
        "/replay/game",
        "/replay/playback",
        "/replay/render",
        "/replay/sequence",
        "/replay/recording",
      ].includes(path),
  );
  const detected = new Set();
  let unreadable = 0;
  let reads = 0;
  for (const path of additional) {
    if (!doc.paths[path]?.get) continue;
    reads++;
    if (describe(path, "get", detected) === "sin detalle") unreadable++;
  }
  return [
    "OpenAPI v3",
    "GET game: " + describe("/replay/game", "get"),
    "GET playback: " + describe("/replay/playback", "get"),
    "POST playback (entrada): " + describe("/replay/playback", "post"),
    "Otras rutas de replay: " + additional.length,
    "GET adicionales: " + reads + " sin detalle=" + unreadable,
    "Campos reconocidos adicionales: " + ([...detected].join(" ") || "ninguno"),
  ].join("\n");
}

if (import.meta.main) {
  let stage = "Windows x64";
  try {
    if (process.platform !== "win32" || process.arch !== "x64")
      throw new Error();
    const input = createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    let answer;
    try {
      answer = await input.question(
        "Solo con una repeticion descargada abierta. Escribe REPLAY para consultar el esquema: ",
      );
    } finally {
      input.close();
    }
    if (answer.trim() === "REPLAY") {
      const doc = await fetchSchema((next) => {
        stage = next;
      });
      console.log(describeSchema(doc));
    } else console.log("Cancelado.");
  } catch {
    console.log("Sin resultado. Etapa: " + stage);
    process.exitCode = 1;
  }
}
