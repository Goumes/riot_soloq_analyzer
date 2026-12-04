import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  defaultContext,
  normalizeMatch,
  parseDocument,
} from "../lib/domain/importer.ts";
import { normalizeRiotMatch } from "../lib/domain/riot-normalizer.ts";
import type {
  Annotation,
  CoachingContext,
  MatchDetail,
  MatchSummary,
  Player,
} from "../lib/domain/types.ts";
import { coachPacket } from "../lib/server/coach.ts";
import { coachingEvidence } from "../lib/server/coach-context.ts";
import { metricComparison } from "../lib/domain/evolution.ts";
import { trainingMetric } from "../lib/domain/training-metrics.ts";
import type { Repository } from "../lib/server/repository.ts";

const fixture = JSON.parse(
  readFileSync(new URL("./fixtures/riot-parity.json", import.meta.url), "utf8"),
);
const player: Player = {
  riot_id: "Synthetic#TEST",
  puuid: "player-1",
  platform: "euw1",
  regional_routing: "europe",
};
const basePromise = normalizeRiotMatch(
  fixture.raw_match,
  fixture.raw_timeline,
  player,
).then((raw) => normalizeMatch(raw, player));
async function detailed(): Promise<MatchDetail> {
  return structuredClone(await basePromise);
}
async function store(
  details?: MatchDetail[],
  context?: CoachingContext,
  annotations: Annotation[] = [],
) {
  const records = details ?? [await detailed()];
  const coaching = context ?? defaultContext(player);
  return {
    listMatches: async () =>
      records
        .slice()
        .sort((a, b) => b.game_start_timestamp - a.game_start_timestamp),
    context: async () => coaching,
    match: async (id: string) => records.find((m) => m.match_id === id) ?? null,
    player: async () => player,
    listAnnotations: async () => annotations,
    listSessions: async () => [],
  } as unknown as Repository;
}
async function prior(
  id: number,
  timestamp: number,
  changes: Partial<MatchSummary> = {},
): Promise<MatchDetail> {
  return {
    ...(await detailed()),
    match_id: `EUW1_${id}`,
    timeline: null,
    timeline_available: false,
    game_start_timestamp: timestamp,
    ...changes,
  };
}

function context(): CoachingContext {
  const value = defaultContext(player);
  value.active_goals = [
    {
      id: "active",
      status: "active",
      focus: "Review",
      after_game_start_timestamp: 0,
      review_after_games: 5,
    },
    { id: "paused", status: "paused", focus: "Pause" },
  ];
  return value;
}

test("explicitly empty goal selection stays empty while full historical context is preserved", async () => {
  const packet = await coachPacket(await store(undefined, context()), {
    goal_ids: [],
  });
  assert.deepEqual(packet.active_goals, []);
  assert.deepEqual(packet.goal_progress, []);
  assert.deepEqual(packet.selection.goal_ids, []);
  assert.equal(packet.context!.active_goals.length, 2);
});

test("undefined goal selection defaults to active goals and unknown references fail", async () => {
  const repo = await store(undefined, context());
  const packet = await coachPacket(repo, {});
  assert.deepEqual(
    packet.active_goals.map((g) => g.id),
    ["active"],
  );
  await assert.rejects(
    coachPacket(repo, { goal_ids: ["missing"] }),
    /objetivos.*no existe/,
  );
  await assert.rejects(coachPacket(repo, { match_ids: [] }), /al menos una/);
  await assert.rejects(
    coachPacket(repo, { match_ids: ["EUW1_404"] }),
    /al menos una|no está disponible/,
  );
});

test("comparison uses earlier same-champion, same-role and same-patch reference only", async () => {
  const selected = await detailed();
  selected.game_start_timestamp = 3000;
  const records = [
    selected,
    await prior(1, 2000),
    await prior(2, 1000, { patch: "16.20" }),
    await prior(3, 2500, { champion: "Tristana" }),
    await prior(4, 2200, { role: "JUNGLE" }),
    await prior(5, 4000),
  ];
  const packet = await coachPacket(await store(records), {
    match_ids: [selected.match_id],
  });
  const comparison = packet.selection.comparison;
  assert.deepEqual(comparison.current.match_ids, [selected.match_id]);
  assert.deepEqual(comparison.reference.match_ids, ["EUW1_1"]);
  assert.equal(comparison.scope.champion, "Xayah");
  assert.equal(comparison.scope.selected_patch, "16.21");
  assert.equal(comparison.scope.reference_patch_policy, "same_patch");
  assert.deepEqual(comparison.scope.roles, ["BOTTOM"]);
  assert.equal(comparison.overlap, 0);
});

