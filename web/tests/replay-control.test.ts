import test from "node:test";
import assert from "node:assert/strict";
import { replayRuntime, replayTransport } from "../../desktop/replay.mjs";
import { controlReplay } from "../lib/server/replay-control.ts";
import type { Repository } from "../lib/server/repository.ts";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import type { request } from "node:https";

const target = { profile: "a", match: "EUW1_1", duration: 900 };
const signal = new AbortController().signal;
const verified = {
  downloadedReplay: true,
  liveGame: false,
  liveSpectator: false,
  compatible: true,
  instance: "one",
  match: target.match,
};
const clock = { time: 0, paused: false, speed: 1 };

test("sin prueba de modo, versión, identidad o sesión no se solicita playback", async () => {
  for (const patch of [
    { downloadedReplay: false },
    { downloadedReplay: undefined },
    { liveGame: true },
    { liveSpectator: true },
    { liveGame: undefined },
    { liveSpectator: undefined },
    { liveSpectator: "false" },
    { liveGame: 0 },
    { compatible: false },
    { instance: "" },
    { match: "EUW1_2" },
    { match: undefined },
  ]) {
    let calls = 0;
    const host = replayRuntime(
      () => ({ ...verified, ...patch }),
      () => {
        calls++;
        return clock;
      },
    );
    await assert.rejects(host.execute(target, { action: "link" }, signal));
    assert.equal(calls, 0);
  }
});

test("vínculo manual, segundo cero, pausa, salto y pérdida del proceso", async () => {
  const proof = { ...verified, match: null };
  const sent: unknown[] = [];
  const host = replayRuntime(
    () => proof,
    (change: object) => {
      sent.push(change);
      return { ...clock, ...change };
    },
  );
  const initial = await host.execute(target, { action: "link" }, signal);
  assert.ok(initial);
  const { link, source, playback } = initial;
  assert.equal(source, "pending");
  assert.equal(playback.time, 0);
  const run = (action: string) =>
    host.execute(target, { link, action, time: 754 }, signal);
  assert.equal((await run("confirm"))?.source, "manual");
  await assert.rejects(
    host.execute(
      { ...target, profile: "b" },
      { link, action: "pause" },
      signal,
    ),
  );
  await run("pause");
  await run("seek");
  await run("resume");
  proof.instance = "two";
  await assert.rejects(run("pause"));
  proof.instance = "one";
  await assert.rejects(run("read"));
  assert.deepEqual(sent, [
    undefined,
    undefined,
    { paused: true },
    { time: 754 },
    { paused: false },
  ]);
});

test("cambiar de perfil invalida una lectura en vuelo y el vínculo previo", async () => {
  const gate = Promise.withResolvers<typeof clock>();
  let count = 0;
  const host = replayRuntime(
    () => verified,
    () => (++count === 1 ? clock : gate.promise),
  );
  const initial = await host.execute(target, { action: "link" }, signal);
  assert.ok(initial);
  const { link } = initial;
  const late = host.execute(target, { link, action: "read" }, signal);
  await new Promise((r) => setImmediate(r));
  host.reset();
  gate.resolve(clock);
  await assert.rejects(late);
  await assert.rejects(
    host.execute(target, { link, action: "resume" }, signal),
  );
});

test("el servicio solo acepta órdenes cerradas para una partida terminada", async () => {
  let calls = 0;
  const host = replayRuntime(
    () => verified,
    () => {
      calls++;
      return clock;
    },
  );
  const match = {
    match_id: target.match,
    game_duration_seconds: 900,
    game_start_timestamp: 1,
  };
  const repo = {
    profileId: "a",
    match: async () => match,
  } as unknown as Repository;
  const send = (data: unknown) =>
    controlReplay(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify(data),
      }),
      repo,
      target.match,
      host,
      host.generation,
    );
  const { link } = (await (await send({ action: "link" })).json()) as {
    link: string;
  };
  for (const args of [
    { action: "seek", time: -1 },
    { action: "seek", time: 901 },
    { action: "seek", time: 1.2 },
    { action: "cancelPreview" },
    { action: "preview", time: 0 },
    { action: "preview", time: 901, requestId: link },
    { action: "preview", time: 0, handle: 42, requestId: link },
    { action: "preview", time: 0, path: "/desktop", requestId: link },
    { action: "pause", path: "/other" },
    { action: "record" },
  ])
    await assert.rejects(send({ ...args, link }));
  match.game_start_timestamp = Date.now();
  await assert.rejects(send({ action: "read", link }));
  assert.equal(calls, 1);
});

