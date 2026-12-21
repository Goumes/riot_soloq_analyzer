import type { ReviewPoint } from "./chat.ts";
import { trainingMoments } from "./training-review.ts";
import type { Goal, MatchDetail } from "./types.ts";
export function reviewAgreement(goals: Goal[], point: ReviewPoint) {
  const goal = goals.find((g) => g.id === point.exercise?.goal_id);
  return (
    goal &&
    [goal.agreement, ...(goal.personal_history?.versions ?? [])].find(
      (a) => a && a.id === point.exercise?.agreement_id,
    )
  );
}

export function reviewCandidates(match: MatchDetail, topic: string) {
  return trainingMoments(
    match,
    topic === "all" ? ["player_deaths", "objective_events"] : [topic],
  ).filter(
    (m) =>
      m.seconds >= 0 &&
      m.seconds <= match.game_duration_seconds &&
      match.timeline?.events.some(
        (e) =>
          e.event_id === m.reference_id && e.timestamp_seconds === m.seconds,
      ),
  );
}

export type ReviewGuide = NonNullable<
  import("./workspace.ts").Workspace["coach.guides"]
>[string];

export function prepareGuide(
  match: MatchDetail,
  focus: ReviewGuide["focus"],
): ReviewGuide {
  // A captured objective alone cannot establish that the player could rotate.
  const objectives = reviewCandidates(match, "objective_events");
  const deaths = reviewCandidates(match, "player_deaths");
  const candidates =
    focus === "rotations"
      ? []
      : focus === "objectives"
        ? objectives
        : focus === "survival"
          ? deaths
          : [...objectives, ...deaths];
  return {
    version: 1,
    focus,
    steps: candidates
      .sort((a, b) => a.seconds - b.seconds)
      .map((m) => ({
        seconds: Math.floor(m.seconds),
        event: m.reference_id,
      })),
  };
}
