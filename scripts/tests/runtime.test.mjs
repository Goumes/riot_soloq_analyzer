import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";
import { childProcess, terminate, waitForReady } from "../processes.mjs";
import {
  planMigrations,
  migrationHash,
} from "../../web/scripts/migration-plan.mjs";

const sql =
  "CREATE TABLE `matches` (`id` text PRIMARY KEY NOT NULL);\nCREATE INDEX `matches_id` ON `matches` (`id`);";
const file = { name: "0000_initial.sql", sql };
const objects = [
  {
    name: "matches",
    sql: "CREATE TABLE `matches` (`id` text PRIMARY KEY NOT NULL)",
  },
  { name: "matches_id", sql: "CREATE INDEX `matches_id` ON `matches` (`id`)" },
];
test("fresh database applies migrations; complete legacy schema is adopted", () => {
  assert.deepEqual(planMigrations([file], [], new Set(), new Map()), {
    adopt: [],
  });
  assert.deepEqual(planMigrations([file], objects, new Set(), new Map()), {
    adopt: [file.name],
  });
  assert.deepEqual(
    planMigrations(
      [file],
      objects,
      new Set([file.name]),
      new Map([[file.name, migrationHash(sql)]]),
    ),
    { adopt: [] },
  );
});
test("partial schemas and edited applied migrations fail before touching data", () => {
  assert.throws(
    () => planMigrations([file], objects.slice(0, 1), new Set(), new Map()),
    /no coincide/,
  );
  assert.throws(
    () =>
      planMigrations(
        [{ ...file, sql: sql + "\n-- edited" }],
        objects,
        new Set([file.name]),
        new Map([[file.name, migrationHash(sql)]]),
      ),
    /ha cambiado/,
  );
  assert.throws(
    () => planMigrations([], objects, new Set([file.name]), new Map()),
    /Falta/,
  );
});
test("pending rebuild migrations may reuse existing index names without legacy adoption", () => {
  const rebuild = {
    name: "0001_profiles.sql",
    sql: "-- A real data migration\nPRAGMA defer_foreign_keys=ON;\nCREATE TABLE new_matches (id text);\nDROP TABLE matches;\nALTER TABLE new_matches RENAME TO matches;\nCREATE INDEX matches_id ON matches(id);",
  };
  assert.deepEqual(
    planMigrations(
      [file, rebuild],
      objects,
      new Set([file.name]),
      new Map([[file.name, migrationHash(sql)]]),
    ),
    { adopt: [] },
  );
});
test("readiness accepts healthy endpoints and rejects stopped services", async (t) => {
  const server = createServer((_request, response) => response.end("ready"));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const url = `http://127.0.0.1:${server.address().port}`;
  await waitForReady(url, { timeoutMs: 1000 });
  await assert.rejects(
    waitForReady(url, { child: { exitCode: 1, signalCode: null } }),
    /terminó/,
  );
});
test("shutdown stops a service and its process group", async () => {
  const child = childProcess(
    process.execPath,
    ["-e", "setInterval(() => {}, 1000)"],
    { stdio: "ignore" },
  );
  await new Promise((resolve) => child.once("spawn", resolve));
  await terminate(child, 1000);
  assert.notEqual(child.signalCode, null);
});
