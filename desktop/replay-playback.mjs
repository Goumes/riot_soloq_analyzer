import { spawn } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { connectLeagueStatus } from "./league-client.mjs";
import { launchEnvironment, replayStatus } from "./replay-connection.mjs";
import {
  inspectWindow,
  owner as windowsListener,
  riotRoot,
  sameOwner,
} from "./replay-windows.mjs";
import { ReplayError, replayRuntime, replayTransport } from "./replay.mjs";

function requireReplay(condition) {
  if (!condition) throw new Error("Repetición sin verificar.");
}

// One outstanding request. A late reply must never authorize the next socket.
export function ownerPipe(child, invalidate, stage = () => {}) {
  let pending;
  let closed = false;
  let exited = false;
  function close() {
    if (closed) return;
    closed = true;
    if (!exited) child.kill();
    pending?.reject(new Error("Proceso sin verificar."));
    invalidate();
  }
  for (const stream of [child, child.stdin, child.stdout])
    stream.on("error", close);
  child.once("exit", () => {
    // The final failure line can still be buffered. Never accept a proof after exit.
    exited = true;
    if (!pending) close();
  });
  child.once("close", close);
  child.stdout.once("end", close);
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (chunk) => {
    if (closed || !pending) return close();
    pending.buffer += chunk;
    if (pending.buffer.length > 64) return close();
    if (!pending.buffer.includes("\n")) return;
    const failure = /^!(process|client|socket)\r?\n$/.exec(pending.buffer);
    if (failure) {
      stage(failure[1]);
      return close();
    }
    const match = /^(\d+):([1-9]\d{0,9}-[1-9]\d{0,18})\r?\n$/.exec(
      pending.buffer,
    );
    if (exited || !match || match[1] !== String(pending.port)) return close();
    pending.resolve(match[2]);
    pending = undefined;
  });
  async function check(port, signal) {
    signal.throwIfAborted();
    requireReplay(
      !closed &&
        !exited &&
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

function windowsOwner(env, invalidate, stage) {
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
    stage,
  );
}

async function playbackTransport(check, stage) {
  return replayTransport(
    await riotRoot(),
    (instance, socket, signal) => sameOwner(instance, socket, signal, check),
    undefined,
    stage,
  );
}

async function verifyClient(session, signal) {
  session.stage = "status";
  const reason = await replayStatus(session.client, session.opening, signal);
  if (reason) throw new ReplayError(reason);
  signal.throwIfAborted();
}

// Only an observed watch from this profile can start a verification session.
// A successful diagnostic is deliberately neither an input nor a prerequisite.
export function candidateReplay(
  settings,
  {
    connect = connectLeagueStatus,
    listener = windowsListener,
    owner = windowsOwner,
    transport = playbackTransport,
    probeWindow = inspectWindow,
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
    session.stage = "client";
    const { client, root } = await connect(opening.identity, stop);
    if (stop.aborted) {
      client.close();
      stop.throwIfAborted();
    }
    session.client = client;
    await verifyClient(session, stop);
    const stage = (value) => {
      session.stage = value;
    };
    // Pin the listener independently, once per user-initiated link, just
    // as in the standalone schema probe. Never substitute it for a TLS peer.
    stage("listener");
    const listening = await listener(0, stop);
    stop.throwIfAborted();
    stage("worker");
    session.worker = owner(
      { ...launch, SOLOQ_GAME_DIR: root },
      invalidate,
      stage,
    );
    const { check } = session.worker;
    const instance = await check(0, stop);
    if (instance !== listening) throw new ReplayError("process");
    stage("tls");
    const exchange = await transport(check, stage);
    stop.throwIfAborted();
    session.runtime = replayRuntime(
      async (request) => {
        requireReplay(settings.openingFor(target) === opening);
        stage("process");
        requireReplay((await check(0, request)) === instance);
        await verifyClient(session, request);
        stage("opening");
        requireReplay(settings.openingFor(target) === opening);
        return {
          instance,
          downloadedReplay: true,
          liveGame: false,
          liveSpectator: false,
          compatible: true,
          match: null,
        };
      },
      exchange,
      undefined,
      probeWindow,
    );
  }

  async function execute(target, command, signal) {
    signal.throwIfAborted();
    const opening = settings.openingFor(target);
    if (!opening || opening.controller.signal.aborted)
      throw new ReplayError("opening");
    if (command.action === "link") {
      reset();
      const session = {
        opening,
        stage: "opening",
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
      if (command.action === "cancelPreview")
        return session.runtime.execute(target, command, signal);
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
      if (error instanceof ReplayError) throw error;
      throw new ReplayError(session.stage);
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
