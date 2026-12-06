import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  defaultContext,
  normalizeMatch,
  parseDocument,
} from "../../web/lib/domain/importer.ts";
import { normalizeRiotMatch } from "../../web/lib/domain/riot-normalizer.ts";

const web = new URL("../../web/", import.meta.url);
const require = createRequire(new URL("package.json", web));
const { Miniflare } = require("miniflare");
const matchIds = Array.from({ length: 5 }, (_, i) => `EUW1_${9000001 + i}`);

export async function syntheticDocument(ids = matchIds) {
  const fixture = JSON.parse(
    await readFile(new URL("tests/fixtures/riot-parity.json", web), "utf8"),
  );
  const player = {
    riot_id: "Synthetic#TEST",
    puuid: fixture.puuid,
    platform: "euw1",
    regional_routing: "europe",
  };
  const matches = await Promise.all(
    ids.map(async (id, index) => {
      const match = structuredClone(fixture.raw_match);
      const timeline = structuredClone(fixture.raw_timeline);
      match.metadata.matchId = timeline.metadata.matchId = id;
      for (const field of [
        "gameStartTimestamp",
        "gameCreation",
        "gameEndTimestamp",
      ]) {
        if (typeof match.info[field] === "number") {
          match.info[field] -= index * 3_600_000;
        }
      }
      return normalizeMatch(
        await normalizeRiotMatch(match, timeline, player),
        player,
      );
    }),
  );
  const document = {
    schema_version: 3,
    player,
    matches,
    coaching_context: defaultContext(player),
  };
  parseDocument(document);
  return document;
}

async function prepareSchema(db) {
  const folder = new URL("drizzle/", web);
  for (const name of (await readdir(folder))
    .filter((name) => /^\d+_.+\.sql$/.test(name))
    .sort()) {
    const sql = await readFile(new URL(name, folder), "utf8");
    await db.batch(
      sql
        .split("--> statement-breakpoint")
        .map((statement) => statement.trim())
        .filter(Boolean)
        .map((statement) => db.prepare(statement)),
    );
  }
}

export async function withDashboardFixture(entry, visit) {
  const url = new URL("/", entry);
  const response = await fetch(new URL("/api/import", url), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: url.origin,
    },
    body: JSON.stringify(await syntheticDocument()),
    signal: AbortSignal.timeout(15_000),
  });
  const result = await response.text();
  assert(response.ok, `Synthetic import failed (${response.status}): ${result}`);
  return await visit(url.href, matchIds);
}

export async function withDashboardWorker(visit) {
  const server = new URL("dist/server/", web);
  const config = JSON.parse(
    await readFile(new URL("wrangler.json", server), "utf8"),
  );
  const root = fileURLToPath(server);
  // Miniflare owns the workerd subprocess and ephemeral SQLite binding. Its
  // explicit binding list uses only the fixture and skips env-file discovery.
  const worker = new Miniflare({
    host: "127.0.0.1",
    port: 0,
    modules: true,
    modulesRoot: root,
    modulesRules: config.rules.map(({ globs, ...rule }) => ({
      ...rule,
      include: globs,
    })),
    scriptPath: resolve(root, config.main),
    compatibilityDate: config.compatibility_date,
    compatibilityFlags: config.compatibility_flags,
    assets: {
      directory: resolve(root, config.assets.directory),
      binding: config.assets.binding,
      routerConfig: {
        has_user_worker: true,
        invoke_user_worker_ahead_of_assets: config.assets.run_worker_first,
      },
    },
    d1Databases: { DB: "desktop-dashboard-synthetic" },
    d1Persist: false,
    bindings: { SOLOQ_LOCAL_DEV: "1" },
    outboundService: () => new Response(null, { status: 503 }),
  });
  try {
    const ready = await worker.ready;
    await prepareSchema(await worker.getD1Database("DB"));
    return await withDashboardFixture(ready, visit);
  } finally {
    await worker.dispose();
  }
}
