import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { request as httpRequest } from "node:http";
import { setTimeout as wait } from "node:timers/promises";
import { arch, platform, release, tmpdir } from "node:os";
import { trackDatabase } from "./instrument.mjs";
import { withLocalService } from "../../desktop/local-service.mjs";
import { defaultContext } from "../../web/lib/domain/importer.ts";
import { normalizeRiotMatch } from "../../web/lib/domain/riot-normalizer.ts";
import fixture from "../../web/tests/fixtures/riot-parity.json" with { type: "json" };

const client = globalThis.fetch;
const measurements = [];
const route = "backup/segmented";
const token = randomBytes(32).toString("hex");
const player = {
  riot_id: "BackupRoundtrip#TEST",
  puuid: fixture.puuid,
  platform: "euw1",
  regional_routing: "europe",
};
const context = defaultContext(player);
context.active_goals = [{ id: "lane", status: "active", focus: "Revisar la línea" }];
const timestamp = "2026-10-29T12:00:00.000Z";
const matchId = (index) => `EUW1_${7000000 + index}`;
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

async function visit(directory, check) {
  await mkdir(directory);
  return withLocalService(directory, token, async (entry, db) => {
    const sql = trackDatabase(db);
    async function request(path, { payload, type = "application/json", status = 200, profile, headers } = {}) {
      const body = payload === undefined ? undefined
        : type === "application/json" ? JSON.stringify(payload) : payload;
      const before = sql();
      const start = performance.now();
      const response = await client(new URL("api/" + path, entry), {
        headers: {
          "X-SoloQ-Desktop-Session": token,
          ...(profile && { "X-SoloQ-Profile": profile }),
          ...(body && { Origin: entry.origin, "Content-Type": type }),
          ...headers,
        },
        ...(body && { method: "POST", body }),
        signal: AbortSignal.timeout(90_000),
      });
      const bytes = Buffer.from(await response.arrayBuffer());
      const after = sql();
      if (path === route || path === "export") measurements.push({
        path, method: body ? "POST" : "GET",
        status: response.status, ms: performance.now() - start,
        inputBytes: body ? Buffer.byteLength(body) : 0,
        outputBytes: bytes.length,
        prepared: after.prepared - before.prepared,
        batches: after.batches - before.batches,
        batchStatements: after.batchStatements - before.batchStatements,
      });
      assert.equal(response.status, status, bytes.subarray(0, 500).toString());
      return response.headers.get("content-type") === "application/x-ndjson"
        ? bytes
        : JSON.parse(bytes.toString());
    }
    await check(request, db, entry, directory);
    assert.deepEqual(await readdir(join(directory, "backup-staging")), []);
  });
}

