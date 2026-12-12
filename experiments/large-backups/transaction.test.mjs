import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { openSQLite } from "../../desktop/sqlite.mjs";

test("isolated SQLite transactions roll back committed batches on interruption", async () => {
  const root = await mkdtemp(join(tmpdir(), "soloq-backup-tx-"));
  const db = openSQLite(join(root, "profile.sqlite"));
  try {
    await db.prepare("CREATE TABLE records (id INTEGER PRIMARY KEY)").run();
    const count = (connection) => connection.prepare("SELECT count(*) FROM records").first("count(*)");
    const insert = (connection, id) => connection.prepare("INSERT INTO records VALUES (?)").bind(id);
    await insert(db, 1).run();

    await assert.rejects(db.transaction("write", async (restore) => {
      await restore.batch([insert(restore, 2)]);
      assert.equal(await count(db), 1);
      assert.equal(await count(restore), 2);
      await assert.rejects(restore.batch([insert(restore, 3), insert(restore, 1)]));
      assert.equal(await count(restore), 2);
      throw new Error("interrupted");
    }), /interrupted/);
    assert.equal(await count(db), 1);

    await db.transaction("write", async (restore) => {
      await restore.batch([insert(restore, 2), insert(restore, 3)]);
      assert.equal(await count(db), 1);
    });
    assert.equal(await count(db), 3);
  } finally {
    db.close();
    await rm(root, { recursive: true, force: true });
  }
});
