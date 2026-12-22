import { test } from "node:test";
import assert from "node:assert/strict";
import { replayRuntime } from "../../desktop/replay.mjs";

const target = {
  thread: "thread-a",
  seconds: 754,
  phase: "contrast",
  profile: "a",
  match: "EUW1_1",
  duration: 1000,
};
const original = { time: 80.5, paused: false, speed: 1.5 };
async function setup(verification?: Promise<boolean>) {
  const controller = new AbortController();
  const state = {
    ...original,
    valid: true,
    liveSpectator: false,
    switchOnWindowCheck: false,
    wrongTime: false,
    instance: "one",
    cancel: false,
    invalid: false,
    delay: undefined as Promise<void> | undefined,
  };
  const frames: Uint8Array[] = [];
  const commands: object[] = [];
  const host = replayRuntime(
    async () => {
      await state.delay;
      return {
        instance: state.instance,
        downloadedReplay: true,
        liveGame: false,
        liveSpectator: state.liveSpectator,
        compatible: true,
        match: target.match,
      };
    },
    (change: Partial<typeof original>) => {
      if (change) {
        commands.push(change);
        Object.assign(state, change);
      }
      return {
        ...state,
        time: state.wrongTime && state.paused ? state.time + 10 : state.time,
      };
    },
    {
      select: () => 1,
      verified: (instance: string, handle: number) => {
        if (state.switchOnWindowCheck && commands.length)
          state.liveSpectator = true;
        return frames.length && verification
          ? verification
          : state.valid && instance === "one" && handle === 1;
      },
      capture: () => {
        const pixels = new Uint8Array([5, 6, 7, 255]);
        const thumbnail = pixels.slice();
        frames.push(pixels, thumbnail);
        if (state.cancel) controller.abort();
        return {
          pixels,
          thumbnail,
          width: state.invalid ? 1921 : 1,
          height: 1,
          thumbWidth: 1,
          thumbHeight: 1,
        };
      },
    },
  );
  const initial = await host.execute(
    target,
    { action: "link" },
    controller.signal,
  );
  assert.ok(initial);
  return {
    state,
    frames,
    commands,
    host,
    link: initial.link,
    controller,
    prepare: (times: number[], profile = "a") =>
      host.prepare(
        { ...target, profile },
        initial.link,
        times,
        controller.signal,
      ),
  };
}

test("cero a tres imágenes en memoria, retirada y borrado al cambiar de perfil", async () => {
  const { prepare, commands, frames, host } = await setup();
  assert.deepEqual((await prepare([])).previews(), []);
  await assert.rejects(prepare([0, 1, 2, 3]));
  await assert.rejects(prepare([0, 0]));
  await assert.rejects(prepare([1001]));
  await assert.rejects(prepare([0], "b"));
  assert.deepEqual(commands, []);
  for (const times of [[0], [1, 2], [0, 754, 1000]]) {
    const selected = await prepare(times);
    assert.deepEqual(
      selected.previews().map((f: { time: number }) => f.time),
      times,
    );
    assert.deepEqual(commands.at(-1), original);
    selected.discard(times[0]);
    assert.equal(selected.previews().length, times.length - 1);
    assert.ok(frames.at(-times.length * 2)?.every((n) => n === 0));
  }
  host.reset();
  assert.ok(frames.every((frame) => frame.every((n) => n === 0)));
});

test("cancelar la captura o rechazar los píxeles restaura el reloj y limpia los búferes", async () => {
  for (const key of ["cancel", "invalid", "wrongTime"] as const) {
    const { state, commands, frames, prepare } = await setup();
    state[key] = true;
    await assert.rejects(prepare([20]));
    assert.deepEqual(commands.at(-1), original);
    assert.ok(frames.every((frame) => frame.every((n) => n === 0)));
  }
});

test("una ventana inválida no mueve la reproducción y un cambio de instancia impide volver a capturar", async () => {
  const { state, commands, frames, prepare } = await setup();
  state.valid = false;
  await assert.rejects(prepare([20]));
  assert.deepEqual(commands, []);
  state.valid = true;
  const selected = await prepare([7]);
  state.instance = "two";
  await assert.rejects(prepare([8]));
  state.instance = "one";
  await assert.rejects(prepare([9]));
  assert.equal(selected.previews().length, 0);
  assert.equal(frames.length, 2);
});

test("cambiar de perfil borra los píxeles antes de resolver una verificación tardía", async () => {
  const gate = Promise.withResolvers<boolean>();
  const { frames, host, prepare, commands } = await setup(gate.promise);
  const pending = prepare([0]);
  await new Promise((r) => setImmediate(r));
  assert.equal(frames.length, 2);
  host.reset();
  assert.ok(frames.every((frame) => frame.every((n) => n === 0)));
  gate.resolve(true);
  await assert.rejects(pending);
  assert.equal(commands.length, 1);
});

