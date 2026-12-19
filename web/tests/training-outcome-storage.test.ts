import test from "node:test";
import assert from "node:assert/strict";
import { Repository } from "../lib/server/repository.ts";
import { ChatRepository } from "../lib/server/chat-repository.ts";
import { SQLiteD1, MemoryR2 } from "./helpers/storage.ts";
import { seedCoachScenario, auditPlayer } from "./helpers/coach-scenario.ts";
import {
  confirmOutcome,
  checkOutcomeEdits,
} from "../lib/server/training-outcomes.ts";
import {
  outcomeConfirmation,
  outcomeReading,
  outcomeReport,
  type OutcomeAction,
} from "../lib/domain/training-outcomes.ts";
import { collectCoachSourceDrafts } from "../lib/server/coach-evidence.ts";
import {
  trainingContext,
  buildPlayerContext,
} from "../lib/server/coach-context.ts";
import { parseDocument, validateContext } from "../lib/domain/importer.ts";

async function setup(t: { after(fn: () => void): void }) {
  const db = new SQLiteD1(),
    bucket = new MemoryR2();
  t.after(() => db.close());
  const open = () => new Repository(db.asD1(), bucket.asR2());
  const repo = open(),
    chats = new ChatRepository(db.asD1(), bucket.asR2());
  const { context, matches } = await seedCoachScenario(repo, 30);
  // A corrected scoreboard can replace a scoreboard-only source. An inconsistent
  // death count cannot supersede a previously reconciled timeline.
  matches[13].timeline = null;
  matches[13].timeline_available = false;
  matches[13].timeline_valid_for_events = false;
  await repo.saveMatch(matches[13]);
  const goal = context.active_goals[0];
  goal.monitor_metrics = ["deaths"];
  goal.after_game_start_timestamp = matches[9].game_start_timestamp;
  await repo.saveContextRecord(context);
  const start = matches[9].game_start_timestamp;
  const end = matches[29].game_start_timestamp + 1;
  const read = async () => (await open().context())!.active_goals[0];
  async function command(choice: OutcomeAction, at = end) {
    const current = await read();
    return {
      profile: repo.profileId,
      goal: goal.id,
      choice,
      confirmed: true,
      version: await outcomeConfirmation(
        repo.profileId,
        current,
        "BOTTOM",
        await repo.listMatches(),
        choice,
        at,
      ),
    };
  }
  const begin = await command({ action: "start" }, start);
  await confirmOutcome(repo, chats, begin, start);
  await confirmOutcome(repo, chats, begin, start);
  return { repo, chats, open, read, goal, command, end, matches };
}

test("las tres vistas comparten fuentes y conservan la revisión original al corregir una partida", async (t) => {
  const { repo, chats, open, read, command, end, matches, goal } =
    await setup(t);
  const save = await command({ action: "record" });
  await confirmOutcome(repo, chats, save, end);
  const stored = await read();
  const original = stored.outcome!.reviews[0];
  assert.equal(original.at, end);
  const context = validateContext(await open().context(), auditPlayer);
  assert.equal(context.active_goals[0].outcome?.reviews.length, 1);
  const rows = await repo.listMatches();
  const expected = outcomeReading(stored, rows)!;
  assert.equal(expected.changed, false);
  assert.deepEqual(
    expected.blocks.map((b) => b.valid),
    [10, 10, 10],
  );
  const tool = await trainingContext(open());
  assert.deepEqual(tool.training_outcomes, [expected]);
  const input = await buildPlayerContext(
    open(),
    { match_ids: [], goal_ids: [goal.id] },
    "¿Cómo va mi objetivo?",
    [],
  );
  assert.deepEqual(input.packet.training_outcomes, [expected]);
  const sources = collectCoachSourceDrafts(input, rows).filter((s) =>
    s.path.includes("training_outcomes"),
  );
  assert.equal(sources.length, 1);
  assert.deepEqual(
    sources[0].samples?.map((s) => s.value),
    expected.blocks.map((b) => b.mean),
  );
  assert.equal(sources[0].match_ids?.length, 30);
  const stale = await command({ action: "close" });
  const changed = structuredClone(matches[13]);
  changed.deaths += 1;
  changed.metrics.deaths = changed.deaths;
  await repo.importDocument(
    parseDocument({
      schema_version: 3,
      player: auditPlayer,
      matches: [changed],
    }),
  );
  assert.equal((await repo.match(changed.match_id))?.deaths, changed.deaths);
  await assert.rejects(confirmOutcome(repo, chats, stale, end + 1), /cambiado/);
  const revised = outcomeReading(await read(), await repo.listMatches())!;
  assert.equal(revised.changed, true);
  assert.notDeepEqual(revised.blocks[1], expected.blocks[1]);
  await confirmOutcome(
    repo,
    chats,
    await command({ action: "record" }),
    end + 2,
  );
  const history = (await read()).outcome!.reviews;
  assert.equal(history.length, 2);
  assert.deepEqual(history[0], original);
  assert.deepEqual(outcomeReport(history[0].samples).blocks, expected.blocks);
  assert.deepEqual(outcomeReport(history[1].samples).blocks, revised.blocks);
});

