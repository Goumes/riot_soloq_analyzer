import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { Readable } from "node:stream";
import { candidateReplay } from "../../desktop/replay-playback.mjs";
import { withReplayLaunch } from "../../desktop/replay-launch.mjs";
import {
  clientSession,
  clientTransport,
} from "../../desktop/league-client.mjs";

const target = {
  profile: "default",
  match: "EUW1_123",
  platform: "euw1",
  riotId: "Synthetic#TEST",
  gameType: "MATCHED_GAME",
  version: "16.1.1.1",
  queue: 420,
  end: 1000,
};
const config = {
  isLoggedIn: true,
  isPatching: false,
  isReplaysEnabled: true,
  isPlayingGame: false,
  isPlayingReplay: false,
};
const account = { gameName: "Synthetic", tagLine: "test" };
function harness(states, overrides = {}, restore = "restored") {
  const events = [];
  const settings = {
    generation: 0,
    async execute(_target, command) {
      events.push(command.action);
      if (command.action === "start") {
        this.prepared = true;
        this.token = command.token;
        return "enabled";
      }
      if (!this.prepared || this.token !== command.token) return "unavailable";
      this.prepared = false;
      return restore;
    },
    reset() {
      this.generation++;
    },
    close() {
      this.reset();
    },
  };
  let index = 0;
  const connect = async (id) => {
    assert.equal(id, "123");
    return {
      identity: { pid: "1234", started: "14444", port: 4567 },
      get watchSentAt() {
        return overrides.stamp ? overrides.stamp() : Date.now();
      },
      async call(name, signal, fields) {
        signal.throwIfAborted();
        events.push(name);
        if (overrides[name]) return overrides[name](index, fields);
        if (name === "metadata") {
          const state = states[Math.min(index++, states.length - 1)];
          return state === null ? null : { state, gameId: 123 };
        }
        return (
          { config, region: { region: "EUW" }, phase: "None", account }[name] ??
          true
        );
      },
      close() {
        events.push("close");
      },
    };
  };
  const host = withReplayLaunch(settings, connect, async () => {});
  return {
    events,
    host,
    run: (action = "launch", token = "one", subject = target) =>
      host.execute(
        subject,
        { action, token },
        new AbortController().signal,
        host.generation,
      ),
  };
}
test("la descarga y la apertura son únicas, el ajuste solo se cambia al estar lista", async () => {
  for (const states of [
    ["watch"],
    ["download", "download", "downloading", "watch"],
    ["downloading", "watch"],
  ]) {
    const { events, run } = harness(states);
    assert.equal(await run(), "opening");
    assert.equal(
      events.filter((x) => x === "download").length,
      states[0] === "download" ? 1 : 0,
    );
    assert.ok(events.indexOf("metadata") < events.indexOf("start"));
    assert.equal(events.filter((x) => x === "watch").length, 1);
    assert.deepEqual(events.slice(events.indexOf("watch") + 1), [
      ...Array(5).fill("config"),
      "close",
    ]);
    assert.equal(await run("finish"), "restored");
  }
});
test("solo crea metadatos cuando League no tiene entrada y la ficha es completa", async () => {
  const { run, events } = harness([null, "watch"], {
    create: (_, fields) =>
      assert.deepEqual(fields, {
        gameType: "MATCHED_GAME",
        queueId: 420,
        gameEnd: 1000,
        gameVersion: "16.1.1.1",
      }),
  });
  assert.equal(await run(), "opening");
  assert.equal(events.filter((x) => x === "create").length, 1);
  const missing = harness([null]);
  assert.equal(
    await missing.run("launch", "two", { ...target, version: null }),
    "metadata",
  );
  assert.ok(!missing.events.includes("create"));
});
test("no confunde fallo, caducidad, incompatibilidad y descarga pendiente", async () => {
  for (const [state, result] of [
    ["missingOrExpired", "expired"],
    ["unsupported", "expired"],
    ["unknown", "metadata"],
    ["incompatible", "incompatible"],
    ["downloading", "downloading"],
  ]) {
    const { events, run } = harness([state]);
    assert.equal(await run(), result);
    assert.ok(!events.some((x) => ["watch", "start", "download"].includes(x)));
  }
});
test("bloquea regiones, cuenta, sesión ocupada, otro juego y cambios durante la descarga", async () => {
  for (const [patch, status] of [
    [{ region: () => ({ region: "NA" }) }, "region"],
    [{ phase: () => "InProgress" }, "running"],
    [{ config: () => ({ ...config, isPlayingReplay: true }) }, "running"],
    [{ metadata: () => ({ state: "watch", gameId: 124 }) }, "metadata"],
    [{ account: () => ({}) }, "accountUnknown"],
    [
      { account: (i) => (i < 2 ? account : { ...account, tagLine: "other" }) },
      "account",
    ],
  ]) {
    const { events, run } = harness(["download", "watch"], patch);
    assert.equal(await run(), status);
    assert.ok(!events.includes("start") && !events.includes("watch"));
  }
});
test("un fallo de apertura restaura y comunica recuperación pendiente o conflicto", async () => {
  for (const status of ["restored", "pending", "conflict"]) {
    const { events, run } = harness(
      ["watch"],
      {
        watch: () => {
          throw new Error("private");
        },
      },
      status,
    );
    assert.equal(await run(), status === "restored" ? "launchFailed" : status);
    assert.equal(events.at(-1), "finish");
  }
});
test("cancelar, cambiar de perfil y cerrar detienen una descarga sin abrir", async () => {
  for (const action of ["finish", "reset", "close"]) {
    const { promise, resolve } = Promise.withResolvers();
    const seen = Promise.withResolvers();
    const { events, host, run } = harness(["watch"], {
      metadata: () => {
        seen.resolve();
        return promise;
      },
    });
    const result = run();
    await seen.promise;
    assert.equal(await run("launch", "two"), "busy");
    if (action === "finish") assert.equal(await run("finish"), "cancelled");
    else await host[action]();
    resolve({ state: "watch", gameId: 123 });
    assert.equal(await result, "cancelled");
    assert.ok(!events.includes("start") && !events.includes("watch"));
  }
  const { events, run } = harness(["watch"]);
  await run("finish");
  assert.equal(await run(), "cancelled");
  assert.deepEqual(events, ["finish"]);
});
test("solo permite una sesión del cliente en HTTPS y operaciones acotadas", async () => {
  for (const data of [
    "Other:12:2100:synthetic:https",
    "LeagueClient:4:2:synthetic:https",
    "LeagueClient:4:2100:synthetic:http",
  ]) {
    assert.throws(() => clientSession(Buffer.from(data)));
  }
  const session = clientSession(
    Buffer.from("LeagueClient:12:2345:synthetic:https"),
  );
  const signal = new AbortController().signal;
  for (const mode of ["valid", "untrusted", "owner", "early", "changedOwner"]) {
    const seen = [];
    const send = (options, callback) => {
      assert.equal(options.hostname, "127.0.0.1");
      assert.equal(options.rejectUnauthorized, true);
      assert.equal(options.headers.Authorization, undefined);
      assert.equal(options.path, "/lol-replays/v1/rofls/123/watch");
      const req = new EventEmitter();
      req.destroy = () => {
        req.destroyed = true;
      };
      req.setHeader = (k) => seen.push(k);
      req.end = (body) => {
        seen.push(JSON.parse(body));
        const res = Readable.from([]);
        Object.assign(res, { headers: {}, complete: true, statusCode: 204 });
        callback(res);
      };
      queueMicrotask(() => {
        const socket = Object.assign(new EventEmitter(), {
          authorized: mode !== "untrusted",
          remoteAddress: "127.0.0.1",
          remotePort: 2345,
          localAddress: "127.0.0.1",
          localPort: 2346,
        });
        req.emit("socket", socket);
        socket.emit("secureConnect");
        if (mode === "early") socket.emit("data", Buffer.from("HTTP"));
      });
      return req;
    };
    const transport = clientTransport(
      session,
      "123",
      "test",
      async () => mode !== "owner" && "instance",
      send,
      mode === "changedOwner" ? "another instance" : undefined,
    );
    await assert.rejects(transport.call("other", signal));
    if (mode === "valid") {
      assert.equal(transport.watchSentAt, undefined);
      assert.equal(await transport.call("watch", signal), true);
      assert.ok(Number.isSafeInteger(transport.watchSentAt));
      assert.deepEqual(seen, [
        "Authorization",
        "Content-Type",
        { componentType: "match-history" },
      ]);
    } else {
      await assert.rejects(transport.call("watch", signal));
      assert.equal(transport.watchSentAt, undefined);
      assert.deepEqual(seen, []);
    }
    transport.close();
  }
});