const root = await mkdtemp(join(tmpdir(), "soloq-segmented-"));
try {
  const timelineFor = (index) => normalizeRiotMatch(
    { ...fixture.raw_match, metadata: { ...fixture.raw_match.metadata, matchId: matchId(index) } },
    { ...fixture.raw_timeline, metadata: { ...fixture.raw_timeline.metadata, matchId: matchId(index) } },
    player,
  );
  const firstTimeline = await timelineFor(0);
  const marker = await normalizeRiotMatch(fixture.raw_match, null, player);
  const doc = (matches, extra = {}) => ({
    schema_version: 3, export_kind: "full_analysis", player, matches, ...extra,
  });
  const expectedMatches = 1501;
  const lastTimeline = await timelineFor(expectedMatches - 1);
  let backup;
  await visit(join(root, "origin"), async (request, db) => {
    for (let offset = 0; offset < expectedMatches; offset += 250) {
      const matches = Array.from({ length: Math.min(250, expectedMatches - offset) }, (_, index) => {
        const n = offset + index;
        return {
          ...(n === 0 ? firstTimeline : n === expectedMatches - 1 ? lastTimeline : marker),
          match_id: matchId(n),
          game_start_timestamp: 1793300000000 + n * 3_600_000,
        };
      });
      await request("import", { payload: doc(matches) });
    }
    const matchIds = [matchId(0), matchId(expectedMatches - 1)];
    const snapshot = {
      id: "context-1", thread_id: "thread-1", run_id: "run-1", created_at: timestamp,
      data: { schema_version: 3, evidence: ["synthetic"] },
    };
    await request("import", { payload: doc([], {
      coaching_context: context,
      rank_history: [{
        observed_at: timestamp, queueType: "RANKED_SOLO_5x5",
        tier: "GOLD", rank: "I", leaguePoints: 0,
      }],
      web_annotations: [{
        id: "note-1", kind: "reflection", body: "Revisar la transición.",
        match_id: matchIds[0], event_id: firstTimeline.timeline.events[0].event_id,
        goal_id: "lane", timestamp_seconds: 10,
        exercise_applied: null, vod_url: null, vod_offset_seconds: 0,
        created_at: timestamp, updated_at: timestamp,
      }],
      web_sessions: [{
        id: "session-1", title: "Ensayo", body: "Revisar el paso a juego medio",
        match_ids: matchIds, goal_ids: ["lane"], created_at: timestamp,
      }],
      web_coaching: {
        version: 1,
        threads: [{
          id: "thread-1", title: "Comparar los dos bloques", model: null, effort: null,
          match_ids: matchIds, goal_ids: ["lane"],
          created_at: timestamp, updated_at: timestamp,
        }],
        messages: [{
          id: "message-1", thread_id: "thread-1", role: "assistant", content: "Respuesta sintética",
          status: "completed", created_at: timestamp, updated_at: timestamp,
          run_id: "run-1", context_snapshot_id: snapshot.id,
        }],
        proposals: [],
        snapshots: [snapshot],
      },
      web_workspace: { "coach.chatDraft": "¿Cuándo retrocedo?" },
    }) });
    await db.prepare(`UPDATE chat_threads SET payload=json_set(payload,'$.provider_thread_id','provider-session-fixture')
      WHERE id='thread-1'`).run();
    await db.prepare(`UPDATE chat_messages SET payload=json_set(payload,'$.status','streaming')
      WHERE id='message-1'`).run();
    await request("export", { status: 413 });
    backup = await request(route);
    assert.doesNotMatch(backup.toString("utf8"), /provider-session-fixture/);
    assert.match(backup.toString("utf8"), /"status":"interrupted"/);
  });

  await visit(join(root, "target"), async (request, db, entry, directory) => {
    const type = "application/x-ndjson";
    const count = () => db.prepare("SELECT count(*) FROM matches").first("count(*)");
    const rows = backup.toString("utf8").trimEnd().split("\n");
    const manifest = JSON.parse(rows[0]);
    const firstLine = Buffer.from(rows[0] + "\n");
    const id = sha256(rows[0]);
    const progressPath = route + "?resume=" + id;
    const staging = join(directory, "backup-staging");
    const disconnected = httpRequest(new URL("api/" + route, entry), {
      method: "POST",
      headers: {
        "X-SoloQ-Desktop-Session": token,
        Origin: entry.origin,
        "Content-Type": type,
        "Content-Length": backup.length,
        "X-SoloQ-Backup-Id": id,
      },
    });
    disconnected.on("error", (error) => {
      if (error.code !== "ECONNRESET") throw error;
    });
    try {
      disconnected.write(rows.slice(0, 3).join("\n") + "\n");
      let saved = 0;
      for (let i = 0; i < 200 && saved < 2; i++) {
        const [session] = await readdir(staging);
        if (session) {
          const files = await readdir(join(staging, session));
          saved = files.filter((name) => /^\d+$/.test(name)).length;
        }
        if (saved < 2) await wait(10);
      }
      assert.equal(saved, 2);
      const concurrent = await request(route, { type, payload: "{}", status: 409 });
      assert.match(concurrent.error, /en curso/);
    } finally {
      disconnected.destroy();
    }
    let checkpoint;
    for (let i = 0; i < 200 && !checkpoint?.segments; i++) {
      checkpoint = await request(progressPath);
      if (!checkpoint.segments) await wait(10);
    }
    assert.equal(checkpoint.segments, 2);
    assert.equal(checkpoint.bytes, Buffer.byteLength(rows.slice(0, 3).join("\n") + "\n"));
    assert.equal(await count(), 0);
    const bad = backup.subarray(0, backup.length - 4);
    await request(route, { type, payload: bad, status: 400 });
    assert.equal(await count(), 0);
    const corrupt = Buffer.from(backup);
    corrupt[firstLine.length + 8] ^= 1;
    const rejected = await request(route, { type, payload: corrupt, status: 400 });
    assert.match(rejected.error, /huella/);
    assert.equal(await count(), 0);

    const unrelated = await request("profiles", { payload: {
      label: "Perfil ajeno",
      role: "BOTTOM",
      document: { ...doc([]), player: { ...player, riot_id: "Other#TEST", puuid: "different-player" } },
    }, status: 201 });
    assert.deepEqual(await request(progressPath, { profile: unrelated.id }), { segments: 0, bytes: 0 });
    const foreign = await request(route, { type, payload: backup, profile: unrelated.id, status: 400 });
    assert.match(foreign.error, /otro perfil/);
    assert.equal(await count(), 0);

    const invalid = JSON.parse(rows.at(-1));
    invalid.records[0].threads[0].match_ids.push("EUW1_9999");
    rows[rows.length - 1] = JSON.stringify(invalid);
    manifest.segments[manifest.segments.length - 1].bytes = Buffer.byteLength(rows.at(-1));
    manifest.segments[manifest.segments.length - 1].sha256 = sha256(rows.at(-1));
    rows[0] = JSON.stringify(manifest);
    const lateFailure = await request(route, { type, payload: rows.join("\n") + "\n", status: 400 });
    assert.match(lateFailure.error, /inexistentes/);
    assert.equal(await count(), 0);
    assert.equal(await db.prepare("SELECT count(*) FROM annotations").first("count(*)"), 0);

    const result = await request(route, {
      type,
      payload: Buffer.concat([firstLine, backup.subarray(checkpoint.bytes)]),
      headers: { "X-SoloQ-Backup-Id": id, "X-SoloQ-Backup-From": String(checkpoint.segments) },
    });
    assert.equal(result.imported, expectedMatches);
    assert.deepEqual(await request(progressPath), { segments: 0, bytes: 0 });
    const repeat = await request(route, { type, payload: backup });
    assert.equal(repeat.imported, 0);
    assert.equal(await count(), expectedMatches);
    const restored = await request(route);
    assert.equal(sha256(restored), sha256(backup));
  });
  console.log(JSON.stringify({
    sha: process.env.GITHUB_SHA ?? null,
    platform: platform(), architecture: arch(), os: release(), node: process.version,
    matches: expectedMatches, bytes: backup.length, sha256: sha256(backup),
    maxRssKiB: process.resourceUsage().maxRSS,
    maxRssScope: "isolated Node service and its loopback fixture client across the entire scenario",
    measurements,
  }, null, 2));
} finally {
  await rm(root, { force: true, recursive: true });
}
