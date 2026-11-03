import assert from "node:assert/strict";
import test from "node:test";
import { playerBanner } from "../lib/domain/player-banner.ts";
import { defaultContext, normalizeMatch } from "../lib/domain/importer.ts";
import type { AppBootstrap } from "../lib/domain/types.ts";
const player = {
  riot_id: "Mi jugador#TEST",
  puuid: "banner-fixture",
  platform: "euw1",
  regional_routing: "europe",
};
function fixture(): AppBootstrap {
  return {
    active_profile_id: "default",
    profiles: [
      {
        id: "default",
        label: "Cuenta principal",
        role: "BOTTOM",
        player,
        created_at: "2026-11-03T12:00:00Z",
      },
    ],
    player,
    context: defaultContext(player),
    matches: [
      normalizeMatch(
        {
          match_id: "EUW1_1",
          participant_id: 1,
          team_id: 100,
          win: true,
          champion: "Xayah",
          role: "BOTTOM",
          game_start_timestamp: 1000,
          game_duration_seconds: 1800,
          kills: 2,
          deaths: 3,
          assists: 4,
        },
        player,
      ),
      normalizeMatch(
        {
          match_id: "EUW1_2",
          participant_id: 1,
          team_id: 100,
          win: true,
          champion: "Xayah",
          role: "BOTTOM",
          game_start_timestamp: 2000,
          game_duration_seconds: 1800,
          kills: 2,
          deaths: 3,
          assists: 4,
        },
        player,
      ),
      normalizeMatch(
        {
          match_id: "EUW1_3",
          participant_id: 1,
          team_id: 100,
          win: true,
          champion: "Lux",
          role: "MIDDLE",
          game_start_timestamp: 3000,
          game_duration_seconds: 1800,
          kills: 2,
          deaths: 3,
          assists: 4,
        },
        player,
      ),
    ],
    annotations: [],
    sessions: [],
    workspace: {},
    rank_history: [],
    static_data: {},
    settings: { riot_key_configured: false, league_dir: null },
    active_refresh: null,
    updated_at: null,
  };
}
test("the banner selects the current role and account rather than the latest champion from another role", () => {
  const data = fixture();
  assert.equal(playerBanner(data).champion, "Xayah");
  assert.equal(playerBanner(data).latest, 2000);
  data.context!.player_profile.main_role = "MIDDLE";
  assert.equal(playerBanner(data).champion, "Lux");
  assert.equal(playerBanner(data).role, "MIDDLE");
  assert.match(playerBanner(data).splash!, /\/Lux_0\.jpg$/);
  assert.equal(playerBanner(data).profile, "Cuenta principal");
});
test("the active objective and configured primary champion take precedence without changing the profile", () => {
  const data = fixture();
  data.context!.player_profile.primary_champion = "lux";
  assert.equal(
    playerBanner(data).champion,
    "Lux",
    "resolve a configured name against canonical match names",
  );
  assert.equal(
    playerBanner(data, "Xayah").champion,
    "Lux",
    "editing the primary champion updates the banner even with a champion-specific goal",
  );
  assert.equal(data.context!.player_profile.primary_champion, "lux");
  data.context!.player_profile.primary_champion = "";
  assert.equal(playerBanner(data, "Xayah").source, "Campeón de tu objetivo");
  assert.equal(playerBanner(data, "Xayah").champion, "Xayah");
});
test("a new account has no invented champion and malformed names never become remote URLs", () => {
  const data = fixture();
  data.matches = [];
  assert.equal(playerBanner(data).champion, null);
  assert.equal(playerBanner(data).splash, null);
  data.context!.player_profile.primary_champion = "https://example.com/image";
  assert.equal(playerBanner(data).splash, null);
});
