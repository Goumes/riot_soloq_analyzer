import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  coachTextParts,
  readableCoachText,
  referenceHref,
  referenceId,
} from "../lib/domain/coach-references.ts";
import { defaultContext, normalizeMatch } from "../lib/domain/importer.ts";
import { normalizeRiotMatch } from "../lib/domain/riot-normalizer.ts";
import {
  citationCatalog,
  goalReference,
  matchReferences,
  resolveCoachReferences,
} from "../lib/server/coach-references.ts";
import { coachPacket } from "../lib/server/coach.ts";
import type { Repository } from "../lib/server/repository.ts";
import type { Goal, MatchDetail } from "../lib/domain/types.ts";

const fixture = JSON.parse(
  readFileSync(new URL("./fixtures/riot-parity.json", import.meta.url), "utf8"),
);
const player = {
  riot_id: "Synthetic#TEST",
  puuid: fixture.puuid,
  platform: "euw1",
  regional_routing: "europe",
};
const base = normalizeRiotMatch(
  fixture.raw_match,
  fixture.raw_timeline,
  player,
).then((raw) => normalizeMatch(raw, player));
const goal: Goal = {
  id: "a_dynamic_goal",
  status: "active",
  focus: "Cuidar la siguiente oleada",
  exercise: "Mira el minimapa antes de avanzar",
};
async function repository(records: MatchDetail[] = []) {
  let reads = 0;
  const context = defaultContext(player);
  context.active_goals = [goal];
  const repo = {
    listMatches: async () => records,
    context: async () => context,
    match: async (id: string) => {
      reads++;
      return records.find((match) => match.match_id === id) ?? null;
    },
    player: async () => player,
    listAnnotations: async () => [],
    listSessions: async () => [],
  } as unknown as Repository;
  return { repo, reads: () => reads };
}