test("las decisiones requieren confirmación del perfil actual y son idempotentes", async (t) => {
  const { repo, chats, read, command, end } = await setup(t);
  const initial = await read();
  const keep = await command({ action: "continue" });
  await assert.rejects(
    confirmOutcome(repo, chats, { ...keep, confirmed: false }, end),
    /Confirma/,
  );
  await assert.rejects(
    confirmOutcome(repo, chats, { ...keep, profile: "other" }, end),
    /cambiado/,
  );
  await assert.rejects(
    confirmOutcome(repo, chats, { ...keep, choice: { action: "close" } }, end),
    /cambiado/,
  );
  assert.deepEqual(await read(), initial);
  const change = "Localizar una salida antes de empezar una pelea";
  for (const [i, choice] of (
    [
      { action: "continue" },
      { action: "adjust", nextExercise: change },
      { action: "close" },
    ] as const
  ).entries()) {
    const input = await command(choice);
    await confirmOutcome(repo, chats, input, end + i);
    await confirmOutcome(repo, chats, input, end + i + 1);
    const saved = await read();
    assert.deepEqual(saved.outcome!.baseline, initial.outcome!.baseline);
    assert.equal(saved.outcome!.reviews.length, i + 1);
    assert.equal(saved.status, i === 2 ? "completed" : "active");
    if (i >= 1) assert.equal(saved.exercise, change);
  }
  const context = (await repo.context())!;
  assert.throws(
    () => checkOutcomeEdits(context, { ...context, active_goals: [] }),
    /cambiado/,
  );
});

test("una edición ordinaria no puede cerrar, reactivar ni inventar el historial", async (t) => {
  const { repo, chats, command, end } = await setup(t);
  const original = (await repo.context())!;
  const changed = structuredClone(original);
  changed.active_goals[0].status = "paused";
  checkOutcomeEdits(original, changed);
  for (const status of ["retired", "completed"] as const) {
    changed.active_goals[0].status = status;
    assert.throws(() => checkOutcomeEdits(original, changed), /cambiado/);
    assert.throws(() => validateContext(changed, auditPlayer));
  }
  await confirmOutcome(repo, chats, await command({ action: "close" }), end);
  const closed = (await repo.context())!;
  const invalid = structuredClone(closed);
  invalid.active_goals[0].status = "active";
  assert.throws(() => checkOutcomeEdits(closed, invalid), /cambiado/);
  assert.throws(() => validateContext(invalid, auditPlayer));
  const history = closed.active_goals[0].outcome!.reviews;
  const last = history[0];
  const malformed = [
    [{ ...last, action: "adjust" }],
    [{ ...last, nextExercise: "Inyección" }],
    [last, { ...last, action: "record", since: end, request: "otra" }],
  ];
  for (const reviews of malformed) {
    const saved = structuredClone(closed);
    Object.assign(saved.active_goals[0].outcome!, { reviews });
    assert.throws(() => validateContext(saved, auditPlayer));
  }
});

test("el corte no adelanta partidas futuras ni impide registrar una revisión", async (t) => {
  const { repo, chats, open, command, matches } = await setup(t);
  const cutoff = matches[14].game_start_timestamp;
  await confirmOutcome(
    repo,
    chats,
    await command({ action: "record" }, cutoff),
    cutoff,
  );
  const outcome = (await open().context())!.active_goals[0].outcome!;
  assert.deepEqual(
    outcome.reviews[0].samples.map((s) => s.points.length),
    [10, 5, 0],
  );
});

test("una recomendación repetida no crea otro ejercicio y una sesión no justifica una conclusión", async (t) => {
  const { repo, chats, command, end, read } = await setup(t);
  const original = await read();
  const reading = outcomeReading(original, await repo.listMatches())!;
  assert.equal(reading.result, "dependent");
  assert.match(reading.guidance, /sesiones distintas/);
  assert.match(reading.uncertainty, /No demuestra/);
  const same = await command({
    action: "adjust",
    nextExercise: original.exercise!,
  });
  await assert.rejects(confirmOutcome(repo, chats, same, end), /qué cambiarás/);
  assert.deepEqual(await read(), original);
  const keep = await command({ action: "continue" });
  await confirmOutcome(repo, chats, keep, end);
  const current = await read();
  const pending = outcomeReading(current, await repo.listMatches())!;
  assert.equal(pending.result, "insufficient");
  assert.deepEqual(pending.reductions, [null, null]);
  assert.match(pending.guidance, /partidas pendientes/);
  assert.equal(current.exercise, original.exercise);
  assert.equal(current.outcome!.reviews[0].action, "continue");
});
