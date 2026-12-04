import assert from "node:assert/strict";
import test from "node:test";
import {
  mergeRankHistory,
  normalizeRankSnapshot,
  rankIntervalMatches,
  rankLabel,
  rankTrajectory,
  RANK_SOURCE,
  type RankQueue,
} from "../lib/domain/rank.ts";
import type { JsonRecord } from "../lib/domain/types.ts";

const now = Date.parse("2026-11-21T16:00:00Z");
const solo: RankQueue = "RANKED_SOLO_5x5";
const flex: RankQueue = "RANKED_FLEX_SR";
const filters = { queue: solo, range: "all", season: "all" } as const;
const entry = (
  queueType: RankQueue,
  tier: string,
  rank: string,
  leaguePoints: number,
  wins = 12,
) => ({ queueType, tier, rank, leaguePoints, wins, losses: 8 });
const snap = (time: string, ...entries: JsonRecord[]) => {
  const normalized = normalizeRankSnapshot(entries, time);
  assert.ok(normalized);
  return normalized;
};
const read = (history: JsonRecord[], selection = filters, platform = "euw1") =>
  rankTrajectory(history, platform, selection, now);

test("validates Riot rank records and records an explicit unranked observation", () => {
  assert.equal(normalizeRankSnapshot({}, "2026-11-18T10:00:00Z"), null);
  assert.equal(
    normalizeRankSnapshot(
      [entry(solo, "SILVER", "X", 12)],
      "2026-11-18T10:00:00Z",
    ),
    null,
  );
  assert.equal(
    normalizeRankSnapshot(
      [entry(solo, "SILVER", "I", 1.2)],
      "2026-11-18T10:00:00Z",
    ),
    null,
  );
  const none = read([snap("2026-11-18T10:00:00Z")]);
  assert.equal(none.latest?.status, "unranked");
  assert.equal(none.latest?.level, null);
  assert.equal(none.change.kind, "unavailable");
  assert.equal(
    read([{ observed_at: "2026-11-18", tier: "DIAMOND" }]).latest,
    null,
  );
});

test("preserves legacy rows at a common time and separates Solo/Duo and Flex", () => {
  const observed_at = "2026-11-18T11:00:00Z";
  const soloRow = { observed_at, ...entry(solo, "GOLD", "I", 0) };
  const flexRow = { observed_at, ...entry(flex, "SILVER", "II", 20) };
  const legacy = { unknown: true };
  const combined = mergeRankHistory(
    [soloRow, legacy],
    [flexRow, { ...soloRow }],
  );
  assert.equal(combined.length, 3);
  assert.equal(read(combined).latest?.position?.leaguePoints, 0);
  assert.equal(read(combined).latest?.source, "backup");
  assert.equal(
    rankTrajectory(combined, "euw1", { ...filters, queue: flex }, now).latest
      ?.position?.tier,
    "SILVER",
  );
  assert.equal(
    read([...combined, { ...soloRow, leaguePoints: 8 }]).latest?.status,
    "unknown",
  );
});

test("same-instant provenance is stable across observation and backup order", () => {
  const observed_at = "2026-11-18T11:00:00Z";
  const observedPosition = entry(solo, "GOLD", "I", 0);
  const observation = snap(observed_at, observedPosition);
  const legacy = { observed_at, ...observedPosition };
  for (const history of [
    [observation, legacy],
    [legacy, observation],
  ]) {
    const trajectory = read(history);
    assert.equal(trajectory.points.length, 1);
    assert.equal(trajectory.latest?.source, "riot");
    assert.equal(trajectory.latest?.position?.leaguePoints, 0);
  }
  const conflict = { ...legacy, leaguePoints: 12 };
  for (const history of [
    [observation, conflict],
    [conflict, observation],
  ]) {
    const { latest } = read(history);
    assert.equal(latest?.hasMixedSources, true);
    assert.equal(latest?.status, "unknown");
    assert.equal(latest?.position, null);
  }
});

test("compares LP in a division and reports promotions as a position change", () => {
  const history = [
    snap("2026-11-16T14:00:00Z", entry(solo, "GOLD", "II", 26)),
    snap("2026-11-17T14:00:00Z", entry(solo, "GOLD", "II", 55, 14)),
  ];
  assert.deepEqual(read(history).change, { kind: "lp", value: 29 });
  const promoted = read([
    ...history,
    snap("2026-11-19T14:00:00Z", entry(solo, "GOLD", "I", 8, 17)),
  ]);
  assert.deepEqual(promoted.change, {
    kind: "position",
    direction: "up",
    from: "Oro II",
    to: "Oro I",
  });
  assert.equal(rankLabel(promoted.peak!.position), "Oro I");
  assert.equal(promoted.peak?.position.leaguePoints, 8);
  assert.equal(promoted.latest?.source, "riot");
});

