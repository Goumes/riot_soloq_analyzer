// Desde la raíz de la revisión bajo prueba, con Node --experimental-transform-types.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { performance } from "node:perf_hooks";

const file = (name) => pathToFileURL(resolve("web", name));
const { parseDocument } = await import(file("lib/domain/importer.ts"));
const { normalizeRiotMatch } = await import(
  file("lib/domain/riot-normalizer.ts")
);
const { SQLiteD1 } = await import(file("tests/helpers/storage.ts"));
const { Repository } = await import(file("lib/server/repository.ts"));
const { ProfilesRepository } = await import(file("lib/server/profiles.ts"));
const { D1PayloadStore } = await import(file("lib/server/payload-store.ts"));
const { buildBootstrap } = await import(file("lib/server/bootstrap.ts"));
const fixture = JSON.parse(
  await readFile(file("tests/fixtures/riot-parity.json")),
);
const player = {
  riot_id: "Synthetic#TEST",
  puuid: fixture.puuid,
  platform: "euw1",
  regional_routing: "europe",
};
const marker = await normalizeRiotMatch(fixture.raw_match, null, player);
for (const size of [100, 1000, 10000, 100000]) {
  const matches = Array.from({ length: size }, (_, i) => ({
    ...marker,
    match_id: `EUW1_${7000000 + i}`,
    game_start_timestamp: 1793300000000 + i * 1000,
  }));
  const input = {
    schema_version: 3,
    export_kind: "full_analysis",
    player,
    matches,
  };
  const connection = new SQLiteD1();
  try {
    const db = connection.asD1();
    const store = new D1PayloadStore(db);
    const repo = new Repository(db, store);
    const profiles = new ProfilesRepository(db, store);
    const start = performance.now();
    if (size > 1500) {
      assert.throws(() => parseDocument(input), /máximo 1500 partidas/);
      const rejectMs = performance.now() - start;
      assert.deepEqual(await repo.listMatches(), []);
      console.log(JSON.stringify({ size, rejectMs }));
      continue;
    }
    await repo.importDocument(parseDocument(input));
    const imported = performance.now();
    const data = await buildBootstrap(repo, profiles, false, undefined);
    const serialized = JSON.stringify(data.matches);
    const end = performance.now();
    assert.equal(data.matches.length, size);
    assert.deepEqual(
      new Set(data.matches.map((m) => m.match_id)),
      new Set(matches.map((m) => m.match_id)),
    );
    console.log(
      JSON.stringify({
        size,
        importMs: imported - start,
        bootstrapMs: end - imported,
        matchBytes: Buffer.byteLength(serialized),
        sha256: createHash("sha256").update(serialized).digest("hex"),
      }),
    );
  } finally {
    connection.close();
  }
}
