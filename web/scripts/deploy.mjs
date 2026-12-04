import "./runtime-env.mjs";
import { readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";

const dir = new URL("../", import.meta.url);
const build = new URL("dist/server/wrangler.json", dir);
const [mode, ...extra] = process.argv.slice(2);
if (extra.length || !["--dry-run", "--prepare"].includes(mode))
  throw new Error("Usa npm run deploy -- --dry-run o --prepare. La publicación sigue cerrada.");

const config = JSON.parse(readFileSync(build, "utf8"));
const account = process.env.CLOUDFLARE_ACCOUNT_ID;
const database = process.env.SOLOQ_D1_DATABASE_ID;
const dryRun = mode === "--dry-run";
if (
  !dryRun &&
  (!account?.match(/^[a-f0-9]{32}$/i) ||
    !database?.match(/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i) ||
    database.startsWith("00000000-0000-4000-8000-"))
)
  throw new Error(
    "Configura CLOUDFLARE_ACCOUNT_ID y SOLOQ_D1_DATABASE_ID para preparar el entorno privado.",
  );

const path = fileURLToPath(new URL(`./.deploy-${randomUUID()}.json`, build));
const cli = fileURLToPath(
  new URL("node_modules/wrangler/bin/wrangler.js", dir),
);
const configEnv = {
  ...process.env,
  CI: "true",
  WRANGLER_SEND_METRICS: "false",
};

function run(...args) {
  const result = spawnSync(process.execPath, [cli, ...args, "--config", path], {
    cwd: fileURLToPath(dir),
    env: configEnv,
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  if (result.status !== 0)
    throw new Error("Cloudflare no completó la operación.");
}

try {
  // Rehearse with the local D1 binding. Remote staging remains unpublished.
  writeFileSync(
    path,
    JSON.stringify({
      ...config,
      // The closed candidate has no external route, preview or sign-in provider.
      account_id: dryRun ? undefined : account,
      workers_dev: false,
      preview_urls: false,
      route: undefined,
      routes: [],
      triggers: { crons: [] },
      observability: { enabled: false },
      d1_databases: [
        {
          binding: "DB",
          database_id: dryRun ? config.d1_databases[0].database_id : database,
          database_name: "soloq-lab-web",
          migrations_dir: "../../drizzle",
        },
      ],
      vars: {},
    }),
    { mode: 0o600, flag: "wx" },
  );
  if (!dryRun) run("d1", "migrations", "apply", "DB", "--remote");
  run(
    "deploy",
    ...(dryRun ? ["--dry-run", "--outdir", ".runtime/deploy-dry-run"] : []),
  );
} finally {
  try {
    unlinkSync(path);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}