test("preserves gaps, unranked transitions and Riot resets instead of interpolating", () => {
  const gap = read([
    snap("2026-10-01T12:00:00Z", entry(solo, "GOLD", "I", 56)),
    snap("2026-11-01T12:00:00Z", entry(solo, "GOLD", "I", 12)),
  ]);
  assert.equal(gap.points[1].breakBefore, "gap");
  assert.deepEqual(gap.coverageBreaks, [
    { from: gap.points[0].at, through: gap.points[1].at, reason: "gap" },
  ]);
  assert.deepEqual(gap.change, { kind: "unavailable", reason: "gap" });
  const reset = [
    snap("2026-04-27T12:00:00Z", entry(solo, "CHALLENGER", "I", 623)),
    snap("2026-04-30T12:00:00Z", entry(solo, "MASTER", "I", 0, 13)),
  ];
  const acrossReset = read(reset);
  assert.deepEqual(acrossReset.coverageBreaks, [
    {
      from: acrossReset.points[0].at,
      through: acrossReset.points[1].at,
      reason: "riot_reset",
    },
  ]);
  assert.deepEqual(acrossReset.change, {
    kind: "unavailable",
    reason: "riot_reset",
  });
  assert.deepEqual(read(reset, filters, "kr").coverageBreaks, []);
  const unranked = read([
    ...reset,
    { observed_at: "2026-05-01T12:00:00Z", source: RANK_SOURCE, entries: [] },
  ]);
  assert.equal(unranked.latest?.status, "unranked");
  assert.deepEqual(unranked.change, {
    kind: "unavailable",
    reason: "rank_missing",
  });
});

test("displays only discontinuities with both endpoints in the selected queue and window", () => {
  const history = [
    { observed_at: "2026-07-26T12:00:00Z", ...entry(solo, "SILVER", "I", 20) },
    snap(
      "2026-11-01T12:00:00Z",
      entry(solo, "SILVER", "I", 0),
      entry(flex, "GOLD", "I", 14),
    ),
    snap(
      "2026-11-15T12:00:00Z",
      entry(solo, "SILVER", "I", 35),
      entry(flex, "GOLD", "I", 20),
    ),
  ];
  assert.equal(read(history).coverageBreaks.length, 1);
  for (const selection of [
    { ...filters, range: "30d" as const },
    { ...filters, season: "2026-3" },
    { ...filters, queue: flex },
  ]) {
    const selected = rankTrajectory(history, "euw1", selection, now);
    assert.equal(selected.points.length, 2);
    assert.equal(selected.points[0].breakBefore, null);
    assert.deepEqual(selected.coverageBreaks, []);
  }
});

test("seasons use Riot's published windows and exclude ambiguous transition days", () => {
  const history = [
    snap("2026-07-26T12:00:00Z", entry(solo, "SILVER", "I", 20)),
    snap("2026-07-29T12:00:00Z", entry(solo, "SILVER", "I", 35)),
    snap("2026-07-30T12:00:00Z", entry(solo, "SILVER", "I", 40)),
  ];
  assert.deepEqual(
    read(history).points.map((point) => point.season),
    ["2026-2", null, "2026-3"],
  );
  assert.equal(read(history).points[2].breakBefore, null);
  assert.equal(
    rankTrajectory(history, "euw1", { ...filters, season: "2026-3" }, now)
      .points.length,
    1,
  );
  const recent = rankTrajectory(
    history,
    "euw1",
    { ...filters, range: "30d" },
    now,
  );
  assert.equal(recent.points.length, 0);
  assert.equal(recent.latest?.position?.leaguePoints, 40);
});

test("links only distinct matches of the selected queue that ended inside the observed interval", () => {
  const start = Date.parse("2026-11-09T10:00:00Z");
  const end = start + 4_000_000;
  const game = (
    match_id: string,
    queue_id: number,
    game_end_timestamp: number,
  ) => ({
    match_id,
    queue_id,
    game_end_timestamp,
    game_start_timestamp: game_end_timestamp - 900_000,
    game_duration_seconds: 900,
  });
  const included = game("EUW1_11", 440, end);
  assert.deepEqual(
    rankIntervalMatches(
      [
        included,
        included,
        game("EUW1_12", 440, start),
        game("EUW1_13", 440, end + 1),
        game("EUW1_14", 420, end),
        game("EUW1_15", 450, end),
      ],
      flex,
      start,
      end,
    ).map((match) => match.match_id),
    ["EUW1_11"],
  );
});