test("TLS exige la raíz fijada y rechaza el certificado inválido sin reintentar", async () => {
  const attempts: unknown[] = [];
  const send = ((options: unknown) => {
    attempts.push(options);
    const req = new EventEmitter();
    queueMicrotask(() => req.emit("error", new Error("CERT_HAS_EXPIRED")));
    return req;
  }) as unknown as typeof request;
  const transport = replayTransport("root", () => true, send);
  await assert.rejects(
    transport(undefined, signal, "one", () => {}),
    /CERT_HAS_EXPIRED/,
  );
  assert.equal(attempts.length, 1);
  assert.deepEqual(attempts[0], {
    hostname: "127.0.0.1",
    port: 2999,
    path: "/replay/playback",
    method: "GET",
    ca: "root",
    rejectUnauthorized: true,
    agent: false,
    signal: (attempts[0] as { signal: AbortSignal }).signal,
    headers: { Accept: "application/json", "Accept-Encoding": "identity" },
  });
});

test("una petición retrasada del perfil anterior no reemplaza el vínculo nuevo", async () => {
  const host = replayRuntime(
    () => verified,
    () => clock,
  );
  const match = Promise.withResolvers<object>();
  const repo = {
    profileId: "a",
    match: () => match.promise,
  } as unknown as Repository;
  const old = controlReplay(
    new Request("http://localhost", {
      method: "POST",
      body: '{"action":"link"}',
    }),
    repo,
    target.match,
    host,
    host.generation,
  );
  await new Promise((r) => setImmediate(r));
  host.reset();
  const b = { ...target, profile: "b" };
  const next = await host.execute(b, { action: "link" }, signal);
  assert.ok(next);
  match.resolve({
    match_id: target.match,
    game_duration_seconds: 900,
    game_start_timestamp: 1,
  });
  await assert.rejects(old, /sesión/);
  assert.ok(await host.execute(b, { action: "read", link: next.link }, signal));
});

test("sin API, con reloj inválido o sin confirmar se pierde el vínculo", async () => {
  for (const failure of ["offline", "invalid", "manual"]) {
    let count = 0;
    const host = replayRuntime(
      () => ({
        ...verified,
        match: failure === "manual" ? null : target.match,
      }),
      () => {
        if (++count === 1) return clock;
        if (failure === "offline") throw new Error("offline");
        return { ...clock, time: -1 };
      },
    );
    const initial = await host.execute(target, { action: "link" }, signal);
    assert.ok(initial);
    const run = () =>
      host.execute(target, { action: "read", link: initial.link }, signal);
    await assert.rejects(run());
    await assert.rejects(run());
    assert.equal(count, failure === "manual" ? 1 : 2);
  }
});

test("no transmite una orden si el socket ya pertenece a otro proceso", async () => {
  let sent = 0;
  const send = (() => {
    const req = new EventEmitter();
    const socket = Object.assign(new EventEmitter(), { authorized: true });
    queueMicrotask(() => {
      req.emit("socket", socket);
      socket.emit("secureConnect");
    });
    return Object.assign(req, {
      end() {
        sent++;
      },
      destroy(error: Error) {
        req.emit("error", error);
      },
    });
  }) as unknown as typeof request;
  const transport = replayTransport("root", () => false, send);
  for (const payload of [undefined, { paused: true }]) {
    await assert.rejects(
      transport(payload, signal, "one", () => {}),
      {
        replayStage: "socket",
      },
    );
  }
  assert.equal(sent, 0);
});

