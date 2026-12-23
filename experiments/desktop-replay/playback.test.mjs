import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { test } from "node:test";
import { candidateReplay, ownerPipe } from "../../desktop/replay-playback.mjs";

const target = { profile: "default", match: "EUW1_9000001", duration: 1500 };
const signal = new AbortController().signal;

function fixture() {
  const opening = {
    identity: { pid: "9", started: "100", port: 4567 },
    sent: 1000,
    observed: 1100,
    version: "16.1.1.1",
    controller: new AbortController(),
  };
  const events = [];
  const sent = [];
  const state = {
    opening,
    instance: "42-123",
    phase: "None",
    config: {
      isLoggedIn: true,
      isPatching: false,
      isReplaysEnabled: true,
      isPlayingGame: false,
      isPlayingReplay: true,
      gameVersion: opening.version,
    },
    clock: {
      paused: false,
      time: 754.5,
      speed: 1,
      length: 1500,
      seeking: false,
    },
  };
  const runtime = candidateReplay(
    {
      openingFor: ({ profile, match }) =>
        profile === target.profile && match === target.match
          ? state.opening
          : undefined,
    },
    {
      async connect(identity) {
        assert.equal(identity, opening.identity);
        events.push("connect");
        return {
          root: "synthetic",
          client: {
            async call(name) {
              events.push(name);
              return state[name];
            },
            close() {
              events.push("client closed");
            },
          },
        };
      },
      owner(env) {
        assert.equal(env.SOLOQ_CLIENT_STARTED, "100");
        assert.equal(env.SOLOQ_EXPECTED_VERSION, opening.version);
        return {
          async check(port) {
            events.push(port);
            if (port) state.onSocket?.();
            return state.instance;
          },
          close() {
            events.push("worker closed");
          },
        };
      },
      transport: (check) => async (change, stop, instance, reverify) => {
        assert.equal(await check(55555, stop), instance);
        await reverify();
        stop.throwIfAborted();
        events.push("send");
        sent.push(change);
        state.afterSend?.();
        Object.assign(state.clock, change);
        return state.clock;
      },
    },
  );
  const run = (action, link, time) =>
    runtime.execute(target, { action, link, time }, signal);
  return { runtime, events, sent, state, run };
}

test("el diagnóstico y una apertura distinta o caducada no autorizan la conexión", async () => {
  const { runtime, events, state, run } = fixture();
  for (const other of [{ profile: "second" }, { match: "EUW1_9000002" }])
    await assert.rejects(
      runtime.execute({ ...target, ...other }, { action: "link" }, signal),
    );
  state.opening.observed += 30000;
  await assert.rejects(run("link"));
  state.opening = undefined;
  await assert.rejects(run("link"));
  assert.deepEqual(events, []);
});

test("GET único y confirmación manual antes de órdenes, con verificación en cada conexión", async () => {
  const { events, sent, run, runtime } = fixture();
  const { link, source, playback } = await run("link");
  assert.equal(source, "pending");
  assert.deepEqual(playback, { time: 754.5, paused: false, speed: 1 });
  assert.deepEqual(events.splice(0), [
    "connect",
    "config",
    "phase",
    0,
    0,
    "config",
    "phase",
    55555,
    0,
    "config",
    "phase",
    "send",
    0,
    "config",
    "phase",
  ]);
  assert.equal((await run("confirm", link)).source, "manual");
  await run("pause", link);
  await run("seek", link, 744);
  await run("resume", link);
  assert.deepEqual(sent, [
    undefined,
    undefined,
    { paused: true },
    { time: 744 },
    { paused: false },
  ]);
  assert.equal(events.filter((x) => x === 55555).length, 4);
  assert.equal(await run("close", link), null);
  assert.deepEqual(events.slice(-2), ["worker closed", "client closed"]);
  await assert.rejects(run("pause", link));
  assert.equal(runtime.prepare, undefined);
});

test("no hay lectura periódica ni escritura sin confirmación y un vínculo antiguo no afecta al nuevo", async () => {
  for (const action of ["read", "pause", "resume", "seek"]) {
    const { run, sent } = fixture();
    const first = await run("link");
    const second = await run("link");
    await assert.rejects(run("close", first.link));
    await assert.rejects(run(action, second.link, 60));
    await assert.rejects(run("confirm", second.link));
    assert.deepEqual(sent, [undefined, undefined]);
  }
});

test("un cambio durante TLS impide enviar y una respuesta contradictoria invalida el vínculo sin repetir", async () => {
  for (const change of [
    (s) => (s.phase = "InProgress"),
    (s) => (s.config.isPlayingGame = true),
    (s) => (s.config.isPlayingReplay = false),
    (s) => (s.config.gameVersion = "16.1.1.2"),
    (s) => (s.instance = "42-124"),
    (s) => s.opening.controller.abort(),
    (s) => (s.opening = undefined),
  ]) {
    for (const stage of ["onSocket", "afterSend"]) {
      const { state, sent, events, run } = fixture();
      const { link } = await run("link");
      await run("confirm", link);
      state[stage] = () => change(state);
      await assert.rejects(run("pause", link));
      await assert.rejects(run("resume", link));
      assert.equal(sent.length, stage === "onSocket" ? 2 : 3);
      assert.equal(events.filter((x) => x === "client closed").length, 1);
      assert.equal(events.filter((x) => x === "worker closed").length, 1);
    }
  }
  for (const patch of [
    { gameId: 123 },
    { liveGame: true },
    { seeking: null },
    { length: -1 },
  ]) {
    const { state, run, sent } = fixture();
    Object.assign(state.clock, patch);
    await assert.rejects(run("link"));
    assert.deepEqual(sent, [undefined]);
  }
});

test("la tubería acepta una respuesta fragmentada y descarta errores, respuestas tardías o de otro puerto", async () => {
  for (const error of ["abort", "exit", "wrong", "long", "duplicate", "pipe"]) {
    const child = Object.assign(new EventEmitter(), {
      stdin: new PassThrough(),
      stdout: new PassThrough(),
      kill() {
        this.killed = true;
      },
    });
    let count = 0;
    const worker = ownerPipe(child, () => count++);
    const first = worker.check(0, signal);
    assert.equal(child.stdin.read().toString(), "0\n");
    child.stdout.write("0:42-");
    child.stdout.write("123\r\n");
    assert.equal(await first, "42-123");
    const controller = new AbortController();
    const pending = worker.check(55555, controller.signal);
    if (error === "abort") controller.abort();
    if (error === "exit") child.emit("exit", 1);
    if (error === "wrong") child.stdout.write("0:42-123\n");
    if (error === "long") child.stdout.write("0".repeat(65));
    if (error === "duplicate")
      child.stdout.write("55555:42-123\n55555:42-123\n");
    if (error === "pipe") child.stdin.emit("error", new Error());
    await assert.rejects(pending);
    child.stdout.write("55555:42-123\n");
    await assert.rejects(worker.check(55555, signal));
    assert.equal(count, 1);
    assert.ok(child.killed);
  }
});
