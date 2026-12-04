import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parseDocument } from "../lib/domain/importer.ts";
import { normalizeRiotMatch } from "../lib/domain/riot-normalizer.ts";
import type { Player } from "../lib/domain/types.ts";
import { RiotGateway } from "../lib/server/riot.ts";

const fixture = JSON.parse(
  readFileSync(new URL("./fixtures/riot-parity.json", import.meta.url), "utf8"),
);
const player: Player = {
  riot_id: "Synthetic#TEST",
  puuid: "player-1",
  platform: "euw1",
  regional_routing: "europe",
};

test("v3 import preserves Riot timeline units and evidence identities", async () => {
  const raw = await normalizeRiotMatch(
    fixture.raw_match,
    fixture.raw_timeline,
    player,
  );
  const matchId = fixture.raw_match.metadata.matchId;
  const document = parseDocument({
    schema_version: 3,
    player,
    matches: { [matchId]: { data: raw } },
  });
  const [match] = document.matches;
  assert.equal(match.match_id, matchId);
  assert.equal(match.game_start_timestamp, 1700000001000);
  assert.equal(match.game_duration_seconds, 1500);
  assert.equal(match.game_duration_minutes, 25);

  const event = match.timeline?.events.find(
    (event) =>
      event.event_id === fixture.expected.event_ids["CHAMPION_KILL:600.0"],
  );
  assert.equal(event?.timestamp_seconds, 600);
  const snapshot = match.timeline?.snapshots.find(
    (snapshot) => snapshot.snapshot_id === `${matchId}:snapshot:600000`,
  );
  assert.equal(snapshot?.timestamp_seconds, 600);
});

test("legacy queue and unavailable event metrics preserve observed scoreboard zero", async () => {
  const raw = await normalizeRiotMatch(fixture.raw_match, null, player);
  const [legacy] = parseDocument({
    schema_version: 3,
    player,
    matches: [{ ...raw, queue_id: undefined, deaths: 0 }],
  }).matches;

  assert.equal(legacy.data_quality.queue_scope, "legacy_unknown");
  assert.equal(legacy.metrics.deaths, 0);
  assert.equal(legacy.timeline, null);
  assert.equal(legacy.metrics.deaths_before_or_at_14, null);
});

test("backup import and Riot history reject identifiers of another platform", async () => {
  const raw = await normalizeRiotMatch(fixture.raw_match, null, player);
  const foreignMatchId = "NA1_9876543210";
  assert.throws(
    () =>
      parseDocument({
        schema_version: 3,
        player,
        matches: [{ ...raw, match_id: foreignMatchId }],
      }),
    /match_id inválido o de otra plataforma/,
  );

  const gateway = new RiotGateway("synthetic-key", {
    fetcher: async () => Response.json([foreignMatchId]),
  });
  await assert.rejects(() => gateway.recent(player), /historial inválido/);
});
