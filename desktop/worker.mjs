import { createRequire } from "node:module";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const web = fileURLToPath(new URL("../web/", import.meta.url));
const require = createRequire(join(web, "package.json"));

export async function desktopDevConfig(directory) {
  const wrangler = require("wrangler");
  const config = wrangler.unstable_readConfig({
    config: join(web, "wrangler.jsonc"),
  });
  const filename = join(directory, "wrangler.json");
  await writeFile(
    filename,
    JSON.stringify({
      name: "soloq-lab-desktop-dev",
      main: resolve(web, config.main),
      compatibility_date: config.compatibility_date,
      compatibility_flags: config.compatibility_flags,
      d1_databases: config.d1_databases.map(({ binding, database_id }) => ({
        binding,
        database_id,
        database_name: "soloq-lab-desktop-dev",
      })),
      assets: { ...config.assets },
      vars: { SOLOQ_LOCAL_DEV: "1", SOLOQ_LOCAL_DESKTOP: "1" },
      workers_dev: false,
      preview_urls: false,
    }),
    { flag: "wx" },
  );
  // An explicit empty file keeps local environment discovery inside this run.
  await writeFile(join(directory, ".dev.vars"), "", {
    flag: "wx",
    mode: 0o600,
  });
  return filename;
}

export async function withOptimizedWorker(
  visit,
  { state = false, prepare = preparePreviewSchema, session } = {},
) {
  if (state && !/^[0-9a-f]{64}$/.test(session ?? "")) {
    throw new Error("Falta la credencial efímera del Worker persistente.");
  }
  const root = join(web, "dist/server");
  const config = JSON.parse(
    await readFile(join(root, "wrangler.json"), "utf8"),
  );
  const { Miniflare } = require("miniflare");
  const worker = new Miniflare({
    host: "127.0.0.1",
    port: 0,
    cf: false,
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
    d1Databases: { DB: "soloq-lab-desktop-preview" },
    d1Persist: state,
    bindings: {
      SOLOQ_LOCAL_DEV: "1",
      SOLOQ_LOCAL_DESKTOP: "1",
      SOLOQ_DESKTOP_PREVIEW: "1",
      ...(session && { SOLOQ_DESKTOP_SESSION: session }),
      ...(state && { SOLOQ_DESKTOP_PERSISTENT: "1" }),
    },
    outboundService: () => new Response(null, { status: 503 }),
  });
  try {
    const url = await worker.ready;
    const db = await worker.getD1Database("DB");
    await prepare(db);
    return await visit(url, db);
  } finally {
    await worker.dispose();
  }
}

async function preparePreviewSchema(db) {
  const migrations = (await readdir(join(web, "drizzle")))
    .filter((name) => /^\d+_.+\.sql$/.test(name))
    .sort();
  for (const name of migrations) {
    const sql = await readFile(join(web, "drizzle", name), "utf8");
    await db.batch(
      sql
        .split("--> statement-breakpoint")
        .map((statement) => statement.trim())
        .filter(Boolean)
        .map((statement) => db.prepare(statement)),
    );
  }
}
