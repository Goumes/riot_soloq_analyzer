import { spawn } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { connectLeagueStatus } from "./league-client.mjs";
import { launchEnvironment, replayStatus } from "./replay-connection.mjs";
import { riotRoot, sameOwner } from "./replay-windows.mjs";
import { replayRuntime, replayTransport } from "./replay.mjs";

function requireReplay(condition) {
  if (!condition) throw new Error("Repetición sin verificar.");
}

// One outstanding request. A late reply must never authorize the next socket.
export function ownerPipe(child, invalidate) {
  let pending;
  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    child.kill();
    pending?.reject(new Error("Proceso sin verificar."));
    invalidate();
  }
  for (const stream of [child, child.stdin, child.stdout])
    stream.on("error", close);
  child.once("exit", close);
  child.stdout.once("end", close);
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (chunk) => {
    if (!pending) return close();
    pending.buffer += chunk;
    if (pending.buffer.length > 64) return close();
    if (!pending.buffer.includes("\n")) return;
    const match = /^(\d+):([1-9]\d{0,9}-[1-9]\d{0,18})\r?\n$/.exec(
      pending.buffer,
    );
    if (!match || match[1] !== String(pending.port)) return close();
    pending.resolve(match[2]);
    pending = undefined;
  });
  async function check(port, signal) {
    signal.throwIfAborted();
    requireReplay(
      !closed &&
        !pending &&
        Number.isInteger(port) &&
        port >= 0 &&
        port <= 65535,
    );
    signal.addEventListener("abort", close, { once: true });
    try {
      return await new Promise((resolve, reject) => {
        pending = { port, resolve, reject, buffer: "" };
        child.stdin.write(String(port) + "\n");
      });
    } finally {
      signal.removeEventListener("abort", close);
    }
  }
  return { check, close };
}

function windowsOwner(env, invalidate) {
  requireReplay(process.platform === "win32" && process.arch === "x64");
  const shell = join(
    process.env.SystemRoot,
    "System32",
    "WindowsPowerShell",
    "v1.0",
    "powershell.exe",
  );
  const script = fileURLToPath(new URL("./replay-owner.ps1", import.meta.url));
  return ownerPipe(
    spawn(shell, ["-NoProfile", "-NonInteractive", "-File", script], {
      windowsHide: true,
      stdio: ["pipe", "pipe", "ignore"],
      env: { ...process.env, ...env },
    }),
    invalidate,
  );
}

async function playbackTransport(check) {
  return replayTransport(await riotRoot(), (instance, socket, signal) =>
    sameOwner(instance, socket, signal, check),
  );
}

// Only an observed watch from this profile can start a verification session.
// A successful diagnostic is deliberately neither an input nor a prerequisite.
export function candidateReplay(
  settings,
  {
    connect = connectLeagueStatus,
    owner = windowsOwner,
    transport = playbackTransport,
  } = {},
) {
  let active;
  let generation = 0;
  function reset() {
    generation++;
    const session = active;
    active = undefined;
    if (!session) return;
    session.opening.controller.signal.removeEventListener(
      "abort",
      session.invalidate,
    );
    clearTimeout(session.idle);
    session.controller.abort();
    session.runtime?.reset();
    session.worker?.close();
    session.client?.close();
  }

  async function start(session, target, signal) {
    const { opening, invalidate } = session;
    const launch = launchEnvironment(opening);
    requireReplay(launch);
    const stop = AbortSignal.any([signal, AbortSignal.timeout(45000)]);
    const { client, root } = await connect(opening.identity, stop);
    if (stop.aborted) {
      client.close();
      stop.throwIfAborted();
    }
    session.client = client;
    requireReplay(!(await replayStatus(client, opening, stop)));
    stop.throwIfAborted();
    session.worker = owner({ ...launch, SOLOQ_GAME_DIR: root }, invalidate);
    const { check } = session.worker;
    const instance = await check(0, stop);
    const exchange = await transport(check);
    stop.throwIfAborted();
    session.runtime = replayRuntime(async (request) => {
      requireReplay(settings.openingFor(target) === opening);
      requireReplay((await check(0, request)) === instance);
      requireReplay(!(await replayStatus(client, opening, request)));
      requireReplay(settings.openingFor(target) === opening);
      return {
        instance,
        downloadedReplay: true,
        liveGame: false,
        liveSpectator: false,
        compatible: true,
        match: null,
      };
    }, exchange);
  }

  async function execute(target, command, signal) {
    signal.throwIfAborted();
    const opening = settings.openingFor(target);
    requireReplay(opening && !opening.controller.signal.aborted);
    if (command.action === "link") {
      reset();
      const session = {
        opening,
        controller: new AbortController(),
        invalidate() {
          if (active === session) reset();
        },
      };
      active = session;
      opening.controller.signal.addEventListener("abort", session.invalidate, {
        once: true,
      });
    }
    const session = active;
    requireReplay(session?.opening === opening);
    if (command.action !== "link") {
      requireReplay(session.link && command.link === session.link);
      if (command.action === "close") {
        reset();
        return null;
      }
    }
    requireReplay(!session.busy);
    session.busy = true;
    clearTimeout(session.idle);
    const stop = AbortSignal.any([signal, session.controller.signal]);
    try {
      if (command.action === "link") await start(session, target, stop);
      stop.throwIfAborted();
      const result = await session.runtime.execute(target, command, stop);
      stop.throwIfAborted();
      session.link = result.link;
      session.idle = setTimeout(session.invalidate, 120000).unref();
      return result;
    } catch (error) {
      session.invalidate();
      throw error;
    } finally {
      session.busy = false;
    }
  }
  return {
    execute,
    reset,
    get generation() {
      // A delayed link request must not cross a finish and reopening.
      return generation + (settings.openingGeneration ?? 0);
    },
  };
}