test("reference IDs only travel in internal link destinations; legacy citations and goals resolve dynamically", () => {
  const id = "EUW1_8032636209:event:89eb83041bd83726";
  const text = `Continúa a_dynamic_goal. Evidencia: \`${id}\`. [La jugada](${referenceHref(id)}).`;
  const parts = coachTextParts(text, [goal.id]);
  assert.deepEqual(
    parts.filter((part) => part.referenceId).map((part) => part.referenceId),
    [goal.id, id, id],
  );
  const rendered = readableCoachText(
    text,
    {
      [id]: { id, kind: "unavailable", label: "Tu muerte a 16:07" },
      [goal.id]: goalReference(goal),
    },
    [goal.id],
  );
  assert.match(rendered, /Cuidar la siguiente oleada/);
  assert.match(rendered, /Tu muerte a 16:07/);
  assert.doesNotMatch(rendered, /EUW1_|89eb|a_dynamic_goal|soloq:|`/);
  assert.equal(referenceId(referenceHref(id)), id);
  assert.equal(
    coachTextParts("No cambies a_dynamic_goal_extended", [goal.id]).length,
    1,
  );
});

test("partial streaming references never expose IDs or link machinery at any chunk boundary", () => {
  const complete =
    "Consulta [la jugada](soloq://reference/EUW1_8032636209%3Aevent%3Aabcdef)";
  for (let end = complete.indexOf("["); end <= complete.length; end++) {
    const visible = coachTextParts(complete.slice(0, end), [], true)
      .map((part) => part.text)
      .join("");
    assert.doesNotMatch(visible, /EUW1|soloq:|abcdef|%3A/);
  }
  const raw = "Revisa EUW1_8032636209:event:abcdef";
  for (let end = raw.indexOf("_"); end <= raw.length; end++) {
    assert.doesNotMatch(
      coachTextParts(raw.slice(0, end), [], true)
        .map((part) => part.text)
        .join(""),
      /EUW1_|abcdef/,
    );
  }
  assert.equal(
    coachTextParts(raw, [], false).at(-1)?.referenceId,
    "EUW1_8032636209:event:abcdef",
  );
});

test("arbitrary links remain inert and invalid internal destinations cannot become references", () => {
  for (const href of [
    "javascript:alert(1)",
    "https://untrusted.example",
    "soloq://reference/%00",
    "soloq://reference/%2Fetc",
    "soloq://reference/%ZZ",
  ]) {
    assert.equal(referenceId(href), null);
    assert.equal(
      coachTextParts(`[Abre esto](${href})`).some((part) => part.referenceId),
      false,
    );
  }
  assert.equal(
    readableCoachText("Comprueba EUW1_99:event:missing", {}),
    "Comprueba Referencia no disponible",
  );
});

test("legacy wording becomes player language without changing measurements or uncertainty", () => {
  const text = readableCoachText(
    "El bloque elegible está completo (5/5), pero el cumplimiento sigue sin verificar. Hubo 8 muertes post-14; n=4 frente a n=5. Consulta get_coaching_context.",
    {},
  );
  assert.match(text, /5\/5/);
  assert.match(text, /todavía falta confirmar si aplicaste el ejercicio/);
  assert.match(text, /8 muertes después del minuto 14/);
  assert.match(text, /4 partidas frente a 5 partidas/);
  assert.doesNotMatch(text, /get_coaching_context|post-14|elegible|n=/);
});

test("event, snapshot, sequence and goal links resolve actual stored data; fabricated and foreign IDs stay unavailable", async () => {
  const match = await base;
  const { repo, reads } = await repository([match]);
  const refs = matchReferences(match, match);
  const event = refs.find((ref) => ref.kind === "event")!;
  const snapshot = refs.find((ref) => ref.kind === "snapshot")!;
  const sequence = refs.find((ref) => ref.kind === "sequence")!;
  assert.ok(sequence);
  const ids = [
    match.match_id,
    event.id,
    snapshot.id,
    sequence.id,
    goal.id,
    `${match.match_id}:event:invented`,
    "EUW1_9999:event:other-account",
    "constructor",
  ];
  const result = await resolveCoachReferences(repo, ids);
  assert.deepEqual(
    result.map((ref) => ref.kind),
    [
      "match",
      "event",
      "snapshot",
      "sequence",
      "goal",
      "unavailable",
      "unavailable",
      "unavailable",
    ],
  );
  assert.equal(
    reads(),
    1,
    "many references to one match load its payload once, unowned IDs never load",
  );
  assert.deepEqual(result[1], event);
  assert.deepEqual(result[2], snapshot);
  assert.doesNotMatch(result[1].label, /EUW1_|:event:|CHAMPION_KILL/);
  assert.equal(result[4].label, goal.focus);
  const foreign = await repository([]);
  assert.equal(
    (await resolveCoachReferences(foreign.repo, [event.id]))[0].kind,
    "unavailable",
  );
  assert.equal(foreign.reads(), 0);
});

test("coaching packets retain original evidence and supply valid readable citation destinations", async () => {
  const match = await base;
  const { repo } = await repository([match]);
  const packet = await coachPacket(repo, {});
  assert.match(
    packet.response_contract.presentation,
    /nunca en el texto visible/,
  );
  assert.ok(packet.citations.some((ref) => ref.id === match.match_id));
  assert.ok(packet.citations.some((ref) => ref.id === goal.id));
  const allowed = new Set(
    citationCatalog([
      ...matchReferences(match, match),
      goalReference(goal),
    ]).map((ref) => ref.id),
  );
  for (const ref of packet.citations) {
    assert.ok(allowed.has(ref.id));
    assert.equal(referenceId(ref.href), ref.id);
    assert.doesNotMatch(ref.label, /:event:|:snapshot:|EUW1_/);
  }
  assert.ok(Object.keys(packet.evidence.events).length > 0);
});

test("generated whitespace entities read naturally without decoding HTML or changing links", () => {
  const text =
    "**Antes de volver a base**&#x20; mira tu oleada.&nbsp;Después anota qué pasó. <script>texto</script>";
  const readable = readableCoachText(text, {});
  assert.equal(
    readable,
    "**Antes de volver a base**  mira tu oleada. Después anota qué pasó. <script>texto</script>",
  );
  const href = referenceHref("EUW1_1:event:a");
  assert.equal(
    coachTextParts(`[Revisar](${href})`)[0].referenceId,
    "EUW1_1:event:a",
  );
});

test("saved evolution text uses player roles and readable reference labels", async () => {
  const { readableCoachFields, readableReviewDefinition } =
    await import("../lib/server/coach-references.ts");
  const match = await base;
  const repo = {
    listMatches: async () => [match],
    context: async () => null,
  } as unknown as Repository;
  const fields = await readableCoachFields(repo, [
    `En BOTTOM revisamos ${match.match_id}.`,
    "En MIDDLE y UTILITY se revisa otra decisión.",
  ]);
  assert.match(fields[0], /En ADC revisamos/);
  assert.doesNotMatch(fields[0], /EUW1_|BOTTOM/);
  assert.equal(fields[1], "En Mid y Support se revisa otra decisión.");
  const definition = await readableReviewDefinition(
    repo,
    {
      version: 1,
      sections: [
        {
          kind: "reflections",
          title: "Revisión de BOTTOM",
          questions: ["¿Qué viste en MIDDLE?"],
        },
      ],
    },
    [],
  );
  assert.equal(definition.sections[0].title, "Revisión de ADC");
});

test("a corrected timeline invalidates a saved reading even when its scoreboard metrics stay identical", async (t) => {
  const { SQLiteD1, MemoryR2 } = await import("./helpers/storage.ts");
  const { Repository } = await import("../lib/server/repository.ts");
  const { parseDocument } = await import("../lib/domain/importer.ts");
  const { evolutionSourceVersion } =
    await import("../lib/domain/training-review.ts");
  const db = new SQLiteD1(),
    bucket = new MemoryR2();
  t.after(() => db.close());
  const repository = new Repository(db.asD1(), bucket.asR2());
  const detail = structuredClone(await base);
  await repository.importDocument(
    parseDocument({ schema_version: 3, player, matches: [detail] }),
  );
  const before = await repository.listMatches();
  const goal: Goal = {
    id: "review-correction",
    focus: "Revisar una decisión",
    status: "active",
    role: detail.role,
  };
  const version = await evolutionSourceVersion(goal, before, []);
  detail.timeline!.events[0].position = { x: 1234, y: 5678 };
  await repository.saveMatch(detail);
  const after = await repository.listMatches();
  assert.deepEqual(before[0].metrics, after[0].metrics);
  assert.notEqual(before[0].evidence_version, after[0].evidence_version);
  assert.notEqual(version, await evolutionSourceVersion(goal, after, []));
});

test("una cita de evento no repite al atacante y una fuente ausente no aporta un nombre", async () => {
  const match = await base;
  const id = "example";
  const event = {
    event_id: id,
    type: "CHAMPION_KILL",
    killer_champion: "Zed",
    victim_champion: "Zoe",
    timestamp_seconds: 855,
  };
  assert.equal(
    readableCoachText("Zed mató a [otro nombre](" + referenceHref(id) + ")", {
      [id]: { id, kind: "event", label: "Zed elimina a Zoe", match, event },
    }),
    "Zed mató a Zoe · 14:15",
  );
  assert.equal(
    readableCoachText(
      "En tu [nombre inventado](" +
        referenceHref("unverified-source") +
        ") conseguiste una baja",
      {},
    ),
    "En tu ejemplo sin verificar conseguiste una baja",
  );
});
