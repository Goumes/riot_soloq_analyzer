import "./runtime-env.mjs";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { migrationHash, planMigrations } from "./migration-plan.mjs";

const web = fileURLToPath(new URL("../", import.meta.url));
const cli = join(web, process.env.SOLOQ_DATA_DIR
  ? "node_modules/wrangler/wrangler-dist/cli.js"
  : "node_modules/wrangler/bin/wrangler.js");
const args = process.argv.slice(2);
if (args.length && (args.length !== 2 || args[0] !== "--persist-to"))
  throw new Error("Uso: node scripts/migrate.mjs [--persist-to directorio]");
const state = resolve(web, args[1] || (process.env.SOLOQ_DATA_DIR
  ? join(process.env.SOLOQ_DATA_DIR, "web/.wrangler/state") : ".wrangler/state"));
const base = ["--local", "--config", process.env.SOLOQ_WRANGLER_CONFIG || join(web, "wrangler.jsonc"), "--persist-to", state];

function wrangler(command, capture = false) {
  const result = spawnSync(process.execPath, [cli, "d1", ...command, ...base], {
    cwd: process.env.SOLOQ_DATA_DIR ? join(process.env.SOLOQ_DATA_DIR, "web") : web,
    stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit",
    encoding: "utf8", env: { ...process.env, CI: "true" }, windowsHide: true,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    if (capture) process.stderr.write(result.stderr || "");
    throw new Error("No se han podido aplicar las migraciones locales.");
  }
  return capture ? JSON.parse(result.stdout) : undefined;
}
function query(sql) {
  const result = wrangler(["execute", "DB", "--command", sql, "--json"], true);
  return result.flatMap((entry) => entry.results || []);
}
const quote = (value) => `'${value.replaceAll("'", "''")}'`;

const files = readdirSync(join(web, "drizzle")).filter((name) => /^\d+_.+\.sql$/.test(name))
  .sort().map((name) => ({ name, sql: readFileSync(join(web, "drizzle", name), "utf8") }));
const objects = query("SELECT type, name, sql FROM sqlite_master WHERE type IN ('table', 'index')");
const ledgerQueries = [];
if (objects.some((object) => object.name === "d1_migrations"))
  ledgerQueries.push("SELECT 'applied' AS kind, name, NULL AS sha256 FROM d1_migrations");
if (objects.some((object) => object.name === "soloq_migration_checksums"))
  ledgerQueries.push("SELECT 'hash' AS kind, name, sha256 FROM soloq_migration_checksums");
const ledger = ledgerQueries.length ? query(ledgerQueries.join(" UNION ALL ")) : [];
const applied = new Set(ledger.filter((row) => row.kind === "applied").map((row) => row.name));
const checksums = new Map(ledger.filter((row) => row.kind === "hash").map((row) => [row.name, row.sha256]));
const { adopt } = planMigrations(files, objects, applied, checksums);
if (!adopt.length && files.every((file) => applied.has(file.name) && checksums.has(file.name))) {
  console.log("Base local actualizada; no hay migraciones pendientes.");
  process.exit(0);
}
query(`CREATE TABLE IF NOT EXISTS d1_migrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE,
  applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
);
CREATE TABLE IF NOT EXISTS soloq_migration_checksums (
  name TEXT PRIMARY KEY NOT NULL, sha256 TEXT NOT NULL
);
${adopt.map((name) => `INSERT OR IGNORE INTO d1_migrations(name) VALUES (${quote(name)});`).join("\n")}`);
if (adopt.length) console.log(`Esquema existente registrado sin alterar datos: ${adopt.join(", ")}.`);
wrangler(["migrations", "apply", "DB"]);
const nowApplied = new Set(query("SELECT name FROM d1_migrations").map((row) => row.name));
query(files.filter((file) => nowApplied.has(file.name)).map((file) =>
  `INSERT OR IGNORE INTO soloq_migration_checksums(name, sha256) VALUES (${quote(file.name)}, ${quote(migrationHash(file.sql))});`
).join("\n"));
console.log("Base local actualizada. Las migraciones aplicadas se conservan y verifican.");
