import { readFile, readdir } from "node:fs/promises";
import { migrationHash } from "../../web/scripts/migration-plan.mjs";

// Both experiment stores start empty. The file names and checksums ensure that
// restarts run against the same schema instead of replaying migrations.
export async function prepareSchema(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS soloq_migration_checksums (
    name TEXT PRIMARY KEY NOT NULL, sha256 TEXT NOT NULL
  )`).run();
  const ledger = new Map(
    (await db.prepare("SELECT name, sha256 FROM soloq_migration_checksums").all())
      .results.map(({ name, sha256 }) => [name, sha256]),
  );
  const directory = new URL("../../web/drizzle/", import.meta.url);
  const names = (await readdir(directory)).filter((name) => /^\d+_.+\.sql$/.test(name)).sort();
  for (const name of ledger.keys()) {
    if (!names.includes(name)) throw new Error(`Migración desconocida: ${name}`);
  }
  for (const name of names) {
    const sql = await readFile(new URL(name, directory), "utf8");
    const sha = migrationHash(sql);
    if (ledger.has(name)) {
      if (ledger.get(name) !== sha) throw new Error(`Migración modificada: ${name}`);
      continue;
    }
    await db.batch([
      ...sql.split("--> statement-breakpoint").map((part) => part.trim())
        .filter(Boolean).map((part) => db.prepare(part)),
      db.prepare("INSERT INTO soloq_migration_checksums VALUES (?, ?)").bind(name, sha),
    ]);
  }
  await db.prepare("CREATE TABLE IF NOT EXISTS runtime_write_probe (id TEXT PRIMARY KEY)").run();
}
