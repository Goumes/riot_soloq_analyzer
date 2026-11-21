import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  canonicalRiotJson,
  normalizeRiotMatch,
} from "../lib/domain/riot-normalizer.ts";
import type { Player } from "../lib/domain/types.ts";

type Row = Record<string, unknown>;
const object = (v: unknown): Row => v as Row;
const list = (v: unknown): Row[] => v as Row[];
const fixture = JSON.parse(
  readFileSync(new URL("./fixtures/riot-parity.json", import.meta.url), "utf8"),
);
const player: Player = {
  riot_id: "Synthetic#TEST",
  puuid: "player-1",
  platform: "euw1",
  regional_routing: "europe",
};
function input() {
  return {
    match: structuredClone(fixture.raw_match),
    timeline: structuredClone(fixture.raw_timeline),
  };
}
async function normalized() {
  const f = input();
  return normalizeRiotMatch(f.match, f.timeline, player);
}

test("Match-V5 scoreboard metrics match the Python v3 reference", async () => {
  const match = await normalized();
  for (const [key, expected] of Object.entries(fixture.expected.match))
    assert.deepEqual(match[key], expected, key);
  assert.equal(match.extractor_version, "web-3.0.0");
});

test("percentage rounding matches Python at an exact halfway boundary", async () => {
  const f = input();
  f.match.info.participants[0].kills = 17;
  f.match.info.participants[1].kills = 15;
  const match = await normalizeRiotMatch(f.match, null, player);
  assert.equal(match.kill_participation_percent, 53.12);
});

test("canonical event hashes and snapshots preserve Python evidence identities", async () => {
  const match = await normalized(),
    timeline = object(match.timeline);
  const ids = Object.fromEntries(
    list(timeline.events).map((e) => [
      `${e.type}:${e.timestamp_seconds}`,
      e.event_id,
    ]),
  );
  const expectedIds = Object.fromEntries(
    Object.entries(fixture.expected.event_ids).map(([key, value]) => [
      key.replace(/\.0$/, ""),
      value,
    ]),
  );
  assert.deepEqual(ids, expectedIds);
  assert.equal(
    list(timeline.snapshots)[10].snapshot_id,
    "EUW1_9876543210:snapshot:600000",
  );
  assert.equal(
    canonicalRiotJson({ z: "Ñ\u007f😀", a: [true, null, 3] }),
    '{"a":[true,null,3],"z":"\\u00d1\\u007f\\ud83d\\ude00"}',
  );
});

test("death states strictly precede/follow the death even when a frame is simultaneous", async () => {
  const timeline = object((await normalized()).timeline);
  for (let i = 0; i < list(timeline.player_deaths).length; i++) {
    const death = list(timeline.player_deaths)[i];
    for (const [key, expected] of Object.entries(
      fixture.expected.player_deaths[i],
    ))
      assert.deepEqual(death[key], expected, `death ${i}: ${key}`);
    assert.ok((object(death.state_before).offset_seconds as number) < 0);
    assert.ok((object(death.state_after).offset_seconds as number) > 0);
    assert.equal("death_context" in death, false);
  }
  assert.deepEqual(timeline.derived, fixture.expected.derived);
  assert.deepEqual(timeline.data_quality, fixture.expected.data_quality);
});

test("checkpoints and post-advantage sequences match Python including inner-window resources", async () => {
  const timeline = object((await normalized()).timeline);
  assert.deepEqual(timeline.checkpoints, fixture.expected.checkpoints);
  assert.deepEqual(
    timeline.review_sequences,
    fixture.expected.review_sequences,
  );
  const structure = list(timeline.events).find(
    (e) => e.type === "BUILDING_KILL",
  )!;
  assert.equal(structure.relation, "ALLY");
  assert.equal(structure.killer_team_id, 100);
  assert.equal(structure.killer_participant_id, 0);
  for (const sequence of list(timeline.review_sequences))
    assert.equal(sequence.causality_established, false);
});

test("unavailable timeline remains null rather than zero deaths", async () => {
  const f = input(),
    match = await normalizeRiotMatch(f.match, null, player);
  assert.equal(match.timeline, null);
  assert.equal(match.deaths, 3);
});

test("unrecognized team positions fall back to a recognized individual position", async () => {
  const { match } = input();
  const selected = match.info.participants.find(
    (participant: Row) => participant.puuid === player.puuid,
  );
  selected.teamPosition = "NONE";
  selected.individualPosition = "BOTTOM";
  const normalized = await normalizeRiotMatch(match, null, player);
  assert.equal(normalized.role, "BOTTOM");
  assert.equal(normalized.role_source, "individualPosition");

  selected.individualPosition = "UNSELECTED";
  const noRole = await normalizeRiotMatch(match, null, player);
  assert.equal(noRole.role, "UNKNOWN");
  assert.equal(noRole.role_source, null);
  assert.equal(noRole.lane_opponent, null);
});

test("timeline identity must match requested match before accepting evidence", async () => {
  const f = input();
  f.timeline.metadata.matchId = "EUW1_111";
  await assert.rejects(
    normalizeRiotMatch(f.match, f.timeline, player),
    /timeline.*match_id/,
  );
});

