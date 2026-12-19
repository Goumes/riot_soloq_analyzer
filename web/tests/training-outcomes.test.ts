import assert from "node:assert/strict";
import test from "node:test";
import type { Goal, MatchSummary } from "../lib/domain/types.ts";
import {
  currentSamples,
  outcomeReport,
  outcomeSchema,
  startOutcome,
} from "../lib/domain/training-outcomes.ts";

const goal: Goal = {
  id: "risk",
  focus: "Elegir una salida",
  role: "BOTTOM",
  status: "active",
  skill: "survival",
};
const hour = 3600000;
const start = 1700000000000;
const activation = start + 9 * 4 * hour;
function series(first = 40, second = 40) {
  return Array.from({ length: 30 }, (_, i): MatchSummary => {
    const total = i < 10 ? 50 : i < 20 ? first : second;
    return {
      match_id: "EUW1_" + (1000 + i),
      game_start_timestamp: start + i * 4 * hour,
      queue_id: 420,
      champion: "Xayah",
      role: "BOTTOM",
      patch: "16.21",
      side: "BLUE",
      win: true,
      game_duration_seconds: 1200,
      game_duration_minutes: 20,
      kills: 2,
      deaths: Math.floor(total / 10) + (i % 10 < total % 10 ? 1 : 0),
      assists: 1,
      cs: 80,
      cs_per_min: 4,
      damage_per_min: null,
      gold: null,
      turret_damage: null,
      kill_participation_percent: null,
      team_id: 100,
      participant_id: 1,
      items: [],
      data_quality: { eligible_for_coaching: true, exclusion_reasons: [] },
      timeline_available: false,
      metrics: {},
      checkpoint_deltas: {},
      evidence_version: i.toString(16).padStart(24, "0"),
    };
  });
}
function begin(rows: MatchSummary[]) {
  return startOutcome(goal, rows, "BOTTOM", activation, "start")!;
}

test("el protocolo se reabre con la misma referencia y tres ventanas disjuntas", () => {
  const rows = series();
  const outcome = begin(rows.slice(0, 10));
  const saved = outcomeSchema.parse(JSON.parse(JSON.stringify(outcome)));
  const samples = currentSamples(saved, [...rows, rows[2], rows[15]].reverse());
  assert.deepEqual(samples, currentSamples(outcome, rows));
  assert.deepEqual(
    samples.flatMap((s) => s.points.map((p) => p.id)),
    rows.map((m) => m.match_id),
  );
  assert.equal(
    outcomeSchema.safeParse({ ...saved, threshold: 0.5 }).success,
    false,
  );
  assert.equal(
    outcomeSchema.safeParse({ ...saved, unit: "muertes/10 min" }).success,
    false,
  );
  assert.equal(begin(rows.slice(0, 9)), null);
  assert.equal(
    startOutcome(
      { ...goal, skill: "vision" },
      rows,
      "BOTTOM",
      activation,
      "start",
    ),
    null,
  );
  assert.equal(startOutcome(goal, rows, "TOP", activation, "start"), null);
  const review = {
    at: rows.at(-1)!.game_start_timestamp,
    since: activation,
    action: "record",
    samples,
    exercise: "",
    request: "record",
  };
  const copy = outcomeSchema.parse({ ...saved, reviews: [review] });
  assert.deepEqual(
    outcomeReport(copy.reviews[0].samples),
    outcomeReport(samples),
  );
  samples[2].points[0] = samples[1].points[0];
  assert.equal(
    outcomeSchema.safeParse({ ...saved, reviews: [review] }).success,
    false,
  );
});

test("la referencia queda fijada aunque se importen partidas anteriores o cambien fuentes", () => {
  const rows = series();
  const outcome = begin(rows);
  const first = currentSamples(outcome, rows);
  const late = {
    ...rows[8],
    match_id: "EUW1_3200",
    game_start_timestamp: activation - 1,
  };
  assert.deepEqual(currentSamples(outcome, [...rows, late]), first);
  rows[0] = { ...rows[0], deaths: 0, evidence_version: "a".repeat(24) };
  const revised = currentSamples(outcome, rows);
  assert.equal(first[0].points[0].deaths, 5);
  assert.equal(revised[0].points[0].deaths, 0);
  assert.notDeepEqual(first[0].points[0].source, revised[0].points[0].source);
  assert.equal(
    outcomeReport(currentSamples(outcome, rows.slice(1))).result,
    "insufficient",
  );
});

