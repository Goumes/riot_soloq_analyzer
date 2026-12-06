import { once } from "node:events";
import { join } from "node:path";
import { mkdir } from "node:fs/promises";
import { withOptimizedWorker } from "../../desktop/worker.mjs";
import { childProcess, terminate } from "../../scripts/processes.mjs";
import { prepareSchema } from "../../desktop/persistent-schema.mjs";

const [runtime, directory, executable] = process.argv.slice(2);
const disconnected = once(process, "disconnect");
const session = process.env.SOLOQ_DESKTOP_SESSION;
const webviewData = join(directory, "webview");
await mkdir(executable ? webviewData : directory, { recursive: true });

async function run(url, db) {
  await db.prepare("CREATE TABLE IF NOT EXISTS runtime_write_probe (id TEXT PRIMARY KEY)").run();
  const host = executable && childProcess(executable, [], {
    env: {
      ...process.env,
      SOLOQ_DESKTOP_PERSISTENT: "1",
      SOLOQ_DESKTOP_LOCAL_URL: url.href,
      SOLOQ_DESKTOP_WEBVIEW_DATA_DIR: webviewData,
    },
  });
  const commands = {
    async crash() {
      await new Promise((resolve, reject) => {
        process.send({ probe: "started" }, (error) => error ? reject(error) : resolve());
      });
      await db.batch([
        db.prepare("INSERT INTO runtime_write_probe VALUES ('interrupted')"),
        // Keep the transaction busy after the first real write. The parent
        // terminates this tree while the batch is pending.
        db.prepare(`WITH RECURSIVE seq(n) AS (
          SELECT 0 UNION ALL SELECT n + 1 FROM seq WHERE n < 1000000000
        ) SELECT sum(n) FROM seq`),
      ]);
      process.send({ probe: "committed" });
    },
    async verify() {
      const rows = await db.prepare("SELECT id FROM runtime_write_probe ORDER BY id").all();
      process.send({ rows: rows.results });
    },
    async commit() {
      await db.prepare("INSERT INTO runtime_write_probe VALUES ('durable')").run();
      process.send({ durable: true });
    },
  };
  process.on("message", (command) => {
    commands[command]().catch((error) => {
      if (process.connected) process.send({ error: error.message });
    });
  });
  process.send({ entry: url.href });
  try {
    await disconnected;
  } finally {
    if (host) await terminate(host);
  }
}

if (runtime === "d1") {
  await withOptimizedWorker(run, { state: join(directory, "d1"), prepare: prepareSchema, session });
} else if (runtime === "sqlite") {
  const { withLocalService } = await import("../../desktop/local-service.mjs");
  await withLocalService(directory, session, run);
} else {
  throw new Error(`Runtime desconocido: ${runtime}`);
}
