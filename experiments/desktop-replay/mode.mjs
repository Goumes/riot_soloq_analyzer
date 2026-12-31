import { execFile } from "node:child_process";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isDeepStrictEqual, promisify } from "node:util";
import { setTimeout as delay } from "node:timers/promises";
import {
  clientSession,
  clientTransport,
} from "../../desktop/league-client.mjs";
import {
  checkWindows,
  installation,
  readLocalFile,
} from "../../desktop/replay-settings.mjs";
import { riotRoot } from "../../desktop/replay-windows.mjs";

async function snapshot(root, pid, signal) {
  const { stdout } = await promisify(execFile)(
    join(
      process.env.SystemRoot,
      "System32",
      "WindowsPowerShell",
      "v1.0",
      "powershell.exe",
    ),
    [
      "-NoProfile",
      "-NonInteractive",
      "-File",
      fileURLToPath(new URL("./mode-snapshot.ps1", import.meta.url)),
    ],
    {
      signal,
      windowsHide: true,
      timeout: 10000,
      maxBuffer: 2048,
      env: { ...process.env, SOLOQ_CLIENT_PID: pid, SOLOQ_GAME_DIR: root },
    },
  );
  return JSON.parse(stdout);
}

async function open(signal) {
  if (process.platform !== "win32" || process.arch !== "x64") throw new Error();
  const root = await installation();
  if ((await checkWindows(root)) !== "running") throw new Error();
  signal.throwIfAborted();
  const bytes = await readLocalFile(join(root, "lockfile"));
  let session;
  try {
    session = clientSession(bytes);
  } finally {
    bytes.fill(0);
  }
  if (session.port === 2999) throw new Error();
  const transport = clientTransport(session, null, await riotRoot());
  return {
    snapshot: () => snapshot(root, session.pid, signal),
    read: (name) => transport.call(name, signal),
    close: transport.close,
  };
}

function flag(value) {
  return value === true ? "Si" : value === false ? "No" : "Desconocido";
}

function summary(processInfo, state) {
  const { version, parent } = processInfo;
  const comparable =
    typeof version === "string" &&
    /^\d{1,3}(?:\.\d{1,8}){3}$/.test(version) &&
    typeof state.version === "string" &&
    /^\d{1,3}(?:\.\d{1,8}){3}$/.test(state.version);
  return [
    "Escucha estable: Si",
    "Repeticion: " + flag(state.replay),
    "Partida: " + flag(state.game),
    "Fase: " +
      ([
        "None",
        "Lobby",
        "GameStart",
        "InProgress",
        "Reconnect",
        "EndOfGame",
      ].includes(state.phase)
        ? state.phase
        : "Otra o desconocida"),
    "Proceso padre: " +
      (["Cliente", "Otro"].includes(parent) ? parent : "Desconocido"),
    "Version exacta: " +
      (comparable ? flag(version === state.version) : "Desconocido"),
  ].join("\n");
}

// The label is for comparing observations only. Never return a runtime proof.
export async function compareMode(label, connect = open, wait = delay) {
  if (!["REPLAY", "ESPECTADOR"].includes(label)) return "Cancelado.";
  const stop = AbortSignal.timeout(45000);
  let client;
  let stage = "Windows sin elevar, cliente y juego abiertos";
  try {
    client = await connect(stop);
    stage = "Procesos y escucha local";
    const before = await client.snapshot();
    if (
      !/^[1-9]\d*-\d+$/.test(before.instance) ||
      !/^\d+$/.test(before.clientStart)
    )
      throw new Error();
    stage = "Estado del cliente de League";
    async function read() {
      const config = await client.read("config");
      if (config?.isLoggedIn !== true || config.isPatching !== false)
        throw new Error();
      const phase = await client.read("phase");
      return {
        phase,
        replay: config.isPlayingReplay,
        game: config.isPlayingGame,
        version: config.gameVersion,
      };
    }
    const first = await read();
    await wait(1200, undefined, { signal: stop });
    const second = await read();
    stage = "Estabilidad de la muestra";
    const after = await client.snapshot();
    stop.throwIfAborted();
    if (!isDeepStrictEqual(before, after) || !isDeepStrictEqual(first, second))
      throw new Error();
    return "Muestra indicada: " + label + "\n" + summary(before, first);
  } catch {
    return "Sin resultado. Etapa: " + stage + ".";
  } finally {
    client?.close();
  }
}

if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const input = createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  try {
    console.log(
      "Solo lee el estado del cliente y comprueba procesos locales. No conecta al juego.",
    );
    console.log(
      "No ejecutes la prueba si estas jugando. Espera a que termine la carga.",
    );
    const label = await input.question(
      "Escribe REPLAY para una repeticion descargada o ESPECTADOR si estas viendo un directo: ",
    );
    console.log(await compareMode(label.trim().toUpperCase()));
  } catch {
    console.log("Cancelado.");
  } finally {
    input.close();
  }
}
