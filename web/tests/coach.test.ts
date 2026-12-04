import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { defaultContext, normalizeMatch } from "../lib/domain/importer.ts";
import { normalizeRiotMatch } from "../lib/domain/riot-normalizer.ts";
import type {
  Annotation,
  CoachingContext,
  MatchDetail,
  MatchSummary,
  Player,
} from "../lib/domain/types.ts";
import { coachPacket } from "../lib/server/coach.ts";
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
