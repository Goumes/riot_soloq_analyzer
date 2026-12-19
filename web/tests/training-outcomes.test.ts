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

import {
  agreementSchema,
  personalGoal,
  type Agreement,
} from "../lib/domain/training-agreement.ts";
import { personalReading } from "../lib/domain/training-reading.ts";
import { reviewDefinition } from "../lib/domain/training-review.ts";
import { goalMetrics } from "../lib/domain/training-metrics.ts";
import type { MatchDetail, TimelineEvent } from "../lib/domain/types.ts";

const personal: Agreement = {
  version: 2,
  id: "decision",
  previous: null,
  effective: activation,
  terms: {
    priority: "Supervivencia sin muertes evitables",
    reason: "Reconocer el riesgo",
    situation: "Antes de pelear",
    exercise: "Avisar de la salida",
    success: "Indicar la ruta",
    reviewWhen: "Cuando haya una pelea",
    adjustWhen: "Si no hay ruta",
    closeWhen: "Cuando anticipe la salida",
    population: { queue: 420, role: "BOTTOM" },
    question: "¿Qué salida comuniqué?",
  },
};
const gold: Agreement = {
  ...personal,
  id: "gold",
  terms: {
    ...personal.terms,
    priority: "Mantener la ventaja",
    question: undefined,
    measure: {
      rule: {
        source: "metric",
        metric: "gold_delta_at_10",
        aggregate: "proportion",
        condition: { operator: "gte", value: 0, unit: "oro" },
      },
      reference: 40,
      unit: "%",
      target: { direction: "up", threshold: 5 },
      minimumGames: 2,
    },
  },
};
test("misma muestra, acuerdo cualitativo de supervivencia, medida propia y serie v1 independientes", () => {
  const rows = series(45, 35);
  const old = outcomeSchema.parse(JSON.parse(JSON.stringify(begin(rows))));
  const fresh = {
    ...personalGoal("communication", personal),
    skill: "survival",
  };
  assert.equal(startOutcome(fresh, rows, "BOTTOM", activation, "new"), null);
  assert.deepEqual(goalMetrics(fresh).metrics, []);
  assert.equal(fresh.review_after_games, undefined);
  assert.deepEqual(reviewDefinition(fresh).sections, [
    {
      kind: "reflections",
      title: personal.terms.situation,
      questions: [personal.terms.question],
    },
  ]);
  const a = personalReading(fresh.agreement!, rows);
  const b = personalReading(personalGoal("lane", gold).agreement!, rows);
  assert.equal(a.total, 20);
  assert.equal(a.summary, null);
  assert.equal(b.summary?.covered, 0);
  assert.equal(b.summary?.value, null);
  assert.equal(old.threshold, 1);
  assert.deepEqual(
    currentSamples(old, rows).map((s) =>
      s.points.reduce((n, p) => n + p.deaths!, 0),
    ),
    [50, 45, 35],
  );
  assert.equal(
    agreementSchema.safeParse({ ...personal, version: 3 }).success,
    false,
  );
  assert.equal(
    agreementSchema.safeParse({ ...personal, previous: personal.id }).success,
    false,
  );
});
test("oro al minuto diez distingue cero, tolerancia, duplicados y partida corta", () => {
  const rows = series()
    .slice(10, 14)
    .map((m, i) => ({
      ...m,
      timeline_available: true,
      timeline_valid_for_events: true,
      checkpoint_deltas: {
        10: {
          gold: [0, -200, 300, 0][i],
          cs: null,
          xp: null,
          status: "ok",
          offset_seconds: [15, -15, 16, 0][i],
        },
      },
    }));
  const r = personalReading(gold, [...rows.slice(0, 3), rows[0]]);
  assert.equal(r.total, 3);
  assert.deepEqual(r.summary, {
    numerator: 1,
    denominator: 2,
    covered: 2,
    value: 50,
    unit: "%",
  });
  assert.equal(r.observations[2].state, "missing");
  assert.match(r.observations[2].reason, /tolerancia/);
  assert.equal(
    personalReading(gold, [{ ...rows[3], game_duration_seconds: 599 }]).summary
      ?.value,
    null,
  );
  assert.equal(personalReading(gold, [rows[1]]).summary?.value, 0);
});
const dragon: Agreement = {
  ...gold,
  terms: {
    ...gold.terms,
    measure: {
      ...gold.terms.measure!,
      rule: {
        source: "events",
        aggregate: "proportion",
        reference: {
          type: "ELITE_MONSTER_KILL",
          team: "ally",
          monster: "DRAGON",
        },
        exists: {
          event: { type: "CHAMPION_KILL", team: "ally" },
          from: -60,
          through: 0,
          includeFrom: true,
          includeThrough: false,
        },
      },
    },
  },
};
function detail(events: TimelineEvent[]): MatchDetail {
  return {
    ...series()[10],
    kills: 0,
    deaths: 0,
    assists: 0,
    timeline_available: true,
    timeline_valid_for_events: true,
    timeline: {
      events,
      derived: {},
      checkpoints: {},
      player_deaths: [],
      review_sequences: [],
      data_quality: { valid_for_event_metrics: true },
      snapshots: [0, 1200].map((timestamp_seconds) => ({
        timestamp_seconds,
        snapshot_id: String(timestamp_seconds),
        player: null,
        deltas_vs_lane_opponent: null,
        team_state: { gold_diff: null },
      })),
    },
  };
}
test("cada dragón cuenta una vez con al menos una baja aliada en [−60, 0)", () => {
  const capture: TimelineEvent = {
    event_id: "d",
    type: "ELITE_MONSTER_KILL",
    monster_type: "DRAGON",
    timestamp_seconds: 400,
    killer_team_id: 100,
  };
  const kill: TimelineEvent = {
    event_id: "k",
    type: "CHAMPION_KILL",
    timestamp_seconds: 340,
    killer_team_id: 100,
    victim_team_id: 200,
  };
  const m = detail([
    capture,
    capture,
    kill,
    kill,
    { ...kill, event_id: "k2", timestamp_seconds: 390 },
    { ...capture, event_id: "d2", timestamp_seconds: 900 },
  ]);
  const r = personalReading(dragon, [m, m]);
  assert.deepEqual(r.summary, {
    numerator: 1,
    denominator: 2,
    covered: 1,
    value: 50,
    unit: "%",
  });
  assert.equal(r.observations[0].state, "observed");
  assert.deepEqual(r.observations[0].references, ["d", "d2"]);
  for (const [t, value] of [
    [339, 0],
    [340, 100],
    [399, 100],
    [400, 0],
  ]) {
    assert.equal(
      personalReading(dragon, [
        detail([capture, { ...kill, timestamp_seconds: t }]),
      ]).summary?.value,
      value,
    );
  }
  const review = reviewDefinition(personalGoal("captures", dragon));
  assert.equal(review.version, 2);
  assert.deepEqual(review.agreement.terms.measure, dragon.terms.measure);
  for (const events of [
    [capture, { ...kill, victim_team_id: undefined }],
    [{ ...capture, monster_type: undefined }],
    [{ ...capture, killer_team_id: undefined }],
  ]) {
    assert.equal(personalReading(dragon, [detail(events)]).summary?.covered, 0);
  }
  assert.equal(
    personalReading(dragon, [
      detail([
        capture,
        { ...kill, killer_team_id: undefined, killer_participant_id: 0 },
      ]),
    ]).summary?.value,
    0,
  );
  const empty = personalReading(dragon, [detail([])]);
  assert.equal(empty.summary?.value, null);
  assert.equal(empty.observations[0].state, "no-opportunity");
  const invalid = detail([]);
  invalid.timeline!.data_quality.valid_for_event_metrics = false;
  assert.equal(
    personalReading(dragon, [invalid]).observations[0].state,
    "missing",
  );
});
test("validación estricta de criterios, unidades y operaciones", () => {
  const m = gold.terms.measure!;
  for (const rule of [
    { ...m.rule, metric: "unknown" },
    { ...m.rule, expression: "eval()" },
    { ...m.rule, condition: { operator: "gte", value: 0, unit: "CS" } },
    { ...m.rule, aggregate: "script" },
  ]) {
    assert.equal(
      agreementSchema.safeParse({
        ...gold,
        terms: { ...gold.terms, measure: { ...m, rule } },
      }).success,
      false,
    );
  }
});
