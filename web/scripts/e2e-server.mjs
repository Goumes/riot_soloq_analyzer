import "./runtime-env.mjs";
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import {
  childProcess,
  terminate,
  waitForExit,
  waitForReady,
} from "../../scripts/processes.mjs";
import {
  defaultContext,
  normalizeMatch,
  parseDocument,
} from "../lib/domain/importer.ts";
import { normalizeRiotMatch } from "../lib/domain/riot-normalizer.ts";

const web = fileURLToPath(new URL("../", import.meta.url));
const url = "http://127.0.0.1:5174";
if (!existsSync(join(web, "dist/server/wrangler.json")))
  throw new Error("Ejecuta npm run build antes de las pruebas de navegador.");

const fixture = JSON.parse(
  readFileSync(join(web, "tests/fixtures/riot-parity.json"), "utf8"),
);
const player = {
  riot_id: "Synthetic#TEST",
  puuid: fixture.puuid,
  platform: "euw1",
  regional_routing: "europe",
};
const matches = await Promise.all(
  Array.from({ length: 5 }, async (_, index) => {
    const match = structuredClone(fixture.raw_match);
    const timeline = structuredClone(fixture.raw_timeline);
    match.metadata.matchId =
      timeline.metadata.matchId = `EUW1_${9000001 + index}`;
    for (const field of [
      "gameStartTimestamp",
      "gameCreation",
      "gameEndTimestamp",
    ])
      if (typeof match.info[field] === "number")
        match.info[field] -= index * 3_600_000;
    return normalizeMatch(
      await normalizeRiotMatch(match, timeline, player),
      player,
    );
  }),
);
const document = {
  schema_version: 3,
  player,
  matches,
  coaching_context: defaultContext(player),
};
parseDocument(document);

// Every run owns a disposable database, object store and configuration.
const temporary = mkdtempSync(join(web, ".runtime", "e2e-"));
// Keep test workers out of the running installation's local service registry.
const registry = join(temporary, "registry");
mkdirSync(registry);
process.env.WRANGLER_REGISTRY_PATH = registry;
process.env.MINIFLARE_REGISTRY_PATH = registry;
const state = join(temporary, "state");
const secrets = join(temporary, ".dev.vars");
writeFileSync(
  secrets,
  `SOLOQ_LOCAL_DEV="1"\nRIOT_API_KEY=""\n`,
  { mode: 0o600 },
);
let app;
let interrupted = false;
let resolveStop;
const stopped = new Promise((resolve) => {
  resolveStop = resolve;
});
const stop = () => {
  interrupted = true;
  resolveStop();
};
process.once("SIGINT", stop);
process.once("SIGTERM", stop);

try {
  const migration = spawnSync(
    process.execPath,
    [join(web, "scripts/migrate.mjs"), "--persist-to", state],
    { cwd: web, stdio: "inherit" },
  );
  if (migration.error) throw migration.error;
  if (migration.status !== 0)
    throw new Error("No se pudo preparar la base de pruebas.");
  if (interrupted)
    throw new Error("Pruebas interrumpidas durante la preparación.");

  app = childProcess(
    process.execPath,
    [
      join(web, "node_modules/wrangler/bin/wrangler.js"),
      "dev",
      "--local",
      "--config",
      "dist/server/wrangler.json",
      "--persist-to",
      state,
      "--env-file",
      secrets,
      "--ip",
      "127.0.0.1",
      "--port",
      "5174",
      "--inspector-port",
      "0",
    ],
    { cwd: web },
  );
  const appExit = waitForExit(app);
  await Promise.race([
    waitForReady(`${url}/api/bootstrap`, { child: app }),
    appExit.then(() => {
      throw new Error("La web de pruebas terminó durante el arranque.");
    }),
    stopped.then(() => {
      throw new Error("Pruebas interrumpidas durante el arranque.");
    }),
  ]);

  const response = await fetch(`${url}/api/import`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(document),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok)
    throw new Error(
      `No se pudieron importar los datos sintéticos (${response.status}).`,
    );
  await response.body?.cancel();
  console.log(`Pruebas preparadas en ${url} con cinco partidas sintéticas.`);
  const result = await Promise.race([appExit, stopped]);
  if (!interrupted) process.exitCode = result?.code || 1;
} finally {
  process.removeListener("SIGINT", stop);
  process.removeListener("SIGTERM", stop);
  if (app) await terminate(app);
  rmSync(temporary, { recursive: true, force: true });
}