test("la indicación de reproducción necesita versión estable y ausencia explícita de partida", async () => {
  for (const [patch, result] of [
    [{}, "replayReported"],
    [{ gameVersion: "16.2.1" }, "uncertainReplay"],
    [{ gameVersion: null }, "uncertainReplay"],
    [{ isPlayingGame: true }, "gameReported"],
    [{ isPlayingGame: undefined }, "uncertainReplay"],
    [{ isLoggedIn: false }, "opening"],
    [null, "opening"],
  ]) {
    let accepted = false;
    const { events, run } = harness(["watch"], {
      watch: () => {
        accepted = true;
      },
      config: () => {
        const idle = { ...config, gameVersion: "16.1.1" };
        if (!accepted) return idle;
        if (!patch) throw new Error();
        return { ...idle, isPlayingReplay: true, ...patch };
      },
    });
    assert.equal(await run(), result);
    assert.equal(events.filter((e) => e === "watch").length, 1);
    if (result === "gameReported") assert.equal(events.at(-1), "finish");
    else assert.equal(await run("finish"), "restored");
  }
});

test("si League informa de partida activa cierra y avisa de la restauración pendiente", async () => {
  let accepted = false;
  const { events, run } = harness(
    ["watch"],
    {
      watch: () => {
        accepted = true;
      },
      config: () => ({ ...config, isPlayingGame: accepted }),
    },
    "pending",
  );
  assert.equal(await run(), "gamePending");
  assert.equal(events.at(-1), "finish");
});

