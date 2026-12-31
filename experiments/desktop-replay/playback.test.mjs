import { parseOwner } from "../../desktop/replay-windows.mjs";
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
    listener: "42-123",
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
      async probeWindow(instance, stop, preview) {
        events.push("window", instance);
        stop.throwIfAborted();
        return state.probe?.(preview, stop);
      },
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
      listener(port) {
        assert.equal(port, 0);
        events.push("listen");
        if (!state.listener) throw new Error();
        return parseOwner(state.listener, port);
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

test("una escucha ajena bloquea el vínculo sin abrir el auxiliar ni enviar datos", async () => {
  for (const listener of ["!other", "!other\n", "0-123", "42-0", "private"]) {
    const { state, run, sent, events } = fixture();
    state.listener = listener;
    await assert.rejects(run("link"), {
      replayStage: listener === "!other" ? "otherListener" : "listener",
    });
    assert.deepEqual(events, [
      "connect",
      "config",
      "phase",
      "listen",
      "client closed",
    ]);
    assert.deepEqual(sent, []);
  }
  assert.throws(
    () => parseOwner("!other", 1234),
    (error) => !error.replayStage,
  );
});

test("una escucha ausente o de otra instancia impide el primer GET", async () => {
  for (const listener of [undefined, "42-124", "43-123"]) {
    const { state, run, sent } = fixture();
    state.listener = listener;
    await assert.rejects(run("link"), {
      replayStage: listener ? "process" : "listener",
    });
    assert.deepEqual(sent, []);
  }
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
    "listen",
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
  for (const error of [
    "abort",
    "exit",
    "lateFailure",
    "lateProof",
    "wrong",
    "long",
    "duplicate",
    "pipe",
  ]) {
    const child = Object.assign(new EventEmitter(), {
      stdin: new PassThrough(),
      stdout: new PassThrough(),
      kill() {
        this.killed = true;
      },
    });
    let count = 0;
    const failures = [];
    const worker = ownerPipe(
      child,
      () => count++,
      (value) => failures.push(value),
    );
    const first = worker.check(0, signal);
    assert.equal(child.stdin.read().toString(), "0\n");
    child.stdout.write("0:42-");
    child.stdout.write("123\r\n");
    assert.equal(await first, "42-123");
    const controller = new AbortController();
    const pending = worker.check(55555, controller.signal);
    if (error === "abort") controller.abort();
    const exited = ["exit", "lateFailure", "lateProof"].includes(error);
    if (exited) {
      child.emit("exit", 1);
      if (error === "lateFailure") child.stdout.write("!socket\n");
      if (error === "lateProof") child.stdout.write("55555:42-123\n");
      child.stdout.emit("end");
    }
    if (error === "wrong") child.stdout.write("0:42-123\n");
    if (error === "long") child.stdout.write("0".repeat(65));
    if (error === "duplicate")
      child.stdout.write("55555:42-123\n55555:42-123\n");
    if (error === "pipe") child.stdin.emit("error", new Error());
    await assert.rejects(pending);
    child.stdout.write("55555:42-123\n");
    await assert.rejects(worker.check(55555, signal));
    assert.equal(count, 1);
    assert.equal(Boolean(child.killed), !exited);
    assert.deepEqual(failures, error === "lateFailure" ? ["socket"] : []);
  }
});

test("el primer vínculo distingue la fase, la versión, el formato y el reloj sin repetir el envío", async () => {
  for (const [stage, patch] of [
    [
      "mode",
      (s) => {
        s.phase = "InProgress";
      },
    ],
    [
      "changedVersion",
      (s) => {
        s.config.gameVersion = "0.0.0.1";
      },
    ],
    [
      "schema",
      (s) => {
        s.clock.unexpected = "private";
      },
    ],
    [
      "clock",
      (s) => {
        s.clock.time = -2;
      },
    ],
  ]) {
    const { state, run, sent } = fixture();
    patch(state);
    await assert.rejects(run("link"), (error) => {
      assert.equal(error.replayStage, stage);
      assert.doesNotMatch(error.message, /private|InProgress|0\.0\.0\.1/);
      return true;
    });
    assert.equal(sent.length, ["schema", "clock"].includes(stage) ? 1 : 0);
  }
});

test(
  "Node y PowerShell intercambian varias comprobaciones por las mismas tuberías",
  {
    skip: process.platform !== "win32" && !process.env.SOLOQ_TEST_PWSH,
  },
  async () => {
    const { spawn } = await import("node:child_process");
    const { fileURLToPath } = await import("node:url");
    const { join } = await import("node:path");
    const shell =
      process.platform === "win32"
        ? join(
            process.env.SystemRoot,
            "System32",
            "WindowsPowerShell",
            "v1.0",
            "powershell.exe",
          )
        : process.env.SOLOQ_TEST_PWSH;
    const child = spawn(
      shell,
      [
        "-NoProfile",
        "-NonInteractive",
        "-File",
        fileURLToPath(new URL("./mode-snapshot.ps1", import.meta.url)),
        "-PipeTest",
      ],
      { windowsHide: true, stdio: ["pipe", "pipe", "ignore"] },
    );
    const errors = [];
    const worker = ownerPipe(
      child,
      () => {},
      (value) => errors.push(value),
    );
    const stop = AbortSignal.timeout(15000);
    try {
      for (const port of [0, 55222, 0])
        assert.equal(
          await worker.check(port, stop),
          "42-" +
            (BigInt(Date.parse("2026-01-01T10:00:10Z")) + 11644473600000n) *
              10000n,
        );
      await assert.rejects(worker.check(55223, stop));
      assert.deepEqual(errors, ["socket"]);
    } finally {
      worker.close();
    }
  },
);

test("solo el vínculo confirmado permite comprobar la ventana, sin modificar playback", async () => {
  const { run, events, state, sent } = fixture();
  const pending = await run("link");
  await assert.rejects(run("window", pending.link));
  const { link } = await run("link");
  await run("confirm", link);
  await assert.rejects(run("window", "other"));
  assert.ok(!events.includes("window"));
  for (const status of [
    "unique",
    "missing",
    "unstable",
    "multiple",
    "private",
    null,
  ]) {
    state.probe = () => status;
    const result = await run("window", link);
    assert.equal(
      result.windowStatus,
      status && status !== "private" ? status : "unknown",
    );
    assert.equal(events[events.lastIndexOf("window") + 1], "42-123");
    assert.equal((await run("read", link)).windowStatus, undefined);
  }
  state.probe = () => {
    throw new Error("private");
  };
  assert.equal((await run("window", link)).windowStatus, "unknown");
  assert.ok(sent.every((change) => change === undefined));
});

test("el cambio de instancia, modo o perfil descarta el resultado de ventana", async () => {
  for (const change of ["game", "mode", "profile"]) {
    const { run, state, sent, runtime } = fixture();
    const { link } = await run("link");
    await run("confirm", link);
    state.probe = () => {
      if (change === "game") state.instance = "42-124";
      if (change === "mode") state.config.isPlayingGame = true;
      if (change === "profile") runtime.reset();
      return "unique";
    };
    await assert.rejects(run("window", link));
    assert.equal(sent.length, 2);
    await assert.rejects(run("read", link));
  }
});

test("la miniatura exige pausa y el mismo instante, sin órdenes ni imágenes en lecturas", async () => {
  const { run, state, sent } = fixture();
  const { link } = await run("link");
  await run("confirm", link);
  let count = 0;
  let bytes;
  state.probe = (preview) => {
    assert.equal(preview, true);
    count++;
    return (bytes = Buffer.from([2, 0, 1, 0, 70, 100, 150, 255, 1, 2, 3, 255]));
  };
  assert.equal((await run("preview", link, 754)).preview, "moved");
  state.clock.paused = true;
  assert.equal((await run("preview", link, 753)).preview, "moved");
  state.clock.seeking = true;
  assert.equal((await run("preview", link, 754)).preview, "moved");
  state.clock.seeking = false;
  assert.equal(count, 0);
  assert.deepEqual((await run("preview", link, 754)).preview, {
    width: 2,
    height: 1,
    rgba: "RmSW/wECA/8=",
  });
  assert.ok(bytes.every((x) => x === 0));
  assert.equal((await run("read", link)).preview, undefined);
  assert.ok(sent.every((change) => change === undefined));
  assert.equal(count, 1);
});

test("la vista previa conserva la resolución Full HD y limita ambos ejes", async () => {
  const { run, state } = fixture();
  const { link } = await run("link");
  await run("confirm", link);
  state.clock.paused = true;
  for (const [width, height] of [
    [1920, 1080],
    [1921, 1080],
    [1920, 1081],
  ]) {
    const bytes = Buffer.alloc(
      4 + width * height * 4,
      Buffer.from([70, 100, 150, 255, 1, 2, 3, 255]),
    );
    bytes.writeUInt16LE(width);
    bytes.writeUInt16LE(height, 2);
    state.probe = () => bytes;
    const { preview } = await run("preview", link, 754);
    if (width === 1920 && height === 1080) {
      assert.equal(preview.width, width);
      assert.equal(preview.height, height);
      assert.equal(
        Buffer.byteLength(preview.rgba, "base64"),
        width * height * 4,
      );
    } else assert.equal(preview, "unavailable");
    assert.ok(bytes.every((value) => value === 0));
  }
});

test("se borran miniaturas inválidas, negras, transparentes y tardías", async () => {
  for (const issue of [
    "black",
    "gray",
    "seeking",
    "transparent",
    "truncated",
    "wide",
    "clock",
    "mode",
    "profile",
    "error",
  ]) {
    const { run, state, runtime } = fixture();
    const { link } = await run("link");
    await run("confirm", link);
    state.clock.paused = true;
    const bytes = Buffer.from([2, 0, 1, 0, 80, 170, 20, 255, 1, 2, 3, 255]);
    state.probe = () => {
      if (issue === "black" || issue === "gray") {
        bytes.fill(issue === "black" ? 0 : 128, 4, 7);
        bytes.copy(bytes, 8, 4, 8);
      }
      if (issue === "seeking") state.clock.seeking = true;
      if (issue === "transparent") bytes[7] = 0;
      if (issue === "truncated") bytes[2] = 2;
      if (issue === "wide") bytes[1] = 2;
      if (issue === "clock") state.clock.time += 0.1;
      if (issue === "mode") state.config.isPlayingGame = true;
      if (issue === "profile") runtime.reset();
      if (issue === "error") throw Error("private");
      return bytes;
    };
    const result = run("preview", link, 754);
    if (issue === "mode" || issue === "profile") await assert.rejects(result);
    else
      assert.equal(
        (await result).preview,
        issue === "clock" || issue === "seeking" ? "moved" : "unavailable",
      );
    if (issue !== "error")
      assert.ok(
        bytes.every((x) => x === 0),
        issue,
      );
  }
});

test("la prueba local solo muestra etapas conocidas y conserva el vínculo", async () => {
  const { run, state, sent } = fixture();
  const { link } = await run("link");
  await run("confirm", link);
  state.clock.paused = true;
  for (const step of [
    0, 1, 6, 7, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 255,
  ]) {
    const bytes = Buffer.from([step]);
    state.probe = () => bytes;
    const result = await run("preview", link, 754);
    assert.deepEqual(
      result.preview,
      [0, 7, 39, 50, 255].includes(step) ? "unavailable" : { step },
    );
    assert.equal(bytes[0], 0);
  }
  assert.ok(sent.every((change) => change === undefined));
});

test("cancelar la solicitud exacta detiene el auxiliar, borra la imagen tardía y conserva el vínculo", async () => {
  const { state, run, runtime } = fixture();
  const { link } = await run("link");
  await run("confirm", link);
  state.clock.paused = true;
  const entered = Promise.withResolvers();
  const release = Promise.withResolvers();
  const bytes = Buffer.from([2, 0, 1, 0, 70, 100, 150, 255, 1, 2, 3, 255]);
  state.probe = async (_, stop) => {
    entered.resolve(stop);
    await release.promise;
    return bytes;
  };
  const command = { action: "preview", link, time: 754, requestId: "active" };
  const pending = runtime.execute(target, command, signal);
  const stop = await entered.promise;
  const cancel = { action: "cancelPreview", link, requestId: "active" };
  await runtime.execute(target, { ...cancel, requestId: "previous" }, signal);
  await assert.rejects(
    runtime.execute({ ...target, profile: "other" }, cancel, signal),
  );
  await assert.rejects(
    runtime.execute(target, { ...cancel, link: "other" }, signal),
  );
  assert.equal(stop.aborted, false);
  await runtime.execute(target, cancel, signal);
  assert.equal(stop.aborted, true);
  release.resolve();
  assert.equal((await pending).preview, undefined);
  assert.ok(bytes.every((x) => x === 0));
  assert.equal((await run("read", link)).link, link);
});

test("una cancelación adelantada impide capturar sin afectar al siguiente instante", async () => {
  const { state, run, runtime, events } = fixture();
  const { link } = await run("link");
  await run("confirm", link);
  state.clock.paused = true;
  const command = { action: "preview", link, time: 754, requestId: "early" };
  await runtime.execute(
    target,
    { action: "cancelPreview", link, requestId: "early" },
    signal,
  );
  const result = await runtime.execute(target, command, signal);
  assert.equal(result.preview, undefined);
  assert.ok(!events.includes("window"));
  await runtime.execute(target, { ...command, requestId: "next" }, signal);
  assert.ok(events.includes("window"));
});