test("una media muerte no alcanza el umbral y un bloque no compensa al otro", () => {
  for (const [first, second, expected] of [
    [45, 45, "below"],
    [45, 35, "mixed"],
    [40, 41, "mixed"],
    [40, 40, "repeated"],
    [0, 0, "repeated"],
    [51, 55, "below"],
  ] as const) {
    const rows = series(first, second);
    const report = outcomeReport(currentSamples(begin(rows), rows));
    assert.deepEqual(report.reductions, [
      (50 - first) / 10,
      (50 - second) / 10,
    ]);
    assert.equal(report.result, expected);
    assert.deepEqual(
      report.blocks.map((b) => b.sessions),
      [10, 10, 10],
    );
    assert.match(report.uncertainty, /sin intervalo/);
  }
});

test("distingue ceros y ausencias sin sustituir el dato perdido por la siguiente partida", () => {
  const rows = series(0, 0);
  const outcome = begin(rows);
  const extra = {
    ...rows[29],
    match_id: "EUW1_3200",
    game_start_timestamp: rows[29].game_start_timestamp + 4 * hour,
  };
  for (const deaths of [Number.NaN, -1, 0.5]) {
    const altered = rows.with(10, { ...rows[10], deaths });
    const report = outcomeReport(currentSamples(outcome, [...altered, extra]));
    assert.equal(report.result, "insufficient");
    assert.equal(report.blocks[1].games, 10);
    assert.equal(report.blocks[1].valid, 9);
    assert.equal(report.blocks[1].mean, 0);
    assert.equal(report.reductions[0], null);
    assert.equal(
      report.blocks[2].citations.at(-1)?.match_id,
      rows[29].match_id,
    );
  }
  const empty = outcomeReport(currentSamples(outcome, rows.slice(0, 10)));
  assert.equal(empty.blocks[2].mean, null);
  assert.equal(empty.result, "insufficient");
});

test("una sesión compartida o un único día de práctica en una sesión impiden calificar la repetición", () => {
  const rows = series();
  const outcome = begin(rows);
  rows[20].game_start_timestamp -= 1;
  let report = outcomeReport(currentSamples(outcome, rows));
  assert.equal(report.result, "dependent");
  assert.equal(report.sharedSession, true);
  for (let i = 20; i < 30; i++)
    rows[i].game_start_timestamp = start + 80 * hour + (i - 20) * hour;
  report = outcomeReport(currentSamples(outcome, rows));
  assert.equal(report.sharedSession, false);
  assert.equal(report.blocks[2].sessions, 1);
  assert.equal(report.result, "dependent");
});

test("excluye partidas ajenas al rol y campeón, colas desconocidas, remakes y duración inválida", () => {
  const rows = series();
  const outcome = startOutcome(
    { ...goal, champion: "Xayah" },
    rows,
    "BOTTOM",
    activation,
    "start",
  )!;
  const changed = rows.map((m, i) => {
    if (i === 10) return { ...m, queue_id: undefined };
    if (i === 11) return { ...m, queue_id: 440 };
    if (i === 12) return { ...m, champion: "Ashe" };
    if (i === 13) return { ...m, role: "TOP" };
    if (i === 14) return { ...m, game_duration_seconds: 0 };
    if (i === 15)
      return {
        ...m,
        game_duration_seconds: 250,
        data_quality: {
          eligible_for_coaching: false,
          exclusion_reasons: ["remake_candidate"],
        },
      };
    return m;
  });
  const result = outcomeReport(currentSamples(outcome, changed));
  assert.equal(result.result, "insufficient");
  assert.equal(result.blocks[1].excluded, 4);
  assert.equal(result.blocks[2].valid, 4);
  assert.deepEqual(result.blocks[1].champions, ["Xayah"]);
});
