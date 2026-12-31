import { test } from "node:test";
import assert from "node:assert/strict";
import {
  readReviewNote,
  noteOverrides,
  editNoteKey,
} from "../lib/domain/review-note.ts";
import { readAppLocation } from "../lib/domain/navigation.ts";
import type { Annotation } from "../lib/domain/types.ts";

test("una nota separa las frases del jugador sin inventar una decisión", () => {
  assert.deepEqual(readReviewNote("Quería rotar. Podría haber esperado."), {
    decision: "Quería rotar.",
    alternative: "Podría haber esperado.",
    kind: "reflection",
  });
  assert.equal(
    readReviewNote("Quería rotar, pero debería haber esperado.").alternative,
    "pero debería haber esperado.",
  );
  for (const body of [
    "¿Podría haber esperado?",
    "¿Qué quería hacer el rival?",
    "Quería salir?",
    "Sin visión",
  ]) {
    assert.deepEqual(readReviewNote(body), {
      decision: "",
      alternative: "",
      kind: body.includes("?") ? "question" : "reflection",
    });
  }
});
test("la edición respeta las correcciones y vuelve a extraer lo automático", () => {
  const body = "Intenté salir. La próxima vez espero.";
  const note = {
    body,
    ...readReviewNote(body),
    decision: "Salir por río",
    kind: "positive",
  } as Annotation;
  assert.deepEqual(noteOverrides(note), {
    kind: "positive",
    decision: "Salir por río",
    alternative: "",
  });
});
test("el enlace antiguo a datos completos conserva la partida y vuelve al resumen", () => {
  const result = readAppLocation("#matches?match=EUW1_9000001&tab=raw");
  assert.equal(result.matchId, "EUW1_9000001");
  assert.equal(result.options.tab, undefined);
});

test("editar o eliminar una nota importada no borra el borrador de otra jugada", () => {
  for (const id of ["new", "thread:dos", "[null,0]"])
    assert.notEqual(editNoteKey("EUW1_1", id), "note:EUW1_1:" + id);
  assert.equal(editNoteKey("EUW1_1", "anterior"), "note:EUW1_1:anterior");
});
