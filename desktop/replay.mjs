import { request } from "node:https";
import { randomUUID } from "node:crypto";

// The CA and verifier belong to the desktop host, never to the WebView.
export function replayTransport(ca, ownsConnection, send = request) {
  if (!ca || !ca.length) throw new Error("Falta la raíz de confianza de Riot.");
  return (change, signal, instance) => new Promise((resolve, reject) => {
    const payload = change ? JSON.stringify(change) : undefined;
    const req = send({
      hostname: "127.0.0.1", port: 2999, path: "/replay/playback",
      method: payload ? "POST" : "GET",
      ca, rejectUnauthorized: true, agent: false,
      signal: AbortSignal.any([signal, AbortSignal.timeout(2000)]),
      headers: payload ? { "Content-Type": "application/json" } : {},
    }, (response) => {
      const fail = () => {
        reject(new Error("Reproducción no disponible."));
        response.destroy();
      };
      response.on("error", reject);
      if (response.statusCode !== 200) return fail();
      const parts = [];
      let size = 0;
      response.on("data", (chunk) => {
        size += chunk.length;
        if (size > 16384) return fail();
        parts.push(chunk);
      });
      response.on("end", () => {
        try {
          resolve(JSON.parse(Buffer.concat(parts).toString("utf8")));
        } catch { fail(); }
      });
    });
    req.on("error", reject);
    // A verified process can exit between inspection and TLS connection.
    // Send no HTTP bytes until this exact connection belongs to the replay.
    req.once("socket", (socket) => {
      socket.once("secureConnect", async () => {
        try {
          requireValid(socket.authorized && instance &&
            await ownsConnection(instance, socket, signal) === true);
          signal.throwIfAborted();
          requireValid(!socket.destroyed && !req.destroyed);
          req.end(payload);
        } catch (error) {
          req.destroy(error);
        }
      });
    });
  });
}

function requireValid(value) {
  if (!value) throw new Error("Repetición sin verificar.");
}

// inspect must independently attest replay mode, process generation and version.
// No verifier is installed until the Windows and Riot checks are complete.
export function replayRuntime(inspect, exchange) {
  let active;
  let generation = 0;
  function reset() {
    generation++;
    active?.controller.abort();
    active = undefined;
  }
  async function execute({ profile, match, duration }, command, signal) {
    signal.throwIfAborted();
    const { action } = command;
    if (action === "link") {
      requireValid(profile && match && Number.isFinite(duration) && duration > 0);
      reset();
      active = { profile, match, duration, link: randomUUID(), controller: new AbortController() };
    }
    const session = active;
    requireValid(session && session.profile === profile && session.match === match &&
      session.duration === duration && (action === "link" || command.link === session.link));
    if (action === "close") {
      reset();
      return null;
    }
    requireValid(!session.busy);
    session.busy = true;
    const stop = AbortSignal.any([signal, session.controller.signal, AbortSignal.timeout(5000)]);
    async function verify() {
      stop.throwIfAborted();
      const info = await inspect(stop);
      stop.throwIfAborted();
      requireValid(info?.mode === "replay" && info.compatible === true &&
        typeof info.instance === "string" && info.instance.length &&
        (info.match === null || info.match === match));
      if (session.instance === undefined) {
        session.instance = info.instance;
        session.identity = info.match;
        session.source = info.match === null ? "pending" : "verified";
      }
      requireValid(info.instance === session.instance && info.match === session.identity);
    }
    try {
      await verify();
      if (action === "confirm") {
        requireValid(session.source === "pending");
        session.source = "manual";
      }
      requireValid(action === "link" || session.source !== "pending");
      let change;
      if (action === "seek") {
        requireValid(Number.isSafeInteger(command.time) && command.time >= 0 && command.time <= duration);
        change = { time: command.time };
      } else if (action === "pause" || action === "resume") {
        change = { paused: action === "pause" };
      } else requireValid(["read", "link", "confirm"].includes(action));
      const { time, paused, speed } = await exchange(change, stop, session.instance);
      await verify();
      requireValid(Number.isFinite(time) && time >= 0 && time <= duration &&
        typeof paused === "boolean" && Number.isFinite(speed) && speed > 0);
      return { link: session.link, source: session.source, playback: { time, paused, speed } };
    } catch (error) {
      if (active === session) reset();
      throw error;
    } finally {
      session.busy = false;
    }
  }
  return { execute, reset, get generation() { return generation; } };
}
