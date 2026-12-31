import { prepareFrames } from "./replay-frames.mjs";
import { request } from "node:https";
import { randomUUID } from "node:crypto";

// The server must not send application bytes while local checks are pending.
// Also reject partial headers and informational responses before req.end().
export function guardReplayRequest(req, socket, reject) {
  let failed = false;
  function early() {
    failed = true;
    reject(new Error("Respuesta anticipada del reproductor."));
    req.destroy();
  }
  socket.prependOnceListener("data", early);
  req.once("information", early);
  return () => {
    requireValid(!failed && !socket.destroyed && !req.destroyed);
    socket.off("data", early);
    req.off("information", early);
  };
}

// The CA and verifier belong to the desktop host, never to the WebView.
export function replayTransport(
  ca,
  ownsConnection,
  send = request,
  stage = () => {},
) {
  if (!ca || !ca.length) throw new Error("Falta la raíz de confianza de Riot.");
  return (change, signal, instance, reverify) =>
    new Promise((resolve, reject) => {
      const stop = AbortSignal.any([signal, AbortSignal.timeout(6000)]);
      stage("tls");
      let sent = false;
      const payload = change ? JSON.stringify(change) : undefined;
      const req = send(
        {
          hostname: "127.0.0.1",
          port: 2999,
          path: "/replay/playback",
          method: payload ? "POST" : "GET",
          ca,
          rejectUnauthorized: true,
          agent: false,
          signal: stop,
          headers: {
            Accept: "application/json",
            "Accept-Encoding": "identity",
            ...(payload && { "Content-Type": "application/json" }),
          },
        },
        (response) => {
          const fail = () => {
            reject(new Error("Reproducción no disponible."));
            response.destroy();
          };
          response.on("error", reject);
          if (!sent || stop.aborted || response.statusCode !== 200) {
            stage(response.statusCode === 404 ? "missing" : "http");
            if (!sent) req.destroy();
            return fail();
          }
          stage("json");
          const parts = [];
          let size = 0;
          response.on("data", (chunk) => {
            size += chunk.length;
            if (size > 16384) return fail();
            parts.push(chunk);
          });
          response.on("end", () => {
            try {
              if (!response.complete || stop.aborted) return fail();
              resolve(JSON.parse(Buffer.concat(parts).toString("utf8")));
            } catch {
              fail();
            }
          });
        },
      );
      req.on("error", reject);
      // A verified process can exit between inspection and TLS connection.
      // Send no HTTP bytes until this exact connection belongs to the replay.
      req.once("socket", (socket) => {
        const ready = guardReplayRequest(req, socket, reject);
        socket.once("secureConnect", async () => {
          try {
            stage("socket");
            requireValid(
              socket.authorized &&
                instance &&
                (await ownsConnection(instance, socket, stop)) === true,
              "socket",
            );
            stop.throwIfAborted();
            requireValid(!socket.destroyed && !req.destroyed, "socket");
            await reverify();
            stage("http");
            stop.throwIfAborted();
            ready();
            sent = true;
            req.end(payload);
          } catch (error) {
            req.destroy(error);
          }
        });
      });
    });
}

export class ReplayError extends Error {
  constructor(stage) {
    super("Repetición sin verificar.");
    this.replayStage = stage;
  }
}

function requireValid(value, stage = undefined) {
  if (!value) throw new ReplayError(stage);
}

// Only the private child can produce this bounded thumbnail. Never forward a
// native error, an opaque file or bytes outside the checked RGBA payload.
function previewPixels(bytes) {
  if (!Buffer.isBuffer(bytes)) return;
  try {
    if (
      bytes.length === 1 &&
      ((bytes[0] >= 1 && bytes[0] <= 6) || (bytes[0] >= 40 && bytes[0] <= 49))
    )
      return { step: bytes[0] };
    if (bytes.length < 4) return;
    const width = bytes.readUInt16LE(0);
    const height = bytes.readUInt16LE(2);
    if (
      !width ||
      !height ||
      width > 1920 ||
      height > 1080 ||
      bytes.length !== 4 + 4 * width * height
    )
      return;
    let min = 765;
    let max = 0;
    let light = 0;
    let dark = 0;
    for (let i = 4; i < bytes.length; i += 4) {
      if (bytes[i + 3] !== 255) return;
      const brightness = bytes[i] + bytes[i + 1] + bytes[i + 2];
      min = Math.min(min, brightness);
      max = Math.max(max, brightness);
      if (brightness > 96) light++;
      if (brightness < 640) dark++;
    }
    const threshold = (width * height) / 50;
    if (max - min < 48 || light < threshold || dark < threshold) return;
    return { width, height, rgba: bytes.toString("base64", 4) };
  } finally {
    bytes.fill(0);
  }
}

