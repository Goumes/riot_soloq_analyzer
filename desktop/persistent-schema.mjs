import { readFile, readdir } from "node:fs/promises";
import { migrationHash } from "../web/scripts/migration-plan.mjs";

// Each migration and its checksum are committed together. Existing releases
// can reopen the same store and migrate only an intact, known prefix.
export async function prepareSchema(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS soloq_migration_checksums (
    name TEXT PRIMARY KEY NOT NULL, sha256 TEXT NOT NULL
  )`).run();
  const ledger = new Map(
    (await db.prepare("SELECT name, sha256 FROM soloq_migration_checksums").all())
      .results.map(({ name, sha256 }) => [name, sha256]),
  );
  const directory = new URL("../web/drizzle/", import.meta.url);
  const names = (await readdir(directory)).filter((name) => /^\d+_.+\.sql$/.test(name)).sort();
  if (!names.length) throw new Error("Faltan las migraciones locales.");
  if (ledger.size > names.length || names.slice(0, ledger.size).some((name) => !ledger.has(name))) {
    throw new Error("El historial de migraciones locales no coincide con esta versión.");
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
}
