import { trainingRole } from "./profiles.ts";
import type { AppBootstrap } from "./types.ts";

/** Identity follows the selected account and the matches from its training role. */
export function playerBanner(data: AppBootstrap, goalChampion?: string) {
  const role = trainingRole(data.context);
  const matches = data.matches
    .filter((match) => match.role === role)
    .sort((a, b) => b.game_start_timestamp - a.game_start_timestamp);
  const counts = new Map<string, number>();
  for (const match of matches)
    counts.set(match.champion, (counts.get(match.champion) ?? 0) + 1);
  const mostPlayed = [...counts.keys()].sort(
    (a, b) => counts.get(b)! - counts.get(a)!,
  )[0];
  const configured =
    data.context?.player_profile.primary_champion?.trim() ||
    goalChampion?.trim();
  const chosen =
    configured || mostPlayed || data.context?.player_profile.champion_pool?.[0];
  const fold = (value: string) =>
    value.toLocaleLowerCase().replace(/[^a-z0-9]/g, "");
  const champion = chosen
    ? data.matches.find((match) => fold(match.champion) === fold(chosen))
        ?.champion || chosen
    : null;
  const profileIconId = data.matches.reduce<{ id: number; at: number } | null>(
    (latest, match) => {
      const id = match.profile_icon_id;
      return typeof id === "number" &&
        Number.isSafeInteger(id) &&
        id > 0 &&
        (!latest || match.game_start_timestamp > latest.at)
        ? { id, at: match.game_start_timestamp }
        : latest;
    },
    null,
  )?.id;
  return {
    role,
    champion,
    profileIconId,
    source: data.context?.player_profile.primary_champion?.trim()
      ? "Campeón principal"
      : goalChampion?.trim()
        ? "Campeón de tu objetivo"
        : mostPlayed
          ? "Más jugado en este rol"
          : "Tu selección de campeones",
    profile:
      data.profiles.find((profile) => profile.id === data.active_profile_id)
        ?.label ?? null,
    latest: matches[0]?.game_start_timestamp ?? null,
    splash:
      champion && /^[A-Za-z0-9]+$/.test(champion)
        ? `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${champion}_0.jpg`
        : null,
  };
}