// inspect must independently attest replay mode, process generation and version.
/**
 * @param {Function} inspect
 * @param {Function} exchange
 * @param {{select: Function, verified: Function, capture: Function}} [windowAdapter]
 * @param {Function} [probeWindow]
 */
export function replayRuntime(inspect, exchange, windowAdapter, probeWindow) {
  let active;
  let generation = 0;
  function reset() {
    generation++;
    active?.controller.abort();
    active = undefined;
  }
  async function verify(session, stop) {
    stop.throwIfAborted();
    const info = await inspect(stop);
    stop.throwIfAborted();
    requireValid(
      info?.downloadedReplay === true &&
        info.liveGame === false &&
        info.liveSpectator === false &&
        info.compatible === true &&
        typeof info.instance === "string" &&
        info.instance.length &&
        (info.match === null || info.match === session.match),
    );
    if (session.instance === undefined) {
      session.instance = info.instance;
      session.identity = info.match;
      session.source = info.match === null ? "pending" : "verified";
    }
    requireValid(
      info.instance === session.instance && info.match === session.identity,
    );
  }
  async function readPlayback(session, stop, change) {
    const result = await exchange(change, stop, session.instance, () =>
      verify(session, stop),
    );
    await verify(session, stop);
    // A changed schema (including any new identity field) needs a new review.
    requireValid(result && typeof result === "object", "schema");
    const { time, paused, speed, length, seeking } = result;
    requireValid(
      Object.keys(result).every((key) =>
        ["time", "paused", "speed", "length", "seeking"].includes(key),
      ) &&
        (length === undefined || (Number.isFinite(length) && length >= 0)) &&
        (seeking === undefined || typeof seeking === "boolean"),
      "schema",
    );
    requireValid(
      Number.isFinite(time) &&
        time >= 0 &&
        time <= session.duration &&
        typeof paused === "boolean" &&
        Number.isFinite(speed) &&
        speed > 0,
      "clock",
    );
    session.seeking = seeking === true;
    return { time, paused, speed };
  }
  async function prepare(target, link, times, signal) {
    const session = active;
    requireValid(
      windowAdapter &&
        session &&
        session.link === link &&
        session.source &&
        session.source !== "pending" &&
        !session.busy &&
        session.profile === target.profile &&
        session.match === target.match &&
        session.duration === target.duration,
    );
    session.busy = true;
    session.frames?.cancel();
    const lifetime = session.controller.signal;
    async function playback(change) {
      // Cancellation of a selection must still restore the original playback.
      const stop = AbortSignal.any([lifetime, AbortSignal.timeout(5000)]);
      try {
        await verify(session, stop);
        return await readPlayback(session, stop, change);
      } catch (error) {
        if (active === session) reset();
        throw error;
      }
    }
    async function verifyCapture() {
      signal.throwIfAborted();
      try {
        await verify(
          session,
          AbortSignal.any([lifetime, AbortSignal.timeout(5000)]),
        );
      } catch (error) {
        if (active === session) reset();
        throw error;
      }
    }
    try {
      await verifyCapture();
      session.frames = await prepareFrames({
        verifyCapture,
        times,
        duration: session.duration,
        signal: AbortSignal.any([signal, lifetime]),
        window: windowAdapter,
        instance: session.instance,
        playback,
      });
      const { previews, discard, cancel } = session.frames;
      session.frames.id = randomUUID();
      return { previews, discard, cancel, selectionId: session.frames.id };
    } finally {
      session.busy = false;
    }
  }
  async function confirm(
    target,
    link,
    selectionId,
    times,
    capabilities,
    signal,
  ) {
    const session = active;
    requireValid(
      session &&
        !session.busy &&
        session.link === link &&
        session.profile === target.profile &&
        session.match === target.match &&
        session.duration === target.duration &&
        session.frames &&
        session.frames.id === selectionId,
    );
    session.busy = true;
    const selection = session.frames;
    let stop;
    try {
      requireValid(
        capabilities?.image_input === true &&
          capabilities.replay_image_transport === true,
      );
      requireValid(Array.isArray(times) && times.length <= 3);
      const confirmed = [...times];
      stop = AbortSignal.any([
        signal,
        session.controller.signal,
        AbortSignal.timeout(5000),
      ]);
      stop.addEventListener("abort", selection.cancel, { once: true });
      try {
        await verify(session, stop);
      } catch (error) {
        if (active === session) reset();
        throw error;
      }
      stop.throwIfAborted();
      return selection.consume(confirmed);
    } finally {
      stop?.removeEventListener("abort", selection.cancel);
      selection.cancel();
      session.busy = false;
    }
  }
  async function execute({ profile, match, duration }, command, signal) {
    signal.throwIfAborted();
    const { action } = command;
    if (action === "link") {
      requireValid(
        profile && match && Number.isFinite(duration) && duration > 0,
      );
      reset();
      active = {
        profile,
        match,
        duration,
        link: randomUUID(),
        cancelledPreviews: new Set(),
        controller: new AbortController(),
      };
    }
    const session = active;
    requireValid(
      session &&
        session.profile === profile &&
        session.match === match &&
        session.duration === duration &&
        (action === "link" || command.link === session.link),
    );
    if (action === "close") {
      reset();
      return null;
    }
    if (action === "cancelPreview") {
      // HTTP and finished-match checks can complete in reverse order.
      const cancelled = session.cancelledPreviews;
      cancelled.add(command.requestId);
      if (cancelled.size > 8) cancelled.delete(cancelled.values().next().value);
      if (session.preview && session.preview.id === command.requestId)
        session.preview.controller.abort();
      return null;
    }
    requireValid(!session.busy);
    session.busy = true;
    if (action === "preview") {
      session.preview = {
        id: command.requestId,
        controller: new AbortController(),
      };
      if (session.cancelledPreviews.has(command.requestId))
        session.preview.controller.abort();
    }
    const stop = AbortSignal.any([
      signal,
      session.controller.signal,
      AbortSignal.timeout(action === "preview" ? 18000 : 12000),
    ]);
    try {
      await verify(session, stop);
      if (action === "confirm") {
        requireValid(session.source === "pending");
        session.source = "manual";
      }
      requireValid(action === "link" || session.source !== "pending");
      let change;
      if (action === "preview") {
        const cancelled = session.preview.controller.signal;
        const before = await readPlayback(session, stop);
        const result = {
          link: session.link,
          source: session.source,
          playback: before,
        };
        if (
          session.seeking ||
          !before.paused ||
          Math.floor(before.time) !== command.time
        )
          return { ...result, preview: /** @type {const} */ ("moved") };
        let bytes;
        try {
          try {
            if (!cancelled.aborted)
              bytes = await probeWindow?.(
                session.instance,
                AbortSignal.any([stop, cancelled]),
                true,
              );
          } catch {
            // A capture failure is independent of the playback connection.
          }
          await verify(session, stop);
          const playback = await readPlayback(session, stop);
          stop.throwIfAborted();
          if (cancelled.aborted) return { ...result, playback };
          const stable =
            !session.seeking &&
            playback.paused &&
            playback.time === before.time;
          /** @type {"moved" | "unavailable" | NonNullable<ReturnType<typeof previewPixels>>} */
          const preview = stable
            ? (previewPixels(bytes) ?? "unavailable")
            : "moved";
          return { ...result, playback, preview };
        } finally {
          if (Buffer.isBuffer(bytes)) bytes.fill(0);
        }
      }
      let windowStatus;
      if (action === "window") {
        windowStatus = "unknown";
        try {
          const status = await probeWindow?.(session.instance, stop);
          if (["unique", "missing", "multiple", "unstable"].includes(status))
            windowStatus = status;
        } catch {
          // A failed window inspection alone does not invalidate playback.
        }
        await verify(session, stop);
      } else if (action === "seek") {
        requireValid(
          Number.isSafeInteger(command.time) &&
            command.time >= 0 &&
            command.time <= duration,
        );
        change = { time: command.time };
      } else if (action === "pause" || action === "resume") {
        change = { paused: action === "pause" };
      } else requireValid(["read", "link", "confirm"].includes(action));
      const playback = await readPlayback(session, stop, change);
      const result = { link: session.link, source: session.source, playback };
      return windowStatus ? { ...result, windowStatus } : result;
    } catch (error) {
      if (active === session) reset();
      throw error;
    } finally {
      session.preview = undefined;
      session.busy = false;
    }
  }
  return {
    execute,
    reset,
    prepare,
    confirm,
    get generation() {
      return generation;
    },
  };
}
