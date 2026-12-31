import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectionCheck } from "../../desktop/replay-connection.mjs";
import { withLocalService } from "../../desktop/local-service.mjs";
import { syntheticDocument } from "../desktop-dashboard/worker.mjs";

const controller = new AbortController();
const gate = Promise.withResolvers();
const check = connectionCheck(async () => gate.promise);
const first = check(controller.signal);
assert.equal(await check(controller.signal), "unavailable");
controller.abort();
gate.resolve({ stdout: "tls" });
assert.equal(await first, "unavailable");
for (const stdout of [
  "tls",
  "owner",
  "certificate",
  "process",
  "connection",
  "elevated",
  "private",
]) {
  const mock = connectionCheck(async () => ({ stdout: stdout + "\r\n" }));
  assert.equal(
    await mock(new AbortController().signal),
    stdout === "private" ? "unavailable" : stdout,
  );
}

// Exercise the production HTTP adapter and compiled worker with disposable SQLite.
const directory = await mkdtemp(join(tmpdir(), "soloq-review-"));
const session = randomBytes(32).toString("hex");
const match = "EUW1_9000001";
const document = await syntheticDocument([match]);
const client = globalThis.fetch;
const route = "replay-check/" + match;
const link = { action: "link" };
async function local(visit, checkReplay) {
  return withLocalService(
    directory,
    session,
    async (entry) => {
      async function api(
        path,
        body,
        status = 200,
        method = body ? "POST" : "GET",
        profile = "default",
        type = "application/json",
      ) {
        const response = await client(new URL("api/" + path, entry), {
          method,
          headers: {
            "X-SoloQ-Desktop-Session": session,
            "X-SoloQ-Profile": profile,
            Origin: entry.origin,
            ...(body && { "Content-Type": type }),
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(10000),
        });
        const result = await response.json();
        assert.equal(
          response.status,
          status,
          method + " " + path + " " + (result?.error ?? ""),
        );
        return result;
      }
      await visit(api);
    },
    { checkReplay },
  );
}
try {
  await local(async (api) => {
    await api("import", document);
    assert.equal((await api("bootstrap")).settings.replay_control, undefined);
    await api(route, link, 404);
  });
  let calls = 0;
  await local(
    async (api) => {
      const { settings } = await api("bootstrap");
      assert.equal(settings.replay_check, true);
      assert.equal(settings.replay_control, undefined);
      await api("replay/" + match, link, 404);
      await api(route, { port: 2999 }, 400);
      await api("replay-check/EUW1_9000002", {}, 409);
      const second = JSON.parse(
        JSON.stringify(document)
          .replaceAll(document.player.puuid, "synthetic-second-account")
          .replaceAll(document.player.riot_id, "Other#TEST"),
      );
      const other = await api(
        "profiles",
        { label: "Otro", role: "MIDDLE", document: second },
        201,
      );
      await api(route, {}, 409, "POST", other.id);
      await api(route, {}, 409, "POST", "");
      assert.equal(calls, 0);
      assert.deepEqual(await api(route, {}), { status: "tls" });
      assert.deepEqual(await api(route, {}), { status: "unavailable" });
      await api("replay/" + match, link, 404);
      assert.equal(calls, 2);
    },
    async () => (++calls === 1 ? "tls" : "private data"),
  );
  await local(async (api) => {
    assert.equal((await api("bootstrap")).settings.replay_check, undefined);
    await api(route, {}, 404);
  });
  console.log("OK · diagnóstico aislado del control");
} finally {
  await rm(directory, { recursive: true, force: true });
}
