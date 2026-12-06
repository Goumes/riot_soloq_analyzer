import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const web = resolve(process.argv[2] ?? "web");
const { Miniflare } = await import(
  pathToFileURL(join(web, "node_modules/miniflare/dist/src/index.js"))
);
const config = JSON.parse(
  await readFile(join(web, "dist/server/wrangler.json"), "utf8"),
);
const token = crypto.randomUUID();
const stamp = "2026-12-05T00:00:00.000Z";
let outbound = 0;
const app = new Miniflare({
  name: "soloq-callback-validation",
  modules: true,
  scriptPath: join(web, "dist/server", config.main),
  modulesRoot: join(web, "dist/server"),
  modulesRules: config.rules.map(({ type, globs }) => ({
    type,
    include: globs,
  })),
  compatibilityDate: config.compatibility_date,
  compatibilityFlags: config.compatibility_flags,
  bindings: {
    SOLOQ_LOCAL_DEV: "1",
    SOLOQ_COACH_BRIDGE_TOKEN: token,
    RIOT_API_KEY: "",
  },
  d1Databases: { DB: "synthetic-callbacks" },
  assets: {
    workerName: "soloq-callback-validation",
    binding: config.assets.binding,
    directory: join(web, "dist/server", config.assets.directory),
    routerConfig: {
      has_user_worker: true,
      invoke_user_worker_ahead_of_assets: true,
    },
  },
  outboundService(request) {
    outbound += 1;
    throw new Error("Unexpected outbound request: " + request.url);
  },
});
const statuses = [];
async function request(
  path,
  body,
  expected,
  auth = token,
  profile = "default",
) {
  const headers = {
    "content-type": "application/json",
    "x-soloq-profile": profile,
  };
  if (auth) headers.authorization = "Bearer " + auth;
  const response = await app.dispatchFetch(
    "http://127.0.0.1:5186/api/coach/" + path,
    {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    },
  );
  assert.equal(response.status, expected, path);
  assert.match(response.headers.get("cache-control"), /no-store/);
  const payload = await response.text();
  assert.ok(!payload.includes(token));
  statuses.push(response.status);
  return JSON.parse(payload);
}

try {
  const db = await app.getD1Database("DB");
  for (const filename of (await readdir(join(web, "drizzle")))
    .filter((file) => /^\d.*\.sql$/.test(file))
    .sort()) {
    const migration = await readFile(join(web, "drizzle", filename), "utf8");
    for (const query of migration
      .split("--> statement-breakpoint")
      .map((value) => value.trim())
      .filter(Boolean))
      await db.prepare(query).run();
  }

  async function seed(profile, owner, run, active = true) {
    if (profile !== "default")
      await db
        .prepare(
          "INSERT INTO profiles(id,label,created_at,owner_id) VALUES(?,?,?,?)",
        )
        .bind(profile, profile, stamp, owner)
        .run();
    const thread = {
      id: "shared-thread",
      title: profile,
      model: null,
      effort: null,
      match_ids: [],
      goal_ids: [],
      created_at: stamp,
      updated_at: stamp,
    };
    const user = {
      id: "message-user",
      thread_id: thread.id,
      role: "user",
      status: "completed",
      content: "Pregunta sintética",
      run_id: run,
      created_at: stamp,
      updated_at: stamp,
    };
    const assistant = {
      ...user,
      id: "message-assistant",
      role: "assistant",
      status: active ? "pending" : "completed",
      content: active ? "" : "Histórico",
    };
    await db
      .prepare(
        "INSERT INTO chat_threads(profile_id,id,payload,active_run_id,lease_until,created_at,updated_at) VALUES(?,?,?,?,?,?,?)",
      )
      .bind(
        profile,
        thread.id,
        JSON.stringify(thread),
        active ? run : null,
        active ? Date.now() + 300000 : 0,
        stamp,
        stamp,
      )
      .run();
    for (const message of [user, assistant])
      await db
        .prepare(
          "INSERT INTO chat_messages(profile_id,id,thread_id,role,request_id,run_id,payload,created_at) VALUES(?,?,?,?,?,?,?,?)",
        )
        .bind(
          profile,
          message.id,
          thread.id,
          message.role,
          "synthetic-request",
          run,
          JSON.stringify(message),
          stamp,
        )
        .run();
  }

  await seed("default", "local", "run-default");
  await seed("local-second", "local", "run-second");
  await seed("foreign-profile", "other-owner", "run-foreign");
  const tool = {
    thread_id: "shared-thread",
    run_id: "run-second",
    name: "list_matches",
    arguments: { limit: 1 },
  };
  const complete = {
    thread_id: "shared-thread",
    status: "completed",
    text: "Resultado aceptado",
    provider_thread_id: "provider-one",
  };
  await request("tools", tool, 401, "");
  await request("runs/run-second/complete", complete, 401, "invalid-token");
  await request("tools", { ...tool, run_id: undefined }, 400);
  await request("tools", { ...tool, run_id: "" }, 400);
  await request("tools", { ...tool, thread_id: "wrong-thread" }, 404);
  await request("tools", { ...tool, run_id: "run-foreign" }, 404);
  await request(
    "runs/run-second/complete",
    { ...complete, thread_id: "wrong-thread" },
    404,
  );
  await request("runs/wrong-run/complete", complete, 404);
  await request("tools", tool, 200);
  const endings = [
    complete,
    {
      ...complete,
      status: "failed",
      text: "Otro resultado",
      provider_thread_id: "provider-two",
    },
  ];
  const concurrent = await Promise.all(
    endings.map((value) => request("runs/run-second/complete", value, 200)),
  );
  const winner = endings.find((value) => value.status === concurrent[0].status);
  assert.ok(winner);
  assert.deepEqual(concurrent[0], concurrent[1]);
  assert.deepEqual(
    await request("runs/run-second/complete", complete, 200),
    concurrent[0],
  );
  await request("tools", tool, 409);
  const rows = (
    await db
      .prepare(
        "SELECT t.profile_id,t.active_run_id,t.payload AS thread,m.payload AS message FROM chat_threads t JOIN chat_messages m ON t.profile_id=m.profile_id AND t.id=m.thread_id WHERE m.role='assistant' ORDER BY t.profile_id",
      )
      .all()
  ).results;
  const chosen = rows.find((row) => row.profile_id === "local-second");
  assert.equal(chosen.active_run_id, null);
  const message = JSON.parse(chosen.message);
  assert.equal(message.status, winner.status);
  assert.equal(message.content, winner.text);
  assert.equal(
    JSON.parse(chosen.thread).provider_thread_id,
    winner.provider_thread_id,
  );
  for (const unrelated of rows.filter((row) => row !== chosen)) {
    assert.equal(JSON.parse(unrelated.message).status, "pending");
    assert.ok(unrelated.active_run_id);
  }
  await seed("local-imported", "local", "run-default", false);
  await request("runs/run-default/complete", complete, 409);
  assert.equal(
    (
      await db
        .prepare(
          "SELECT active_run_id FROM chat_threads WHERE profile_id='default'",
        )
        .first()
    ).active_run_id,
    "run-default",
  );
  assert.equal(outbound, 0);
  console.log(
    JSON.stringify({
      cases: statuses.length,
      http: statuses,
      terminal: winner.status,
      untouchedProfiles: 2,
      ambiguityRejected: true,
    }),
  );
} finally {
  await app.dispose();
}
