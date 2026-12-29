import { connectionCheck } from "../../desktop/replay-connection.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { clientTransport } from "../../desktop/league-client.mjs";
import { compareMode } from "./mode.mjs";

test("el contenedor evita el reenvío automático del puerto de League", () => {
  const config = JSON.parse(
    readFileSync(
      new URL("../../.devcontainer/devcontainer.json", import.meta.url),
      "utf8",
    ),
  );
  assert.equal(config.portsAttributes["2999"].onAutoForward, "ignore");
  assert.ok(
    !config.forwardPorts.some((port) => /(^|:)2999$/.test(String(port))),
  );
  assert.ok(config.forwardPorts.includes(5173));
});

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

async function probe({
  first = {},
  second = {},
  phases = ["None", "None"],
  result = "linkedTls",
  cancel = false,
  linked = true,
} = {}) {
  const events = [];
  const opening = {
    sent: 1000,
    observed: 1500,
    version: config.gameVersion,
    identity: { pid: "1234", started: "100", port: 4567 },
    controller: new AbortController(),
  };
  const queue = [first, second];
  const check = connectionCheck(
    async (_shell, args, { env }) => {
      events.push(args.includes("-Linked") ? "linked" : "basic");
      if (linked) {
        assert.equal(env.SOLOQ_SENT, "116444736010000000");
        assert.equal(env.SOLOQ_OBSERVED_END, "116444736015010000");
        assert.equal(env.SOLOQ_CLIENT_STARTED, "100");
        assert.equal(env.SOLOQ_EXPECTED_VERSION, config.gameVersion);
      }
      if (cancel) opening.controller.abort();
      return { stdout: result };
    },
    { openingFor: () => (linked ? opening : undefined) },
    async (identity) => {
      assert.equal(identity, opening.identity);
      return {
        root: "synthetic",
        client: {
          async call(name) {
            events.push(name);
            return name === "phase"
              ? phases.shift()
              : { ...config, isReplaysEnabled: true, ...queue.shift() };
          },
          close() {
            events.push("close");
          },
        },
      };
    },
  );
  return {
    events,
    result: await check(new AbortController().signal, {
      profile: "default",
      match: "EUW1_123",
    }),
  };
}

test("los estados sin juego solo se admiten sin referencia de apertura", async () => {
  for (const result of ["listenerPresent", "noListener"]) {
    assert.deepEqual(await probe({ linked: false, result }), {
      result,
      events: ["basic"],
    });
    assert.equal((await probe({ result })).result, "unavailable");
  }
  for (const result of [
    "gameNoListener",
    "connection",
    "listenerUnknown",
    "otherListener",
    "gameOnIpv6",
  ]) {
    assert.equal((await probe({ result })).result, result);
    assert.equal((await probe({ result, linked: false })).result, result);
    assert.equal((await probe({ result, cancel: true })).result, "unavailable");
    assert.equal(
      (await probe({ result, second: { isPlayingGame: true } })).result,
      "mode",
    );
  }
  for (const result of ["matches", "noListener\nprivate", "otherListener:42"]) {
    assert.equal(
      (await probe({ linked: false, result })).result,
      "unavailable",
    );
  }
});

test("la comprobación liga la ventana de apertura y rodea TLS con dos lecturas del cliente", async () => {
  const linked = await probe();
  assert.equal(linked.result, "linkedTls");
  assert.deepEqual(linked.events, [
    "config",
    "phase",
    "linked",
    "config",
    "phase",
    "close",
  ]);
  for (const reason of [
    "versionFormat",
    "versionFile",
    "imageMismatch",
    "versionMismatch",
    "imageUnknown",
    "launchProcess",
    "owner",
    "certificate",
  ]) {
    assert.equal((await probe({ result: reason })).result, reason);
  }
  assert.deepEqual(await probe({ linked: false }), {
    result: "unavailable",
    events: ["basic"],
  });
  assert.equal((await probe({ result: "tls" })).result, "unavailable");
  assert.equal((await probe({ result: "private" })).result, "unavailable");
  assert.equal((await probe({ cancel: true })).result, "unavailable");
});
test("el estado observado como espectador, el directo y la falta de datos bloquean antes y después de TLS", async () => {
  for (const patch of [
    { isPlayingReplay: false, isPlayingGame: true },
    { isPlayingGame: true },
    { isPlayingReplay: undefined },
    { isPlayingGame: null },
    { isLoggedIn: false },
    { isPatching: true },
    { isReplaysEnabled: false },
    { gameVersion: "16.1.7.4" },
  ]) {
    const expected = patch.gameVersion ? "changedVersion" : "mode";
    const before = await probe({ first: patch });
    assert.equal(before.result, expected);
    assert.deepEqual(before.events, ["config", "close"]);
    const after = await probe({ second: patch });
    assert.equal(after.result, expected);
    assert.ok(after.events.includes("linked"));
  }
  for (const phase of ["InProgress", "Lobby", null]) {
    const before = await probe({ phases: [phase, "None"] });
    assert.equal(before.result, "mode");
    assert.ok(!before.events.includes("linked"));
    assert.equal((await probe({ phases: ["None", phase] })).result, "mode");
  }
});
