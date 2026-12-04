import assert from "node:assert/strict";
import test from "node:test";
import { demoAt, demoProfile } from "../desktop-preview/profile.ts";
import { rankIntervalMatches, rankTrajectory } from "../lib/domain/rank.ts";

test("the packaged profile has two comparable LP movements and an unmeasured gap", () => {
  const queue = "RANKED_SOLO_5x5";
  const filters = { queue, range: "all", season: "all" } as const;
  const { history, matches } = demoProfile;
  const { points, coverageBreaks, change } = rankTrajectory(
    history,
    undefined,
    filters,
    demoAt,
  );
  assert.deepEqual(
    points.map(({ position }) => position?.leaguePoints),
    [15, 42, 23, 0],
  );
  assert.deepEqual(coverageBreaks, [
    { from: points[1].at, through: points[2].at, reason: "gap" },
  ]);
  assert.deepEqual(change, { kind: "unavailable", reason: "gap" });

  for (const [first, last, movement, matchId] of [
    [0, 1, 27, "demo-4"],
    [2, 3, -23, "demo-24"],
  ] as const) {
    const interval = history.slice(first, last + 1);
    assert.deepEqual(
      rankTrajectory(interval, undefined, filters, demoAt).change,
      {
        kind: "lp",
        value: movement,
      },
    );
    assert.deepEqual(
      rankIntervalMatches(
        matches,
        queue,
        points[first].at,
        points[last].at,
      ).map(({ match_id }) => match_id),
      [matchId],
    );
  }
  assert.deepEqual(
    rankIntervalMatches(matches, queue, points[1].at, points[2].at),
    [],
  );
});
