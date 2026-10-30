import assert from "node:assert/strict";
import test from "node:test";
import {
  officialLoginUrl,
  readCoachStream,
  type CoachStreamEvent,
} from "../lib/client/coach.ts";

function stream(chunks: Uint8Array[]) {
  return new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(chunk);
        controller.close();
      },
    }),
    { headers: { "Content-Type": "application/x-ndjson" } },
  );
}

test("coach stream preserves split UTF-8 and dispatches final event without a newline", async () => {
  const encoder = new TextEncoder();
  const source = encoder.encode(
    JSON.stringify({ type: "delta", text: "Decisión → práctica 🎯" }) +
      "\r\n\n" +
      JSON.stringify({
        type: "error",
        message: "Límite alcanzado",
        code: "quota",
      }),
  );
  const events: CoachStreamEvent[] = [];
  // Byte-sized chunks split every multibyte character and every NDJSON boundary.
  await readCoachStream(
    stream(Array.from(source, (byte) => Uint8Array.of(byte))),
    (event) => events.push(event),
  );
  assert.deepEqual(events, [
    { type: "delta", text: "Decisión → práctica 🎯" },
    { type: "error", message: "Límite alcanzado", code: "quota" },
  ]);
});

test("coach stream keeps received text and reports an unexpected disconnect", async () => {
  const events: CoachStreamEvent[] = [];
  await assert.rejects(
    readCoachStream(
      stream([
        new TextEncoder().encode('{"type":"delta","text":"Avance parcial"}\n'),
      ]),
      (event) => events.push(event),
    ),
    /interrumpió la conexión/,
  );
  assert.equal(events.length, 1);
  assert.equal(events[0].type, "delta");
});

test("a completed stream stops reading instead of waiting on a lingering connection", async () => {
  let cancelled = false;
  const response = new Response(
    new ReadableStream({
      start(controller) {
        controller.enqueue(
          new TextEncoder().encode(
            '{"type":"error","message":"Sesión caducada"}\n',
          ),
        );
      },
      cancel() {
        cancelled = true;
      },
    }),
  );
  await readCoachStream(response, () => {});
  assert.equal(cancelled, true);
});

test("HTTP failures surface the actionable server message before reading a stream", async () => {
  await assert.rejects(
    readCoachStream(
      Response.json({ error: "Conecta tu cuenta de ChatGPT" }, { status: 401 }),
      () => assert.fail("No event is expected"),
    ),
    /Conecta tu cuenta/,
  );
});

test("login links accept official HTTPS hosts and reject deceptive or executable URLs", () => {
  assert.equal(
    officialLoginUrl("https://auth.openai.com/device"),
    "https://auth.openai.com/device",
  );
  assert.equal(
    officialLoginUrl("https://chatgpt.com/auth/login"),
    "https://chatgpt.com/auth/login",
  );
  for (const url of [
    "javascript:alert(1)",
    "http://auth.openai.com/device",
    "https://openai.com.attacker.test/login",
    "https://attacker.test/openai.com",
    "/login",
  ])
    assert.equal(officialLoginUrl(url), null);
});
