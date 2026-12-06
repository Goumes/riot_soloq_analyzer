import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseDocument } from "../../web/lib/domain/importer.ts";
import { Repository } from "../../web/lib/server/repository.ts";
import { MemoryR2, SQLiteD1 } from "../../web/tests/helpers/storage.ts";
import { auditPlayer, seedCoachScenario } from "../../web/tests/helpers/coach-scenario.ts";
import fixture from "../../web/tests/fixtures/coach-evaluation-v1.json" with { type: "json" };

const destination = process.argv[2];
if (!destination || process.argv.length !== 3)
  throw new Error("Indica el directorio de salida para los respaldos sintéticos.");
const directory = resolve(destination);
await mkdir(directory, { recursive: true });

for (const [name, scenario] of Object.entries(fixture.scenarios)) {
  const database = new SQLiteD1();
  try {
    const repo = new Repository(database.asD1(), new MemoryR2().asR2());
    const { matches, context } = await seedCoachScenario(repo, scenario.games ?? 1);
    const stamp = "2026-10-30T00:00:00.000Z";
    const document = {
      schema_version: 3,
      export_kind: "full_analysis",
      player: auditPlayer,
      coaching_context: context,
      matches,
      web_annotations: [],
    };
    if (name === "empty_profile") {
      document.coaching_context = {
        ...context, active_goals: [], hypotheses: [], coaching_history: [],
      };
    } else if (name === "missing_timeline") {
      document.matches = matches.map((match) => ({
        ...match, timeline: scenario.timeline, timeline_available: false,
      }));
    } else if (name === "different_cohorts") {
      document.matches = matches.map((match, index) => {
        const sample = index < scenario.size ? scenario.previous : scenario.current;
        return {
          ...match,
          game_start_timestamp: 1793300000000 + index * 4 * 3_600_000,
          champion: sample.champion,
          patch: sample.patch,
          cs_per_min: sample.value,
        };
      });
    } else if (name === "player_statement") {
      document.web_annotations.push({
        id: "fixture-reflection",
        match_id: scenario.focus_match_id,
        kind: "reflection",
        body: scenario.statement,
        timestamp_seconds: 990,
        created_at: stamp,
        updated_at: stamp,
      });
    }
    const normalized = parseDocument(document);
    const check = new SQLiteD1();
    try {
      await new Repository(check.asD1(), new MemoryR2().asR2()).importDocument(normalized);
    } finally {
      check.close();
    }
    await writeFile(join(directory, name + ".json"), JSON.stringify(document) + "\n", { flag: "wx" });
  } finally {
    database.close();
  }
}
