import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { cpus, release, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { withLocalService } from "../../desktop/local-service.mjs";
import { MAX_BACKUP_FILE_BYTES, MAX_BACKUP_MATCHES, MAX_BACKUP_STATEMENTS } from "../../web/lib/domain/backup-limits.ts";
import { defaultContext } from "../../web/lib/domain/importer.ts";
import { normalizeRiotMatch } from "../../web/lib/domain/riot-normalizer.ts";
import fixture from "../../web/tests/fixtures/riot-parity.json" with { type: "json" };

const cases = {
  count: ["seed", "export", "restore", "append", "reject-export", "reject-import", "correct"],
  bytes: ["seed", "reject-export"],
  statements: ["seed", "reject-export", "reject-import"],
};
const player = {
  riot_id: "BackupBudget#TEST",
  puuid: fixture.puuid,
  platform: "euw1",
  regional_routing: "europe",
};
const observedAt = "2026-10-29T12:00:00.000Z";
const matchId = (index) => `EUW1_${7000000 + index}`;
const context = defaultContext(player);
context.active_goals = [{ id: "lane", status: "active", focus: "Revisar la línea" }];
const client = globalThis.fetch;

function document(matches, extra) {
  return { schema_version: 3, export_kind: "full_analysis", player, matches, ...extra };
}

function note(index) {
  return {
    id: `note-${index}`, kind: "reflection", body: "Revisar la transición.",
    match_id: matchId(0), event_id: null, goal_id: "lane", timestamp_seconds: 10,
    exercise_applied: null, vod_url: null, vod_offset_seconds: 0,
    created_at: observedAt, updated_at: observedAt,
  };
}

function trackDatabase(db) {
  const calls = { prepared: 0, batches: 0, batchStatements: 0, largestBatch: 0 };
  const prepare = db.prepare.bind(db);
  const batch = db.batch.bind(db);
  db.prepare = (sql) => {
    calls.prepared++;
    return prepare(sql);
  };
  db.batch = (statements) => {
    calls.batches++;
    calls.batchStatements += statements.length;
    calls.largestBatch = Math.max(calls.largestBatch, statements.length);
    return batch(statements);
  };
  return () => ({ ...calls });
}

async function inventory(db) {
  return (await db.prepare(`
    WITH live_keys AS (
      SELECT payload_key AS key FROM matches
      UNION SELECT payload_key FROM chat_snapshots
      UNION SELECT value FROM chat_snapshots, json_each(source_batches)
    )
    SELECT
      (SELECT count(*) FROM matches) AS matches,
      (SELECT count(*) FROM annotations) AS annotations,
      count(DISTINCT p.key) AS payloads,
      count(DISTINCT CASE WHEN l.key IS NOT NULL THEN p.key END) AS livePayloads,
      count(*) AS payloadParts,
      coalesce(sum(length(p.bytes)), 0) AS payloadBytes,
      coalesce(sum(CASE WHEN l.key IS NOT NULL THEN length(p.bytes) END), 0) AS livePayloadBytes
    FROM payload_parts p LEFT JOIN live_keys l ON l.key = p.key
  `).first());
}

async function measurePhase(name, phase, directory) {
  const token = randomBytes(32).toString("hex");
  const raw = await normalizeRiotMatch(fixture.raw_match, null, player);
  const matches = (count, offset = 0) => Array.from({ length: count }, (_, index) => ({
    ...raw,
    match_id: matchId(offset + index),
    game_start_timestamp: 1793300000000 + (index + offset) * 3_600_000,
  }));
  const notes = (count, offset = 0) => Array.from({ length: count }, (_, index) => note(offset + index));
  const backupPath = join(dirname(directory), "compact-backup.json");
  const result = await withLocalService(directory, token, async (entry, db) => {
    const before = await inventory(db);
    const sql = trackDatabase(db);
    const calls = [];
    async function request(path, input, status = 200, message) {
      const body = input === undefined ? undefined : JSON.stringify(input);
      const start = performance.now();
      const response = await client(new URL("api/" + path, entry), {
        headers: {
          "X-SoloQ-Desktop-Session": token,
          ...(body && { Origin: entry.origin, "Content-Type": "application/json" }),
        },
        ...(body && { method: "POST", body }),
        signal: AbortSignal.timeout(90_000),
      });
      const bytes = Buffer.from(await response.arrayBuffer());
      calls.push({
        path, status: response.status, ms: performance.now() - start,
        inputBytes: body ? Buffer.byteLength(body) : 0, outputBytes: bytes.length,
        ...(body && { inputSha256: createHash("sha256").update(body).digest("hex") }),
      });
      assert.equal(response.status, status, bytes.subarray(0, 500).toString());
      const value = JSON.parse(bytes.toString());
      if (message) assert.match(value.error, message);
      return value;
    }

    if (phase === "seed" && name === "count") {
      const batchSize = 250;
      for (let offset = 0; offset < MAX_BACKUP_MATCHES; offset += batchSize) {
        const count = Math.min(batchSize, MAX_BACKUP_MATCHES - offset);
        await request("import", document(matches(count, offset), { coaching_context: context }));
      }
      await request("import", document([], {
        web_annotations: [note(0), { ...note(1), match_id: matchId(MAX_BACKUP_MATCHES - 1) }],
        rank_history: [{ observed_at: observedAt, queueType: "RANKED_SOLO_5x5", tier: "GOLD", rank: "I", leaguePoints: 0 }],
      }));
    } else if (phase === "seed" && name === "bytes") {
      const [match] = matches(1);
      const diagnostic = "é".repeat(MAX_BACKUP_FILE_BYTES / 2 + 32768);
      await request("import", document([{ ...match, diagnostic }], { coaching_context: context }));
    } else if (phase === "seed") {
      await request("import", document(matches(1), { coaching_context: context }));
      const half = MAX_BACKUP_STATEMENTS / 2;
      for (const [amount, offset] of [[half, 0], [half + 1, half]]) {
        await request("import", document([], { web_annotations: notes(amount, offset) }));
      }
    } else if (phase === "append") {
      await request("import", document(matches(1, MAX_BACKUP_MATCHES)));
    } else if (phase === "export") {
      const { generated_at, ...portable } = await request("export");
      assert.equal(portable.matches.length, MAX_BACKUP_MATCHES);
      assert.equal(portable.web_annotations.length, 2);
      assert.equal(portable.rank_history[0].leaguePoints, 0);
      const serialized = JSON.stringify(portable);
      calls.at(-1).portableSha256 = createHash("sha256").update(serialized).digest("hex");
      await writeFile(backupPath, serialized, { flag: "wx" });
    } else if (phase === "restore") {
      const expected = await readFile(backupPath, "utf8");
      const imported = await request("import", JSON.parse(expected));
      assert.equal(imported.imported, MAX_BACKUP_MATCHES);
    } else if (phase === "correct") {
      const [match] = matches(1);
      await request("import", document([{ ...match, cs_per_min: match.cs_per_min + 0.125 }]));
    } else if (phase === "reject-export") {
      const patterns = { count: /1500 partidas/, bytes: /25 MiB/, statements: /registros restaurables/ };
      await request("export", undefined, 413, patterns[name]);
    } else if (name === "count") {
      await request("import", document(matches(MAX_BACKUP_MATCHES + 1)), 400, /1500 partidas/);
    } else {
      await request("import", document([], { web_annotations: notes(MAX_BACKUP_STATEMENTS + 1) }), 400, /demasiados registros/);
    }

    const usage = process.resourceUsage();
    const operations = sql();
    const after = await inventory(db);
    if (phase.startsWith("reject-")) assert.deepEqual(after, before);
    if (phase === "restore") {
      assert.equal(after.matches, MAX_BACKUP_MATCHES);
      assert.equal(after.annotations, 2);
    }
    if (phase === "correct") {
      assert.equal(after.matches, before.matches);
      assert.equal(after.livePayloads, before.livePayloads);
      assert.equal(after.payloads, before.payloads + 1);
    }
    return { calls, operations, before, after, maxRssKiB: usage.maxRSS };
  });
  return { ...result, sqliteBytes: (await stat(join(directory, "profile.sqlite"))).size };
}

const [name, phase, directory] = process.argv.slice(2);
if (name) {
  assert(cases[name]?.includes(phase) && directory);
  console.log(JSON.stringify(await measurePhase(name, phase, directory)));
} else {
  const root = await mkdtemp(join(tmpdir(), "soloq-v3-measure-"));
  const file = fileURLToPath(import.meta.url);
  try {
    const measurements = {};
    for (const [scenario, phases] of Object.entries(cases)) {
      const state = join(root, scenario);
      await mkdir(state);
      measurements[scenario] = {};
      for (const mode of phases) {
        const profile = mode === "restore" ? join(root, "restored") : state;
        if (mode === "restore") await mkdir(profile);
        const output = execFileSync(process.execPath, ["--experimental-transform-types", file, scenario, mode, profile], {
          encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], timeout: 180_000,
        });
        measurements[scenario][mode] = JSON.parse(output);
      }
    }
    console.log(JSON.stringify({
      sha: process.env.GITHUB_SHA ?? execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
      platform: process.platform, architecture: process.arch, os: release(), node: process.version,
      cpu: cpus()[0]?.model, maxRssScope: "isolated Node service and its loopback client for each phase",
      limits: { matches: MAX_BACKUP_MATCHES, bytes: MAX_BACKUP_FILE_BYTES, statements: MAX_BACKUP_STATEMENTS },
      measurements,
    }, null, 2));
  } finally {
    await rm(root, { force: true, recursive: true, maxRetries: 10, retryDelay: 100 });
  }
}
