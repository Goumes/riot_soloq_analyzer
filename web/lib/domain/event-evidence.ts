import type { MatchDetail, MatchTimeline, TimelineEvent } from "./types.ts";

export type PlayerScoreboard = Pick<
  MatchDetail,
  "participant_id" | "kills" | "deaths" | "assists" | "game_duration_seconds"
>;

export function playerEventReconciliation(
  timeline: MatchTimeline,
  match: PlayerScoreboard,
) {
  let kills = 0;
  let assists = 0;
  const deaths: TimelineEvent[] = [];
  let inBounds = true;
  for (const event of timeline.events) {
    if (event.type !== "CHAMPION_KILL") continue;
    const killed = event.killer_participant_id === match.participant_id;
    const died = event.victim_participant_id === match.participant_id;
    const assisted =
      Array.isArray(event.assisting_participant_ids) &&
      event.assisting_participant_ids.includes(match.participant_id);
    if (killed) kills++;
    if (died) deaths.push(event);
    if (assisted) assists++;
    if (killed || died || assisted)
      inBounds &&=
        event.timestamp_seconds >= 0 &&
        event.timestamp_seconds <= match.game_duration_seconds + 1;
  }
  const deathsMatch = deaths.length === match.deaths;
  return {
    deaths,
    deathsMatch:
      deathsMatch &&
      deaths.every(
        (event) =>
          event.timestamp_seconds >= 0 &&
          event.timestamp_seconds <= match.game_duration_seconds + 1,
      ),
    scoreboardMatches:
      inBounds &&
      kills === match.kills &&
      deathsMatch &&
      assists === match.assists,
  };
}

export function timelineCoversMatch(timeline: MatchTimeline, duration: number) {
  return (
    timeline.data_quality.complete_time_coverage !== false &&
    timeline.snapshots.some(
      (sample) =>
        sample.timestamp_seconds >= 0 && sample.timestamp_seconds <= 5,
    ) &&
    timeline.snapshots.some(
      (sample) => sample.timestamp_seconds >= duration - 5,
    )
  );
}

export function timelineReportsScoreboardMismatch(timeline: MatchTimeline) {
  const quality = timeline.data_quality;
  return (
    quality.event_counts_match_scoreboard === false ||
    quality.all_participants_match_scoreboard === false ||
    quality.imported_player_deaths_reconciled === false
  );
}

export function reviewEventEvidence(match: MatchDetail) {
  const timeline = match.timeline;
  if (!timeline) return { timeline: null, reason: "missing" } as const;
  if (!timelineCoversMatch(timeline, match.game_duration_seconds))
    return { timeline: null, reason: "coverage" } as const;
  if (
    timelineReportsScoreboardMismatch(timeline) ||
    !playerEventReconciliation(timeline, match).scoreboardMatches
  )
    return { timeline: null, reason: "scoreboard" } as const;
  if (
    timeline.data_quality.valid_for_event_metrics !== true ||
    timeline.data_quality.timeline_match_id_matches === false
  )
    return { timeline: null, reason: "unverified" } as const;
  return { timeline, reason: null };
}
