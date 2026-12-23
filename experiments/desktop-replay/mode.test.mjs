import assert from "node:assert/strict";
import { test } from "node:test";
import { clientTransport } from "../../desktop/league-client.mjs";
import { compareMode } from "./mode.mjs";

const snapshot = {
  instance: "112233-445566",
  clientStart: "990011",
  parent: "Cliente",
  version: "16.1.7.3",
};
const config = {
  isLoggedIn: true,
  isPatching: false,
  isPlayingGame: false,
  isPlayingReplay: true,
  gameVersion: snapshot.version,
};
async function run({
  label = "REPLAY",
  snapshots = [snapshot, snapshot],
  configs = [config, config],
  phases = ["None", "None"],
} = {}) {
  const events = [];
  const result = await compareMode(
    label,
    async () => ({
      snapshot() {
        events.push("snapshot");
        return snapshots.shift();
      },
      read(name) {
        events.push(name);
        return name === "config" ? configs.shift() : phases.shift();
      },
      close() {
        events.push("close");
      },
    }),
    async () => {},
  );
  return { events, result };
}

test("el ensayo necesita una etiqueta explícita, sin deducir el modo de ella", async () => {
  assert.deepEqual((await run({ label: "" })).events, []);
  const a = await run();
  assert.deepEqual(a.events, [
    "snapshot",
    "config",
    "phase",
    "config",
    "phase",
    "snapshot",
    "close",
  ]);
  assert.match(
    a.result,
    /Repeticion: Si\nPartida: No\nFase: None\nProceso padre: Cliente\nVersion exacta: Si$/,
  );
  const b = await run({ label: "ESPECTADOR" });
  assert.equal(a.result.replace("REPLAY", "ESPECTADOR"), b.result);
  assert.doesNotMatch(a.result, /112233|445566|990011|16\.1\.7\.3/);
});

test("distingue ausencias de falsos, descarta campos ajenos y no revela texto del cliente", async () => {
  const hidden = { ...snapshot, parent: "privado", version: null };
  const missing = {
    ...config,
    isPlayingGame: undefined,
    isPlayingReplay: "privado",
  };
  const { result } = await run({
    snapshots: [hidden, hidden],
    configs: [missing, missing],
    phases: ["privado", "privado"],
  });
  assert.doesNotMatch(result, /privado/);
  assert.match(result, /Repeticion: Desconocido\nPartida: Desconocido/);
  assert.match(result, /Version exacta: Desconocido/);
  const other = { ...config, gameVersion: "16.1.7.4" };
  assert.match(
    (await run({ configs: [other, other] })).result,
    /Version exacta: No/,
  );
});

test("cualquier cambio de muestra o error invalida el resultado completo y cierra", async () => {
  for (const options of [
    ...[
      { instance: "112233-445567" },
      { clientStart: "112233" },
      { parent: "Otro" },
      { version: null },
    ].map((p) => ({ snapshots: [snapshot, { ...snapshot, ...p }] })),
    ...[
      { isPlayingGame: true },
      { isPlayingReplay: false },
      { gameVersion: null },
      { isPatching: true },
      { isLoggedIn: false },
    ].map((p) => ({ configs: [config, { ...config, ...p }] })),
    { phases: ["None", "InProgress"] },
    { snapshots: [null] },
  ]) {
    const { events, result } = await run(options);
    assert.match(result, /^Sin resultado\. Etapa: [^.]+\.$/);
    assert.equal(events.at(-1), "close");
  }
  assert.doesNotMatch(
    await compareMode("REPLAY", async () => {
      throw new Error("privado");
    }),
    /privado/,
  );
});

test("una sesión sin partida solo admite los dos GET previstos", async () => {
  const seen = [];
  const transport = clientTransport(
    { port: 12345 },
    null,
    "synthetic",
    undefined,
    (options) => {
      seen.push([options.hostname, options.port, options.method, options.path]);
      throw new Error("simulado");
    },
  );
  try {
    for (const name of [
      "account",
      "region",
      "metadata",
      "create",
      "watch",
      "download",
      "config",
      "phase",
      "other",
    ]) {
      await assert.rejects(transport.call(name, new AbortController().signal));
    }
    assert.deepEqual(seen, [
      ["127.0.0.1", 12345, "GET", "/lol-replays/v1/configuration"],
      ["127.0.0.1", 12345, "GET", "/lol-gameflow/v1/gameflow-phase"],
    ]);
  } finally {
    transport.close();
  }
});
