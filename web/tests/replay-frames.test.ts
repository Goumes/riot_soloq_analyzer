import { test } from "node:test";
import assert from "node:assert/strict";
import { replayRuntime } from "../../desktop/replay.mjs";

const target = { profile: "a", match: "EUW1_1", duration: 1000 };
const original = { time: 80.5, paused: false, speed: 1.5 };
async function setup(verification?: Promise<boolean>) {
  const controller = new AbortController();
  const state = {
    ...original,
    valid: true,
    wrongTime: false,
    instance: "one",
    cancel: false,
    invalid: false,
  };
  const frames: Uint8Array[] = [];
  const commands: object[] = [];
  const host = replayRuntime(
    () => ({
      instance: state.instance,
      mode: "replay",
      compatible: true,
      match: target.match,
    }),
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
      verified: (instance: string, handle: number) =>
        frames.length && verification
          ? verification
          : state.valid && instance === "one" && handle === 1,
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
