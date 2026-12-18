// Desde la raíz de la revisión. Solo se abre una base temporal recién creada.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { DatabaseSync } from "node:sqlite";

const load = (name) => import(pathToFileURL(resolve(name)));
const { prepareSchema } = await load("desktop/persistent-schema.mjs");
const { openSQLite } = await load("desktop/sqlite.mjs");
const { migrationHash } = await load("web/scripts/migration-plan.mjs");
const names = (await readdir("web/drizzle"))
  .filter((n) => /^\d+_.*\.sql$/.test(n))
  .sort();
assert.deepEqual(
  names.map((n) => n.slice(0, 4)),
  ["0000", "0001", "0002", "0003", "0004", "0005", "0006"],
);
const ledger = await Promise.all(
  names.map(async (name) => [
    name,
    migrationHash(await readFile(join("web/drizzle", name), "utf8")),
  ]),
);
const dir = await mkdtemp(join(tmpdir(), "soloq-migration-"));
const file = join(dir, "test.sqlite");
const visit = async (operation) => {
  const db = openSQLite(file);
  try {
    await operation(db);
  } finally {
    db.close();
  }
};
const state = async (db) => {
  const rows = async (sql) => (await db.prepare(sql).all()).results;
  return [
    await rows(
      "SELECT name, sha256 FROM soloq_migration_checksums ORDER BY name",
    ),
    await rows("SELECT name, sql FROM sqlite_master ORDER BY name"),
    await rows("SELECT * FROM app_meta ORDER BY profile_id, key"),
    await rows("SELECT * FROM profiles ORDER BY id"),
  ];
};

try {
  const seed = new DatabaseSync(file);
  try {
    seed.exec("PRAGMA foreign_keys=ON");
    seed.exec(
      "CREATE TABLE soloq_migration_checksums (name TEXT PRIMARY KEY NOT NULL, sha256 TEXT NOT NULL)",
    );
    for (const [name, hash] of ledger.slice(0, 4)) {
      seed.exec(await readFile(join("web/drizzle", name), "utf8"));
      seed
        .prepare("INSERT INTO soloq_migration_checksums VALUES (?, ?)")
        .run(name, hash);
    }
    seed.exec(
      "INSERT INTO app_meta VALUES ('default','workspace:test','0','2026-01-01')",
    );
    // Fuerza un fallo tras la primera sentencia de 0004.
    seed.exec("DROP INDEX profiles_account_idx");
  } finally {
    seed.close();
  }
  await visit(async (db) => {
    const before = await state(db);
    await assert.rejects(prepareSchema(db), /no such index/);
    assert.deepEqual(await state(db), before);
    await db
      .prepare(
        "CREATE UNIQUE INDEX profiles_account_idx ON profiles(puuid,platform)",
      )
      .run();
  });
  let migrated;
  await visit(async (db) => {
    await prepareSchema(db);
    migrated = await state(db);
    assert.deepEqual(
      migrated[0].map((r) => [r.name, r.sha256]),
      ledger,
    );
    assert.equal(migrated[3][0].owner_id, "local");
    assert.equal(migrated[3][0].ingestion_revision, 0);
    assert.equal(
      await db
        .prepare(
          "SELECT value FROM app_meta WHERE profile_id='default' AND key='workspace:test'",
        )
        .first("value"),
      "0",
    );
    assert.deepEqual(
      (await db.prepare("PRAGMA foreign_key_check").all()).results,
      [],
    );
    assert.equal(
      await db.prepare("PRAGMA integrity_check").first("integrity_check"),
      "ok",
    );
  });
  await visit(async (db) => {
    await prepareSchema(db);
    assert.deepEqual(await state(db), migrated);
    for (const [sql, error] of [
      [
        "UPDATE soloq_migration_checksums SET sha256='invalid' WHERE name=?",
        /Migración modificada/,
      ],
      [
        "DELETE FROM soloq_migration_checksums WHERE name=?",
        /historial de migraciones/,
      ],
    ]) {
      await db.prepare(sql).bind(names[2]).run();
      const before = await state(db);
      await assert.rejects(prepareSchema(db), error);
      assert.deepEqual(await state(db), before);
    }
  });
  console.log(
    createHash("sha256")
      .update(JSON.stringify([ledger, migrated[1], migrated[2]]))
      .digest("hex"),
  );
} finally {
  await rm(dir, { recursive: true, force: true });
}
