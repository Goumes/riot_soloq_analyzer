import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as delay } from "node:timers/promises";

export async function observeWriter(directory, startWrite, interrupt, table = "runtime_write_probe") {
  const files = await readdir(directory, { recursive: true, withFileTypes: true });
  const targets = files.filter((file) => file.isFile() && file.name.endsWith(".sqlite"))
    .map((file) => join(file.parentPath, file.name))
    .filter((name) => {
      const probe = new DatabaseSync(name, { readOnly: true });
      try {
        return Boolean(probe.prepare(
          "SELECT 1 FROM sqlite_schema WHERE name = ?",
        ).get(table));
      } finally {
        probe.close();
      }
    });
  assert.equal(targets.length, 1, "Se esperaba una base para observar la escritura.");
  const observer = new DatabaseSync(targets[0]);
  function writerBusy() {
    try {
      observer.exec("BEGIN IMMEDIATE");
    } catch (error) {
      // SQLite extended result codes retain the primary code (SQLITE_BUSY=5).
      if ((error.errcode & 255) === 5) return true;
      throw error;
    }
    observer.exec("ROLLBACK");
    return false;
  }
  try {
    assert.equal(writerBusy(), false, "La base ya tenía otro escritor.");
    await startWrite();
    // Allow the dispatched batch to acquire the lock before the observer tries.
    await delay(500);
    assert.equal(writerBusy(), true, "La transacción no tenía el bloqueo de escritura.");
    await interrupt();
  } finally {
    observer.close();
  }
}