test("the coach comparison leaves checkpoint changes unavailable when the reference lacks evidence", async () => {
  const selected = await detailed();
  selected.game_start_timestamp = 3000;
  const earlier = await prior(1, 2000);
  const key = "gold_delta_at_14";
  assert.equal(earlier.metrics[key], 0);
  const packet = await coachPacket(await store([selected, earlier]), {
    match_ids: [selected.match_id],
  });
  const comparison = packet.selection.comparison;
  assert.equal(packet.selection.cohort.metrics[key].n, 1);
  assert.equal(comparison.current.metrics[key].mean, 0);
  assert.equal(comparison.reference.metrics[key].n, 0);
  assert.equal(comparison.reference.metrics[key].mean, null);
  assert.equal(comparison.delta[key], null);
});

test("Evolution and the Coach exclude the same unsupported samples from a v3 import", async () => {
  const timeline = structuredClone(fixture.raw_timeline);
  const frame = timeline.info.frames.find(
    (sample: { timestamp: number }) => sample.timestamp === 900_000,
  );
  assert.ok(frame);
  frame.timestamp = 916_000;
  const raw = await normalizeRiotMatch(fixture.raw_match, timeline, player);
  const [selected] = parseDocument({
    schema_version: 3,
    player,
    matches: [
      {
        ...raw,
        game_start_timestamp: 3000,
        cs_per_min: -1,
        kill_participation_percent: 110,
        gold_per_min: -1,
        vision_score: -1,
      },
    ],
  }).matches;
  const reference = {
    ...(await detailed()),
    match_id: "EUW1_12",
    game_start_timestamp: 2000,
  };
  assert.equal(selected.timeline_valid_for_events, true);
  assert.equal(selected.checkpoint_deltas[15].offset_seconds, 16);
  assert.equal(selected.metrics.gold_delta_at_15, 0);
  assert.equal(selected.metrics.cs_per_min, -1);
  assert.equal(selected.metrics.kill_participation_percent, 110);

  const repo = await store([selected, reference]);
  const packet = await coachPacket(repo, { match_ids: [selected.match_id] });
  const evidence = await coachingEvidence(repo, selected.match_id);
  assert.ok(evidence);
  const contextMetrics = evidence.match.metrics as MatchSummary["metrics"];
  const { cohort, comparison } = packet.selection;
  for (const [key, expected] of [
    ["gold_delta_at_10", 0],
    ["gold_delta_at_15", null],
    ["cs_per_min", null],
    ["kill_participation_percent", null],
    ["gold_per_min", null],
    ["vision_score", null],
  ] as const) {
    const n = expected === null ? 0 : 1;
    const definition = trainingMetric(key);
    if (definition) {
      const current = metricComparison(
        [selected, reference],
        definition,
        1,
        "mean",
      ).current;
      assert.equal(current.n, n, key);
      assert.equal(current.value, expected, key);
    }
    assert.equal(cohort.metrics[key].n, n, key);
    assert.equal(cohort.metrics[key].mean, expected, key);
    assert.equal(comparison.current.metrics[key].n, n, key);
    assert.equal(comparison.current.metrics[key].mean, expected, key);
    assert.equal(packet.match_briefs[0].metrics[key], expected, key);
    assert.equal(contextMetrics[key], expected, key);
    if (!n) assert.equal(comparison.delta[key], null, key);
  }
  assert.equal(
    metricComparison(
      [selected, reference],
      trainingMetric("vision_score_per_min")!,
      1,
      "mean",
    ).current.n,
    0,
  );
  assert.equal(packet.match_briefs[0].gold_per_min, null);
  assert.equal(packet.match_briefs[0].vision_score, null);
  assert.equal(packet.match_briefs[0].cs_per_min, null);
  assert.equal(evidence.match.kill_participation_percent, null);
  assert.equal(packet.match_briefs[0].checkpoint_deltas[15].gold, null);
  assert.equal(packet.match_briefs[0].checkpoint_deltas[15].offset_seconds, 16);
  assert.equal(selected.checkpoint_deltas[15].gold, 0);
});

