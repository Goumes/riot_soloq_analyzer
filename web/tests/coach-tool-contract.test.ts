import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import schema from "../../docs/contracts/coach-tool-request.schema.json" with { type: "json" };
import { coachToolRequestSchema } from "../lib/domain/chat.ts";
import { handleChatApi } from "../lib/server/chat-api.ts";
import { HttpCoachBridge } from "../lib/server/chat-bridge.ts";
import { ChatRepository } from "../lib/server/chat-repository.ts";
import { createChatThread, type ChatDependencies } from "../lib/server/chat.ts";
import { Repository } from "../lib/server/repository.ts";
import fixture from "./fixtures/coach-pattern-contract.json" with { type: "json" };
import { seedCoachScenario } from "./helpers/coach-scenario.ts";
import { MemoryR2, SQLiteD1 } from "./helpers/storage.ts";

test("the published callback schema comes from the live validator and accepts the bridge envelope", () => {
  assert.deepEqual(schema, z.toJSONSchema(coachToolRequestSchema));
  const { thread_id, run_id } = fixture.request;
  const legacy = {
    thread_id,
    name: fixture.tool,
    arguments: fixture.cases[0].arguments,
  };
  assert.equal(coachToolRequestSchema.safeParse(legacy).success, false);
  assert.equal(
    coachToolRequestSchema.safeParse({ ...legacy, run_id: "" }).success,
    false,
  );
  const request = { ...legacy, run_id };
  assert.deepEqual(coachToolRequestSchema.parse(request), request);
  assert.equal(
    coachToolRequestSchema.safeParse({ ...request, arguments: [] }).success,
    false,
  );
  assert.equal(
    coachToolRequestSchema.safeParse({ ...request, undocumented: true })
      .success,
    false,
  );
});

test("the web handler honors the Python bridge pattern tool contract", async (t) => {
  const db = new SQLiteD1();
  t.after(() => db.close());
  const bucket = new MemoryR2();
  const repository = new Repository(db.asD1(), bucket.asR2());
  const chats = new ChatRepository(db.asD1(), bucket.asR2());
  await seedCoachScenario(repository, 5);
  const token = "fixture-token-for-coach-contract-12345";
  const appUrl = "http://127.0.0.1:5173";
  const deps: ChatDependencies = {
    repository,
    chats,
    token,
    appUrl,
    bridge: new HttpCoachBridge("http://127.0.0.1:8767", token, async () => {
      assert.fail("The contract test must work without the provider.");
    }),
    keepAlive: () =>
      assert.fail("The contract test must not start a provider turn."),
  };
  const thread = await createChatThread(deps, {});
  const turn = await chats.beginTurn(
    thread,
    {
      content: "En varias partidas se repite el mismo patrón.",
      client_request_id: "pattern-contract-request",
      match_ids: [],
      goal_ids: [],
    },
    {},
  );
  const runId = turn.thread.active_run_id;
  assert.ok(runId);

  const envelope = { thread_id: thread.id, run_id: runId, name: fixture.tool };
  const call = (body: string) =>
    handleChatApi(
      new Request(`${appUrl}/api/coach/tools`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body,
      }),
      ["coach", "tools"],
      deps,
    );

  for (const example of fixture.cases) {
    await t.test(example.name, async () => {
      const result = call(
        JSON.stringify({ ...envelope, arguments: example.arguments }),
      );
      if (example.expectedExamples === null) {
        await assert.rejects(result, { status: 400 });
        return;
      }

      const response = await result;
      assert.equal(response.status, 200);
      const { result: patternResult } = (await response.json()) as {
        result: { pattern: string; sample_size: number; examples: unknown[] };
      };
      assert.equal(patternResult.pattern, example.arguments.pattern);
      assert.equal(patternResult.sample_size, example.expectedExamples);
      assert.equal(patternResult.examples.length, example.expectedExamples);
    });
  }

  await t.test(
    "an integral JSON number with a decimal point stays valid",
    async () => {
      const fields = JSON.stringify(envelope).slice(0, -1);
      const response = await call(
        `${fields},"arguments":${fixture.integralDecimalArguments}}`,
      );
      assert.equal(response.status, 200);
      const { result } = (await response.json()) as {
        result: { sample_size: number };
      };
      assert.equal(result.sample_size, 1);
    },
  );
});