test("confirmar consume solo la selección vigente del perfil una vez", async () => {
  const { host, prepare, link, frames, controller } = await setup();
  const old = await prepare([0, 754]);
  const selected = await prepare([0, 20, 754]);
  selected.discard(20);
  const confirm = (id: string, profile = "a") =>
    host.confirm(
      { ...target, profile },
      link,
      id,
      [0, 754],
      { image_input: true, replay_image_transport: true },
      controller.signal,
    );
  await assert.rejects(confirm(old.selectionId));
  await assert.rejects(confirm(selected.selectionId, "b"));
  assert.deepEqual(await confirm(selected.selectionId), [
    { time: 0, width: 1, height: 1, rgb: "BQYH" },
    { time: 754, width: 1, height: 1, rgb: "BQYH" },
  ]);
  assert.deepEqual(selected.previews(), []);
  assert.ok(frames.every((frame) => frame.every((n) => n === 0)));
  await assert.rejects(confirm(selected.selectionId));
});

test("sin capacidad explícita, con selección distinta o instancia perdida se limpia sin enviar", async () => {
  for (const reason of ["transport", "model", "times", "instance"]) {
    const { host, prepare, link, frames, controller, state } = await setup();
    const selected = await prepare([754]);
    if (reason === "instance") state.instance = "other";
    await assert.rejects(
      host.confirm(
        target,
        link,
        selected.selectionId,
        reason === "times" ? [0] : [754],
        {
          image_input: reason === "model" ? undefined : true,
          replay_image_transport: reason !== "transport",
        },
        controller.signal,
      ),
    );
    assert.ok(frames.every((frame) => frame.every((n) => n === 0)));
  }
});

test("abortar la confirmación borra antes de terminar la inspección", async () => {
  const { host, prepare, link, frames, state } = await setup();
  const selected = await prepare([0]);
  const gate = Promise.withResolvers<void>();
  state.delay = gate.promise;
  const controller = new AbortController();
  const pending = host.confirm(
    target,
    link,
    selected.selectionId,
    [0],
    { image_input: true, replay_image_transport: true },
    controller.signal,
  );
  controller.abort();
  assert.deepEqual(selected.previews(), []);
  assert.ok(frames.every((frame) => frame.every((n) => n === 0)));
  gate.resolve();
  await assert.rejects(pending);
});

test("una miniatura transferida no impide borrar las demás capturas", async () => {
  const { prepare, frames } = await setup();
  const selected = await prepare([0, 1]);
  const thumb = selected.previews()[0].pixels;
  const transferred = structuredClone(thumb, { transfer: [thumb.buffer] });
  transferred.fill(0);
  selected.cancel();
  assert.deepEqual(selected.previews(), []);
  assert.ok(
    frames.every((frame) => !frame.byteLength || frame.every((n) => n === 0)),
  );
});

test("pasar a espectador al comprobar la ventana impide capturar y restaurar", async () => {
  const { state, prepare, commands, frames } = await setup();
  state.switchOnWindowCheck = true;
  await assert.rejects(prepare([754]));
  assert.deepEqual(frames, []);
  assert.deepEqual(commands, [{ time: 754, paused: true }]);
  state.liveSpectator = false;
  await assert.rejects(prepare([754]));
});

test("la selección distingue dos hilos del mismo segundo y una valoración a ciegas", async () => {
  const { host, prepare, link, controller, frames } = await setup();
  const selected = await prepare([753, 754, 755]);
  const confirm = (scope: typeof target, times: number[]) =>
    host.confirm(
      scope,
      link,
      selected.selectionId,
      times,
      { image_input: true, replay_image_transport: true },
      controller.signal,
    );
  await assert.rejects(
    confirm({ ...target, thread: "thread-b" }, [753, 754, 755]),
  );
  await assert.rejects(confirm({ ...target, seconds: 755 }, [753, 754, 755]));
  assert.equal(selected.previews().length, 3);
  selected.discard(755);
  await assert.rejects(confirm({ ...target, phase: "initial" }, [753, 754]));
  assert.equal(selected.previews().length, 0);
  assert.ok(frames.every((frame) => frame.every((n) => n === 0)));
  const prior = await prepare([753]);
  const result = await host.confirm(
    { ...target, phase: "initial" },
    link,
    prior.selectionId,
    [753],
    { image_input: true, replay_image_transport: true },
    controller.signal,
  );
  assert.equal(result[0].time, 753);
});
