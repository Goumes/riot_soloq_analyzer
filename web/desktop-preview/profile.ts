import type { JsonRecord } from "@/lib/domain/types";

const at = (day: number) => Date.UTC(2026, 9, day, 12);
export const demoAt = at(27);

function observation(
  day: number,
  leaguePoints: number,
  wins: number,
  losses: number,
): JsonRecord {
  return {
    observed_at: new Date(at(day)).toISOString(),
    entries: [
      {
        queueType: "RANKED_SOLO_5x5",
        tier: "GOLD",
        rank: "III",
        leaguePoints,
        wins,
        losses,
      },
    ],
  };
}

function match(day: number, champion: string, win: boolean) {
  return {
    match_id: `demo-${day}`,
    game_start_timestamp: at(day),
    game_duration_seconds: 1800,
    queue_id: 420,
    champion,
    win,
  };
}

export const demoProfile = {
  label: "Perfil de demostración",
  history: [
    observation(3, 15, 5, 3),
    observation(5, 42, 6, 3),
    observation(23, 23, 6, 3),
    observation(25, 0, 6, 4),
  ],
  matches: [match(4, "Jinx", true), match(24, "Jinx", false)],
};
