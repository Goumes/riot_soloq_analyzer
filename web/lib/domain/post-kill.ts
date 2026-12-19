import { reviewEventEvidence } from "./event-evidence.ts";
import type { MatchDetail } from "./types.ts";

// Each personal kill is an opportunity. Overlapping windows may share a death.
export function postKillWindows(match: MatchDetail) {
  if (
    !match.timeline_available ||
    match.timeline_valid_for_events === false ||
    !match.participant_id
  )
    return null;
  const { timeline } = reviewEventEvidence(match);
  if (!timeline) return null;
  const events = timeline.events.filter((e) => e.type === "CHAMPION_KILL");
  if (
    new Set(events.map((e) => e.event_id)).size !== events.length ||
    events.some((e) => !e.event_id)
  )
    return null;
  const kills = events.filter(
    (e) => e.killer_participant_id === match.participant_id,
  );
  const deaths = events.filter(
    (e) => e.victim_participant_id === match.participant_id,
  );
  return [10, 15, 30].map((seconds) => {
    let observed = 0,
      followed = 0;
    for (const kill of kills) {
      const start = kill.timestamp_seconds;
      if (
        start + seconds > match.game_duration_seconds ||
        deaths.some((d) => d.timestamp_seconds === start)
      )
        continue;
      observed++;
      if (
        deaths.some(
          (d) =>
            d.timestamp_seconds > start &&
            d.timestamp_seconds <= start + seconds,
        )
      )
        followed++;
    }
    return {
      seconds,
      observed,
      followed,
      survived: observed - followed,
      excluded: kills.length - observed,
    };
  });
}
