import test from "node:test";
import assert from "node:assert/strict";
import {
  learningEvidence,
  type Observation,
} from "../lib/domain/learning-evidence.ts";

const context = {
  skill: "freeze",
  situation: "under_tower",
  role: "MIDDLE",
  champion: "Ahri",
  patch: "16.21",
  agreement: "v2",
};
const sample: Observation = {
  ...context,
  version: 1,
  profile: "A",
  match_id: "one",
  seconds: 0,
  kind: "first",
  revision: 1,
  source: "current",
  declaration: "Podía mantener la oleada",
  justification: "Identificó el exceso de súbditos",
  method: "question",
  assistance: "none",
  knowledge: "yes",
  recognition: "yes",
  decision: "unknown",
  execution: "unknown",
};
const matches = ["one", "two", "three"].map((match_id) => ({
  ...context,
  match_id,
  game_duration_seconds: 1800,
  evidence_version: "current",
}));
function read(...rows: Observation[]) {
  return learningEvidence("A", context, matches, rows);
}

test("una pista rectificada sustituye el reconocimiento autónomo incluso al reabrir y reintentar", () => {
  const assisted: Observation = {
    ...sample,
    kind: "correction",
    revision: 2,
    assistance: "hint",
  };
  const revisit: Observation = { ...sample, kind: "revisit", revision: 3 };
  assert.equal(read(revisit).autonomousRecognition.evaluated, 0);
  assert.equal(read(assisted).excluded.unverified, 1);
  const result = read(assisted, sample, assisted, revisit, {
    ...sample,
    profile: "B",
    revision: 3,
  });
  assert.equal(result.comparable.length, 1);
  assert.equal(result.assistedRecognition.favorable, 1);
  assert.equal(result.autonomousRecognition.favorable, null);
  assert.equal(result.execution.evaluated, 0);
  assert.equal(
    read(sample, { ...sample, kind: "correction", revision: 2, source: "old" })
      .excluded.unverified,
    1,
  );
  assert.equal(
    read(sample, { ...sample, assistance: "hint" }).excluded.conflict,
    1,
  );
  assert.equal(read({ ...sample, match_id: "absent" }).excluded.unverified, 1);
});

test("transferencia distingue cero aciertos, ayuda y falta de ocasiones sin inferir causalidad", () => {
  const missed: Observation = {
    ...sample,
    execution: "no",
    assistance: "hint",
  };
  assert.equal(read().execution.favorable, null);
  const one = read(missed, missed);
  assert.equal(one.execution.favorable, 0);
  assert.equal(one.suggestion, null);
  const result = read(
    missed,
    { ...missed, match_id: "two", assistance: "none" },
    { ...sample, match_id: "three", recognition: "no", execution: "yes" },
  );
  assert.equal(result.execution.evaluated, 3);
  assert.equal(result.execution.favorable, 1);
  assert.equal(result.autonomousRecognition.evaluated, 2);
  assert.equal(result.assistedRecognition.favorable, 1);
  assert.match(result.suggestion!, /no identifican la causa/);
  for (const key of [
    "role",
    "champion",
    "patch",
    "agreement",
    "situation",
  ] as const) {
    const changed = read(missed, {
      ...missed,
      match_id: "two",
      [key]: "other",
    });
    assert.equal(changed.excluded.context, 1);
    assert.equal(changed.suggestion, null);
  }
});

test("experimento B · señales adicionales que distinguen explicaciones rivales", (t) => {
  // Hold all other facts fixed. Only measurements enter each projection.
  const scene = {
    damage: { seconds: 753, amount: 80, ability: "Q" },
    supportAt720: { seconds: 720, x: 4000, y: 5000 },
    ward: { seconds: 710, event: "WARD_PLACED" },
    supportAt754: { seconds: 754, x: 5000, y: 6000 },
    lookedAtMap: true,
    skillAt754: "missed",
    waveUnderTower: true,
  };
  const variations = [
    { ...scene, damage: { ...scene.damage, ability: "E" } },
    { ...scene, supportAt720: { ...scene.supportAt720, x: 6000 } },
    { ...scene, supportAt754: { ...scene.supportAt754, x: 6000 } },
    { ...scene, lookedAtMap: false },
    { ...scene, skillAt754: "not_cast" },
    { ...scene, waveUnderTower: false },
  ];
  function discriminated(fields: (keyof typeof scene)[]) {
    return variations.map((other) =>
      fields.some(
        (key) => JSON.stringify(other[key]) !== JSON.stringify(scene[key]),
      ),
    );
  }
  assert.deepEqual(discriminated(["ward"]), Array(6).fill(false));
  assert.deepEqual(discriminated(["ward", "damage"]), [
    true,
    false,
    false,
    false,
    false,
    false,
  ]);
  assert.deepEqual(discriminated(["ward", "damage", "supportAt720"]), [
    true,
    true,
    false,
    false,
    false,
    false,
  ]);
  t.diagnostic(
    "Seis pares sintéticos. Daño discrimina uno y posición uno. Cuatro siguen abiertos con ambas fuentes y guardián.",
  );
});
