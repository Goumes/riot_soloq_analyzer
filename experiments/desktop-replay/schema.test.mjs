import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { Readable } from "node:stream";
import { describeSchema, fetchSchema } from "./schema.mjs";

const json = (schema) => ({ content: { "application/json": { schema } } });
const document = {
  openapi: "3.0.1",
  paths: {
    "/replay/game": {
      get: { responses: { 200: json({ $ref: "#/components/schemas/Game" }) } },
    },
    "/replay/playback": {
      get: {
        responses: {
          200: json({
            properties: {
              time: {},
              paused: {},
              privateField: { example: "sensitive" },
            },
          }),
        },
      },
      post: { requestBody: json({ properties: { time: {}, speed: {} } }) },
    },
    "/replay/unknown": {},
  },
  components: {
    schemas: { Game: { properties: { processId: {}, gameId: {} } } },
  },
};

test("solo devuelve claves reconocidas y recuentos, sin resolver URL externas", () => {
  assert.equal(
    describeSchema(document),
    [
      "OpenAPI v3",
      "GET game: processID gameId otros=0",
      "GET playback: time paused otros=1",
      "POST playback (entrada): time speed otros=0",
      "Otras rutas de replay: 1",
      "GET adicionales: 0 sin detalle=0",
      "Campos reconocidos adicionales: ninguno",
    ].join("\n"),
  );
  for (const ref of ["https://example.invalid", "#/components/schemas/Game"]) {
    const doc = structuredClone(document);
    doc.components.schemas.Game = { $ref: ref };
    assert.match(describeSchema(doc), /GET game: sin detalle/);
  }
  assert.throws(() => describeSchema({}));
});

test("resume declaraciones adicionales sin revelar rutas ni valores", () => {
  const doc = structuredClone(document);
  doc.paths["/replay/private-name"] = {
    get: {
      responses: {
        200: json({
          properties: {
            isReplay: { example: "private-value" },
            unknown: {},
          },
        }),
      },
    },
  };
  doc.paths["/replay/unresolved"] = { get: { responses: {} } };
  const summary = describeSchema(doc);
  assert.match(summary, /GET adicionales: 2 sin detalle=1/);
  assert.match(summary, /Campos reconocidos adicionales: isReplay$/);
  assert.doesNotMatch(summary, /private|unknown|unresolved/);
});

async function probe({
  authorized = true,
  mismatch,
  status = 200,
  data = JSON.stringify(document),
} = {}) {
  const events = [];
  let checks = 0;
  const result = fetchSchema(
    () => {},
    async (port) => {
      events.push(port);
      return ++checks === mismatch ? "other" : "game";
    },
    (options, callback) => {
      assert.equal(options.hostname, "127.0.0.1");
      assert.equal(options.port, 2999);
      assert.equal(options.method, "GET");
      assert.equal(options.path, "/swagger/v3/openapi.json");
      assert.equal(options.rejectUnauthorized, true);
      assert.equal(options.agent, false);
      const req = new EventEmitter();
      req.destroy = (error) => req.emit("error", error);
      req.end = () => {
        events.push("GET");
        const response = Readable.from([Buffer.from(data)]);
        Object.assign(response, {
          statusCode: status,
          headers: {},
          complete: true,
        });
        callback(response);
      };
      queueMicrotask(() => {
        const socket = Object.assign(new EventEmitter(), {
          authorized,
          localPort: 12345,
          localAddress: "127.0.0.1",
          remotePort: 2999,
          remoteAddress: "127.0.0.1",
        });
        req.emit("socket", socket);
        socket.emit("secureConnect");
      });
      return req;
    },
  );
  return { result, events };
}

test("un GET al esquema tras validar la conexión y nueva comprobación al terminar", async () => {
  const { result, events } = await probe();
  assert.deepEqual(await result, document);
  assert.deepEqual(events, [0, 12345, "GET", 0]);
});
test("sin TLS o con propietario distinto no hay HTTP", async () => {
  for (const failure of [{ authorized: false }, { mismatch: 2 }]) {
    const { result, events } = await probe(failure);
    await assert.rejects(result);
    assert.ok(!events.includes("GET"));
  }
});
test("rechaza redirección, exceso, datos inválidos y cambio de proceso", async () => {
  for (const failure of [
    { status: 302 },
    { data: "X".repeat(2097153) },
    { data: "{" },
    { mismatch: 3 },
  ]) {
    const { result, events } = await probe(failure);
    await assert.rejects(result);
    assert.equal(events.filter((x) => x === "GET").length, 1);
  }
});