function simulatePlayback(status: number, onOwnership = () => {}) {
  const requests: { method: string; path: string; body: unknown }[] = [];
  const times = [180.75, 120.5];
  let ownershipChecks = 0;
  const send = ((
    options: { method: string; path: string },
    receive: (response: PassThrough) => void,
  ) => {
    const req = new EventEmitter();
    const socket = Object.assign(new EventEmitter(), { authorized: true });
    queueMicrotask(() => {
      req.emit("socket", socket);
      socket.emit("secureConnect");
    });
    return Object.assign(req, {
      end(body: unknown) {
        requests.push({ method: options.method, path: options.path, body });
        const response = Object.assign(new PassThrough(), {
          statusCode: status,
          complete: true,
        });
        receive(response);
        if (!response.destroyed) {
          const json = JSON.stringify({
            paused: true,
            time: times.shift(),
            speed: 1,
          });
          response.write(json.slice(0, 10));
          response.end(json.slice(10));
        }
      },
      destroy(error: Error) {
        req.emit("error", error);
      },
    });
  }) as unknown as typeof request;
  const exchange = replayTransport(
    "root",
    (instance: string) => {
      ownershipChecks++;
      onOwnership();
      return instance === verified.instance;
    },
    send,
  );
  return { exchange, requests, checks: () => ownershipChecks };
}

test("un 404 de playback impide el vínculo sin reintentar ni enviar órdenes", async () => {
  const api = simulatePlayback(404);
  const host = replayRuntime(() => verified, api.exchange);
  await assert.rejects(
    host.execute(target, { action: "link" }, signal),
    /no disponible/,
  );
  assert.equal(api.checks(), 1);
  assert.deepEqual(api.requests, [
    { method: "GET", path: "/replay/playback", body: undefined },
  ]);
});

test("el reloj en pausa refleja el retroceso manual sin POST y pierde el vínculo si el modo cambia", async () => {
  const api = simulatePlayback(200);
  const proof = { ...verified };
  const host = replayRuntime(() => proof, api.exchange);
  const first = await host.execute(target, { action: "link" }, signal);
  assert.ok(first);
  const read = () =>
    host.execute(target, { action: "read", link: first.link }, signal);
  const second = await read();
  assert.ok(second);
  assert.deepEqual(first.playback, { time: 180.75, paused: true, speed: 1 });
  assert.deepEqual(second.playback, { time: 120.5, paused: true, speed: 1 });
  proof.downloadedReplay = false;
  await assert.rejects(read());
  proof.downloadedReplay = true;
  await assert.rejects(read());
  assert.equal(api.checks(), 2);
  assert.deepEqual(api.requests, [
    { method: "GET", path: "/replay/playback", body: undefined },
    { method: "GET", path: "/replay/playback", body: undefined },
  ]);
});

test("una sesión en vivo o de espectador durante TLS bloquea GET, confirmación y POST", async () => {
  for (const flag of ["liveGame", "liveSpectator"] as const) {
    for (const action of ["link", "confirm", "pause"]) {
      const proof = {
        ...verified,
        match: action === "confirm" ? null : target.match,
      };
      let switched = false;
      const api = simulatePlayback(200, () => {
        proof[flag] = switched;
      });
      const host = replayRuntime(() => proof, api.exchange);
      const initial =
        action === "link"
          ? null
          : await host.execute(target, { action: "link" }, signal);
      switched = true;
      const run = () =>
        host.execute(target, { action, link: initial?.link }, signal);
      await assert.rejects(run(), /verificar/);
      proof[flag] = switched = false;
      if (initial) await assert.rejects(run());
      assert.equal(api.requests.length, initial ? 1 : 0);
    }
  }
});