test("una apertura observada pertenece solo a la ficha y vida de la preparación", async () => {
  for (const end of ["finish", "reset", "close", "missing"]) {
    let accepted = false;
    const { host, run } = harness(["watch"], {
      watch: () => {
        accepted = true;
      },
      stamp: () => (end === "missing" ? undefined : Date.now()),
      config: () => ({
        ...config,
        gameVersion: "16.1.1.1",
        isPlayingReplay: accepted,
      }),
    });
    const replay = candidateReplay(host);
    const before = replay.generation;
    assert.equal(host.openingFor(target), undefined);
    assert.equal(await run(), "replayReported");
    assert.equal(host.openingFor({ ...target, match: "EUW1_234" }), undefined);
    assert.equal(host.openingFor({ ...target, profile: "other" }), undefined);
    const ref = host.openingFor(target);
    if (end === "missing") {
      assert.equal(ref, undefined);
      continue;
    }
    const opened = replay.generation;
    assert.ok(opened > before);
    assert.equal(ref.version, "16.1.1.1");
    assert.equal(ref.identity.pid, "1234");
    if (end === "finish") {
      await run("finish", "another");
      assert.equal(ref.controller.signal.aborted, false);
      assert.equal(host.openingFor(target), ref);
      await run("finish");
    } else await host[end]();
    assert.ok(replay.generation > opened);
    assert.equal(ref.controller.signal.aborted, true);
    assert.equal(host.openingFor(target), undefined);
  }
});