test("el propietario debe corresponder al mismo socket local y al mismo proceso", async () => {
  const { sameOwner } = await import("../../desktop/replay-windows.mjs");
  const socket = {
    localAddress: "127.0.0.1",
    localPort: 54321,
    remoteAddress: "127.0.0.1",
    remotePort: 2999,
    authorized: true,
  };
  const controller = new AbortController();
  const run = (patch, check) =>
    sameOwner("10-100", { ...socket, ...patch }, controller.signal, check);
  for (const patch of [
    { localPort: 0 },
    { localPort: 65536 },
    { localAddress: "192.0.2.1" },
    { remoteAddress: "192.0.2.1" },
    { remotePort: 3000 },
    { authorized: false },
    { destroyed: true },
  ])
    assert.equal(await run(patch, () => assert.fail()), false);
  assert.equal(
    await run({}, (port) => {
      assert.equal(port, 54321);
      return "10-100";
    }),
    true,
  );
  assert.equal(await run({}, () => "10-101"), false);
  assert.equal(
    await run({}, () => {
      controller.abort();
      return "10-100";
    }),
    false,
  );
});

test("playback descarta una respuesta que llega mientras comprueba el propietario", async () => {
  const { replayTransport } = await import("../../desktop/replay.mjs");
  const waiting = Promise.withResolvers();
  let writes = 0;
  let rechecked = false;
  const exchange = replayTransport(
    "test",
    () => waiting.promise,
    (_, receive) => {
      const req = new EventEmitter();
      req.end = () => {
        writes++;
      };
      req.destroy = () => {
        req.destroyed = true;
      };
      queueMicrotask(() => {
        const socket = Object.assign(new EventEmitter(), { authorized: true });
        req.emit("socket", socket);
        socket.emit("secureConnect");
        receive(Object.assign(Readable.from(["{}"]), { statusCode: 200 }));
        waiting.resolve(true);
      });
      return req;
    },
  );
  await assert.rejects(
    exchange({ paused: true }, new AbortController().signal, "instance", () => {
      rechecked = true;
    }),
  );
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(writes, 0);
  assert.equal(rechecked, false);
});

test("cancelar la lectura interrumpe la comprobación de propietario antes de enviar", async () => {
  const { replayTransport } = await import("../../desktop/replay.mjs");
  const controller = new AbortController();
  const exchange = replayTransport(
    "test",
    async (_instance, _socket, stop) => {
      controller.abort();
      assert.equal(stop.aborted, true);
      return true;
    },
    () => {
      const req = new EventEmitter();
      req.end = () => assert.fail();
      req.destroy = (error) => req.emit("error", error);
      queueMicrotask(() => {
        const socket = Object.assign(new EventEmitter(), { authorized: true });
        req.emit("socket", socket);
        socket.emit("secureConnect");
      });
      return req;
    },
  );
  await assert.rejects(
    exchange(undefined, controller.signal, "instance", () => assert.fail()),
    { name: "AbortError" },
  );
});

test("una cabecera parcial o informativa durante la verificación cancela ambos transportes", async () => {
  const { replayTransport } = await import("../../desktop/replay.mjs");
  for (const phase of ["schema", "playback"]) {
    for (const event of ["information", "data"]) {
      let writes = 0;
      const send = () => {
        const req = new EventEmitter();
        req.end = () => {
          writes++;
        };
        req.destroy = () => {};
        const socket = Object.assign(new EventEmitter(), {
          authorized: true,
          localPort: 50123,
          remoteAddress: "127.0.0.1",
          localAddress: "127.0.0.1",
          remotePort: 2999,
        });
        queueMicrotask(() => {
          req.emit("socket", socket);
          socket.emit("secureConnect");
          if (event === "data") socket.emit("data", Buffer.from("HTTP/1."));
          else req.emit("information", { statusCode: 103 });
        });
        return req;
      };
      const run =
        phase === "schema"
          ? fetchSchema(
              () => {},
              async () => "game",
              send,
            )
          : replayTransport("root", async () => true, send)(
              undefined,
              new AbortController().signal,
              "game",
              () => {},
            );
      await assert.rejects(run, /anticipada/);
      await new Promise((resolve) => setImmediate(resolve));
      assert.equal(writes, 0);
    }
  }
});