test("wrong account, wrong platform and duplicate participant identities are rejected", async () => {
  const f = input();
  await assert.rejects(
    normalizeRiotMatch(f.match, f.timeline, { ...player, puuid: "unknown" }),
    /participante/,
  );
  await assert.rejects(
    normalizeRiotMatch(f.match, f.timeline, { ...player, platform: "na1" }),
    /plataforma/,
  );
  f.match.info.participants[1].participantId = 1;
  await assert.rejects(
    normalizeRiotMatch(f.match, f.timeline, player),
    /identidades/,
  );
});

test("duplicate raw events are removed without changing IDs or scoreboard reconciliation", async () => {
  const f = input(),
    frame = f.timeline.info.frames.find((frame: Row) =>
      list(frame.events).some((e) => e.type === "CHAMPION_KILL"),
    );
  frame.events.push(
    structuredClone(frame.events.find((e: Row) => e.type === "CHAMPION_KILL")),
  );
  const timeline = object(
    (await normalizeRiotMatch(f.match, f.timeline, player)).timeline,
  );
  assert.equal(object(timeline.data_quality).duplicate_events_removed, 1);
  assert.equal(object(timeline.data_quality).valid_for_event_metrics, true);
  assert.equal(list(timeline.player_deaths).length, 3);
  assert.deepEqual(
    list(timeline.events).map((e) => e.event_id),
    list(object((await normalized()).timeline).events).map((e) => e.event_id),
  );
});

test("a mismatch on any other participant invalidates event metrics", async () => {
  const f = input();
  f.match.info.participants[4].kills += 1;
  const timeline = object(
      (await normalizeRiotMatch(f.match, f.timeline, player)).timeline,
    ),
    quality = object(timeline.data_quality);
  assert.equal(quality.event_counts_match_scoreboard, true);
  assert.equal(quality.all_participants_match_scoreboard, false);
  assert.equal(quality.valid_for_event_metrics, false);
  assert.equal(list(quality.participant_count_mismatches)[0].participant_id, 5);
});

test("missing CS and incomplete team snapshots remain null", async () => {
  const f = input();
  delete f.match.info.participants[0].neutralMinionsKilled;
  delete f.timeline.info.frames[10].participantFrames["2"];
  const match = await normalizeRiotMatch(f.match, f.timeline, player),
    snapshot = list(object(match.timeline).snapshots)[10];
  assert.equal(match.cs, null);
  assert.equal(match.cs_per_min, null);
  assert.equal(object(snapshot.team_state).ally_gold, null);
  assert.equal(object(snapshot.team_state).gold_diff, null);
});

test("checkpoint beyond match duration is unavailable even with a later frame", async () => {
  const f = input();
  f.match.info.gameDuration = 1136;
  const timeline = object(
      (await normalizeRiotMatch(f.match, f.timeline, player)).timeline,
    ),
    cp = object(object(timeline.checkpoints)["20"]);
  assert.equal(cp.status, "match_ended_before_checkpoint");
  assert.equal(cp.sample, null);
  assert.equal(object(timeline.derived).post_20_exposure_seconds, 0);
});

test("no unique lane opponent leaves matchup deltas and checkpoints unavailable", async () => {
  const f = input();
  f.match.info.participants[6].teamPosition = "BOTTOM";
  const match = await normalizeRiotMatch(f.match, f.timeline, player),
    timeline = object(match.timeline);
  assert.equal(match.lane_opponent, null);
  assert.equal(match.deltas_vs_lane_opponent, null);
  assert.equal(
    object(object(timeline.checkpoints)["10"]).status,
    "insufficient_samples",
  );
  assert.equal(object(object(timeline.checkpoints)["10"]).sample, null);
});

test("missing endpoint time coverage invalidates event rates without fabricating events", async () => {
  const f = input();
  f.timeline.info.frames.pop();
  const timeline = object(
    (await normalizeRiotMatch(f.match, f.timeline, player)).timeline,
  );
  assert.equal(object(timeline.data_quality).complete_time_coverage, false);
  assert.equal(object(timeline.data_quality).valid_for_event_metrics, false);
});

test("resource evidence never counts pre-anchor farming as post-advantage activity", async () => {
  const f = input();
  const relocatedEvents = f.timeline.info.frames
    .filter((frame: Row) =>
      [960000, 1020000].includes(frame.timestamp as number),
    )
    .flatMap((frame: Row) => list(frame.events));
  f.timeline.info.frames = f.timeline.info.frames.filter(
    (frame: Row) => ![960000, 1020000].includes(frame.timestamp as number),
  );
  f.timeline.info.frames.at(-1).events.push(...relocatedEvents);
  const timeline = object(
    (await normalizeRiotMatch(f.match, f.timeline, player)).timeline,
  );
  const cluster = list(timeline.review_sequences).find(
    (s) => s.anchor_type === "FAVORABLE_KILL_SEQUENCE",
  )!;
  assert.equal(cluster.resource_change_interval_seconds, null);
  assert.deepEqual(cluster.sampled_resource_changes, {
    cs: null,
    total_gold: null,
    damage_to_champions: null,
  });
});
