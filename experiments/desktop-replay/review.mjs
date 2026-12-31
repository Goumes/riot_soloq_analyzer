import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { withLocalService } from "../../desktop/local-service.mjs";
import { replayRuntime } from "../../desktop/replay.mjs";
import { syntheticDocument } from "../desktop-dashboard/worker.mjs";

// Exercise the production HTTP adapter and compiled worker with disposable SQLite.
const directory = await mkdtemp(join(tmpdir(), "soloq-review-"));
const session = randomBytes(32).toString("hex");
const match = "EUW1_9000001";
const document = await syntheticDocument([match]);
const client = globalThis.fetch;
const route = "replay/" + match;
const link = { action: "link" };
async function local(visit, replay) {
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
    { replay },
  );
}
try {
  await local(async (api) => {
    await api("import", document);
    assert.equal((await api("bootstrap")).settings.replay_control, undefined);
    await api(route, link, 404);
    const note = await api(
      "annotations",
      { match_id: match, body: "Prueba", timestamp_seconds: 0 },
      201,
    );
    await api(
      "annotations/" + note.id,
      {},
      415,
      "DELETE",
      "default",
      "text/plain",
    );
    assert.equal((await api("annotations")).length, 1);
    await api("annotations/" + note.id, undefined, 200, "DELETE");
    const general = await api(
      "annotations",
      { match_id: match, body: "Nota general" },
      201,
    );
    await api("annotations/" + general.id, {}, 200, "DELETE");
    assert.equal((await api("annotations")).length, 0);
  });
  const proof = {
    downloadedReplay: true,
    liveGame: false,
    liveSpectator: false,
    compatible: true,
    instance: "synthetic",
    match,
  };
  let clock = { time: 0, speed: 1, paused: false };
  const calls = [];
  const runtime = replayRuntime(
    () => proof,
    (change) => {
      calls.push(change);
      clock = { ...clock, ...change };
      return clock;
    },
  );
  let active;
  await local(async (api) => {
    assert.equal((await api("bootstrap")).settings.replay_control, true);
    assert.equal((await api("annotations")).length, 0);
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
    await api(route, link, 409, "POST", other.id);
    await api(route, link, 409, "POST", "");
    assert.equal(calls.length, 0);
    active = (await api(route, link)).link;
    const run = (action, options = {}, status = 200) =>
      api(route, { action, link: active, ...options }, status);
    assert.equal((await run("pause")).playback.paused, true);
    assert.equal((await run("seek", { time: 754 })).playback.time, 754);
    assert.equal((await run("resume")).playback.paused, false);
    await api("profiles/selection", { id: other.id });
    await run("read", {}, 409);
    await api(route, { action: "resume", link: active }, 409, "POST", other.id);
    await api("profiles/selection", { id: "default" });
    await run("read", {}, 409);
    assert.deepEqual(calls, [
      undefined,
      { paused: true },
      { time: 754 },
      { paused: false },
    ]);
    proof.liveSpectator = true;
    await api(route, link, 409);
    assert.equal(calls.length, 4);
    proof.liveSpectator = false;
    proof.match = null;
    const pending = await api(route, link);
    assert.equal(pending.source, "pending");
    active = pending.link;
    assert.equal((await run("confirm")).source, "manual");
    assert.equal(await run("close"), null);
    await run("read", {}, 409);
    active = (await api(route, link)).link;
  }, runtime);
  await assert.rejects(
    runtime.execute(
      {
        profile: "default",
        match,
        duration: document.matches[0].game_duration_seconds,
      },
      { link: active, action: "read" },
      new AbortController().signal,
    ),
  );
  await local(async (api) => {
    assert.equal((await api("bootstrap")).settings.replay_control, undefined);
    await api(route, link, 404);
  });
  console.log(
    "OK · borrado, reloj, confirmación, perfiles, modo y cierre local",
  );
} finally {
  await rm(directory, { recursive: true, force: true });
}