test("patch relaxation is explicit and never mixes another champion or later matches", async () => {
  const selected = await detailed();
  selected.game_start_timestamp = 3000;
  const records = [
    selected,
    await prior(1, 1000, { patch: "16.20" }),
    await prior(2, 2000, { champion: "Tristana" }),
    await prior(3, 4000),
  ];
  const comparison = (
    await coachPacket(await store(records), { match_ids: [selected.match_id] })
  ).selection.comparison;
  assert.deepEqual(comparison.reference.match_ids, ["EUW1_1"]);
  assert.equal(
    comparison.scope.reference_patch_policy,
    "relaxed_no_same_patch_reference",
  );
  assert.ok(comparison.warnings.some((text) => text.includes("parche")));
  assert.equal(comparison.scope.champion, "Xayah");
});

test("no eligible earlier reference reports an insufficient comparison instead of zero performance", async () => {
  const packet = await coachPacket(await store(), {});
  assert.equal(packet.selection.comparison.status, "insufficient_groups");
  assert.equal(packet.selection.comparison.reference.n, 0);
  assert.equal(packet.selection.comparison.reference.winrate, null);
  assert.equal(packet.selection.comparison.reference.death_rates.post20, null);
});

test("early and late death candidates include resolvable event and temporal evidence", async () => {
  const packet = await coachPacket(await store(), {});
  assert.ok(
    packet.death_review_candidates.some(
      (d) => d.selection_reason === "first_ten_minutes",
    ),
  );
  assert.ok(
    packet.death_review_candidates.some(
      (d) => d.selection_reason === "short_interval_or_late_death",
    ),
  );
  const eventIds = new Set(Object.keys(packet.evidence.events)),
    snapshotIds = new Set(Object.keys(packet.evidence.snapshots));
  function refs(value: unknown): void {
    if (Array.isArray(value)) {
      value.forEach(refs);
      return;
    }
    if (!value || typeof value !== "object") return;
    for (const [key, item] of Object.entries(value)) {
      if (
        (key === "event_id" || key.endsWith("_event_id")) &&
        typeof item === "string"
      )
        assert.ok(eventIds.has(item), `${key}: ${item}`);
      if (
        (key.endsWith("event_ids") || key.includes("event_ids_")) &&
        Array.isArray(item)
      )
        for (const id of item) assert.ok(eventIds.has(id), `${key}: ${id}`);
      if (key === "snapshot_id" && typeof item === "string")
        assert.ok(snapshotIds.has(item), item);
      refs(item);
    }
  }
  refs(packet.review_sequences);
  refs(packet.death_review_candidates);
  const early = packet.death_review_candidates.find(
    (d) => d.selection_reason === "first_ten_minutes",
  )!;
  assert.equal(early.timestamp_seconds, 600);
  assert.equal("damage_details" in early, false);
  assert.ok(
    packet.evidence_limits.some((text) => text.includes("contexto declarado")),
  );
});

test("unreconciled or incomplete timelines provide no automatic sequence or death diagnoses", async () => {
  const detail = await detailed();
  detail.timeline!.data_quality.valid_for_event_metrics = false;
  const packet = await coachPacket(await store([detail]), {});
  assert.deepEqual(packet.review_sequences, []);
  assert.deepEqual(packet.death_review_candidates, []);
  assert.deepEqual(packet.evidence.events, {});
  assert.equal(
    packet.timeline_quality[0].status,
    "unreconciled_or_incomplete_timeline",
  );
});

test("the Coach rejects stored candidates when a legacy scoreboard disagrees on kills or assists", async () => {
  const match = await detailed();
  for (const key of ["kills", "assists"] as const) {
    const changed = { ...match, [key]: match[key] + 1 };
    const packet = await coachPacket(await store([changed]), {});
    assert.deepEqual(packet.review_sequences, []);
    assert.deepEqual(packet.death_review_candidates, []);
    assert.equal(packet.timeline_quality[0].exclusion_reason, "scoreboard");
    assert.equal(packet.match_briefs[0][key], changed[key]);
    const normalized = normalizeMatch(changed, player);
    assert.equal(normalized.timeline_valid_for_events, false);
    assert.equal(normalized[key], changed[key]);
    assert.deepEqual(
      normalized.timeline?.review_sequences,
      match.timeline?.review_sequences,
    );
  }
});
