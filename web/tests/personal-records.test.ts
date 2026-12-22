import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import {
  replayCaptureInventory,
  resolveEvidenceReferences,
  verifyCoachCitations,
  validReplayReferences,
} from "../lib/server/coach-evidence.ts";
import { reviewContext, relatedReviews } from "../lib/server/replay-review.ts";
import { parseDocument } from "../lib/domain/importer.ts";
import { exportProfileBackup } from "../lib/server/backup.ts";
import { ChatRepository } from "../lib/server/chat-repository.ts";
import { D1PayloadStore } from "../lib/server/payload-store.ts";
import { Repository } from "../lib/server/repository.ts";
import { savePersonalRecord } from "../lib/server/personal-records.ts";
import {
  exportSegmentedProfile,
  restoreSegmentedProfile,
  type LocalBackupRuntime,
} from "../lib/server/local-profile-backup.ts";
import { seedCoachScenario } from "./helpers/coach-scenario.ts";
import { SQLiteD1 } from "./helpers/storage.ts";
function store(t: TestContext) {
  const db = new SQLiteD1();
  t.after(() => db.close());
  const payload = new D1PayloadStore(db.asD1());
  const repo = new Repository(db.asD1(), payload);
  const chats = new ChatRepository(db.asD1(), payload);
  const runtime: LocalBackupRuntime = {
    async stage() {
      const frames = new Map<number, Uint8Array<ArrayBuffer>>();
      return {
        async write(i, b) {
          frames.set(i, b.slice());
        },
        async read(i) {
          return frames.get(i)!;
        },
        async close() {},
      };
    },
    progress() {
      return undefined;
    },
    async transaction(_mode, visit) {
      return visit(db.asD1());
    },
  };
  return { db, repo, chats, runtime };
}
const terms = {
  priority: "Comunicación",
  reason: "Anticipar la jugada",
  situation: "Antes de pelear",
  exercise: "Avisar al equipo",
  success: "Indicar la ruta",
  question: "¿Qué comuniqué?",
  reviewWhen: "Después de la pelea",
  adjustWhen: "Si no se entiende",
  closeWhen: "Cuando sea habitual",
  population: { queue: 420, role: "BOTTOM" },
};
test("registros, correcciones y cierre sobreviven al reinicio y a las dos copias", async (t) => {
  const { db, repo, chats, runtime } = store(t);
  const { matches } = await seedCoachScenario(repo, 3);
  const at = matches[0].game_start_timestamp;
  const profile = repo.profileId;
  const start = {
    profile,
    action: "start",
    confirmed: true,
    terms,
    request: "plan",
  };
  await savePersonalRecord(repo, start, at);
  await savePersonalRecord(repo, start, at);
  const base = { profile, goalId: "plan", agreementId: "plan" };
  const note = {
    ...base,
    action: "practice",
    matchId: matches[1].match_id,
    response: "tried",
    note: "Antes del río",
    previousRequest: null,
    request: "note",
  };
  await assert.rejects(
    savePersonalRecord(repo, { ...note, profile: "other" }),
    /perfil/,
  );
  await savePersonalRecord(repo, note);
  await savePersonalRecord(repo, note);
  const correction = {
    ...note,
    request: "correction",
    previousRequest: "note",
    response: "no-opportunity",
    note: undefined,
  };
  await savePersonalRecord(repo, correction);
  await assert.rejects(
    savePersonalRecord(repo, {
      ...correction,
      matchId: matches[2].match_id,
      previousRequest: null,
    }),
    /cambiado/,
  );
  await assert.rejects(savePersonalRecord(repo, note), /cambiado/);
  const notes = await repo.listAnnotations();
  assert.equal(notes.length, 1);
  assert.equal(notes[0].exercise_applied, null);
  assert.equal(notes[0].body, "Antes del río");
  const change = {
    ...base,
    request: "change",
    action: "adjust",
    reason: "Mejorar el aviso",
    terms: { ...terms, exercise: "Señalar la ruta" },
    matchIds: [note.matchId],
    confirmed: true,
  };
  const when = matches[1].game_start_timestamp + 1;
  db.failBatchAt = 0;
  await assert.rejects(savePersonalRecord(repo, change, when));
  assert.equal(
    (await repo.context())!.active_goals.at(-1)?.agreement?.id,
    "plan",
  );
  await savePersonalRecord(repo, change, when);
  await savePersonalRecord(repo, change, when);
  await savePersonalRecord(
    repo,
    {
      ...base,
      agreementId: "change",
      action: "achieved",
      request: "closed",
      reason: "Ya es habitual",
      matchIds: [matches[2].match_id],
      confirmed: true,
    },
    matches[2].game_start_timestamp + 1,
  );
  const context = await new Repository(
    db.asD1(),
    new D1PayloadStore(db.asD1()),
  ).context();
  const goal = context!.active_goals.find((g) => g.id === "plan")!;
  assert.equal(goal.status, "completed");
  assert.equal(
    goal.personal_history?.decisions[0].evidence[0].response,
    "no-opportunity",
  );
  const backup = await (await exportProfileBackup(repo, chats)).json();
  const full = store(t);
  await full.repo.importDocument(parseDocument(backup));
  const segmented = store(t);
  const response = await exportSegmentedProfile(runtime, profile, "local");
  await restoreSegmentedProfile(
    segmented.runtime,
    profile,
    "local",
    new Request("http://localhost", {
      method: "POST",
      body: await response.arrayBuffer(),
    }),
    null,
  );
  for (const target of [full, segmented]) {
    assert.deepEqual(await target.repo.context(), context);
    assert.deepEqual(await target.repo.listAnnotations(), notes);
  }
  for (const field of [
    "version",
    "previous",
    "note",
    "match",
    "late",
    "duplicate",
    "future",
  ]) {
    const bad = JSON.parse(JSON.stringify(backup));
    const g = bad.coaching_context.active_goals.find(
      (x: { id: string }) => x.id === "plan",
    );
    if (field === "late") bad.web_annotations[0].match_id = matches[2].match_id;
    if (field === "duplicate")
      bad.web_annotations.push({ ...bad.web_annotations[0], id: "duplicate" });
    if (field === "future")
      g.personal_history.decisions[0].evidence[0].matchId = matches[2].match_id;
    if (field === "version") g.agreement.version = 99;
    if (field === "previous") g.agreement.previous = "foreign";
    if (field === "note")
      bad.web_annotations[0].practice.agreementId = "foreign";
    if (field === "match")
      g.personal_history.decisions[0].evidence[0].matchId = "EUW1_9999";
    assert.throws(() => parseDocument(bad));
    assert.deepEqual(await full.repo.context(), context);
  }
});

test("una corrección concurrente invalida el cierre y el reintento conserva la respuesta nueva", async (t) => {
  const { repo } = store(t);
  const { matches } = await seedCoachScenario(repo, 2);
  const profile = repo.profileId;
  await savePersonalRecord(
    repo,
    { profile, action: "start", terms, request: "plan", confirmed: true },
    matches[0].game_start_timestamp,
  );
  const base = { profile, goalId: "plan", agreementId: "plan" };
  const note = {
    ...base,
    action: "practice",
    matchId: matches[1].match_id,
    request: "original",
    response: "tried",
    previousRequest: null,
  };
  await savePersonalRecord(repo, note);
  const save = repo.saveContextRecord.bind(repo);
  t.mock.method(
    repo,
    "saveContextRecord",
    async (...args: Parameters<Repository["saveContextRecord"]>) => {
      await savePersonalRecord(repo, {
        ...note,
        previousRequest: "original",
        request: "corrected",
        response: "skipped",
      });
      return save(...args);
    },
    { times: 1 },
  );
  const close = {
    ...base,
    action: "abandoned",
    reason: "Cambio de prioridad",
    matchIds: [note.matchId],
    request: "close",
    confirmed: true,
  };
  await assert.rejects(savePersonalRecord(repo, close));
  assert.equal((await repo.context())!.active_goals.at(-1)?.status, "active");
  await savePersonalRecord(repo, close);
  assert.equal(
    (await repo.context())!.active_goals.at(-1)?.personal_history?.decisions[0]
      .evidence[0].response,
    "skipped",
  );
});

test("una sesión distingue recuentos de bloque, jugadas únicas, abandono y cierre", async (t) => {
  const { closedComparisons } =
    await import("../lib/server/personal-training.ts");
  const { repo } = store(t);
  const { matches } = await seedCoachScenario(repo, 4);
  const start = matches[0].game_start_timestamp;
  const base = {
    profile: repo.profileId,
    goalId: "closed",
    agreementId: "closed",
  };
  await savePersonalRecord(
    repo,
    {
      profile: repo.profileId,
      action: "start",
      confirmed: true,
      request: "closed",
      terms,
    },
    start - 1,
  );
  await savePersonalRecord(
    repo,
    {
      ...base,
      action: "achieved",
      request: "done",
      matchIds: [matches[0].match_id],
      confirmed: true,
      reason: "Aviso habitual",
    },
    start + 1,
  );
  const goal = (await repo.context())!.active_goals.at(-1)!;
  const notes = matches.map((m, i) => ({
    match_id: m.match_id,
    goal_id: goal.id,
    exercise_applied: false,
    body: "Entré sin avisar",
    event_id: null,
    timestamp_seconds: 15,
    id: String(i),
    kind: "reflection" as const,
    vod_url: null,
    vod_offset_seconds: 0,
    created_at: "",
    updated_at: "",
  }));
  const check = async (rows = matches, examples = notes) =>
    (await closedComparisons(repo, [goal], rows, examples))[0]?.repeated;
  assert.equal(await check(), true);
  assert.equal(await check(matches, [notes[0], notes[1], notes[1]]), false);
  assert.equal(await check(matches, []), false);
  assert.equal(await check([matches[0]]), undefined);
  assert.equal(
    (
      await closedComparisons(
        repo,
        [{ ...goal, status: "retired" }],
        matches,
        notes,
      )
    ).length,
    0,
  );
  const measure = {
    unit: "partidas",
    reference: 0,
    minimumGames: 3,
    rule: {
      source: "metric" as const,
      metric: "deaths",
      aggregate: "count" as const,
      condition: { unit: "muertes", operator: "lte" as const, value: 5 },
    },
    target: { direction: "up" as const, threshold: 3 },
  };
  goal.agreement!.terms.measure = measure;
  const rows = matches.map((m, i) => ({
    ...m,
    metrics: { ...m.metrics, deaths: i === 1 ? 8 : 3 },
    deaths: i === 1 ? 8 : 3,
  }));
  assert.equal(await check(rows), false);
  assert.equal(
    await check(
      rows.map((m) => ({
        ...m,
        metrics: { ...m.metrics, deaths: 8 },
        deaths: 8,
      })),
    ),
    true,
  );
  goal.agreement!.terms.measure = {
    ...measure,
    reference: 2,
    target: { direction: "down", threshold: 1 },
    rule: {
      ...measure.rule,
      condition: { ...measure.rule.condition, operator: "gt" },
    },
  };
  assert.equal(
    await check(
      rows.map((m) => ({
        ...m,
        metrics: { ...m.metrics, deaths: 8 },
        deaths: 8,
      })),
    ),
    true,
  );
  const resume = {
    ...base,
    request: "resume",
    action: "resume",
    reason: "Recuperar coordinación",
    confirmed: true,
    terms,
    matchIds: [matches[1].match_id],
  };
  await assert.rejects(
    savePersonalRecord(repo, { ...resume, matchIds: [matches[0].match_id] }),
  );
  await savePersonalRecord(repo, resume);
  await savePersonalRecord(repo, resume);
  const updated = (await repo.context())!.active_goals.at(-1)!;
  assert.equal(updated.personal_history?.decisions.length, 2);
  assert.equal(updated.agreement?.previous, "closed");
});

test("las copias completa y segmentada conservan la jugada confirmada sin vídeo", async (t) => {
  const { repo, chats, runtime } = store(t);
  const { matches } = await seedCoachScenario(repo, 2);
  const profile = repo.profileId;
  await savePersonalRecord(
    repo,
    { profile, action: "start", confirmed: true, terms, request: "plan" },
    matches[0].game_start_timestamp,
  );
  const stamp = new Date().toISOString();
  const match_id = matches[1].match_id;
  const thread = await chats.createThread({
    id: "point",
    title: "Revisar",
    match_ids: [match_id],
    goal_ids: ["plan"],
    model: null,
    effort: null,
    created_at: stamp,
    updated_at: stamp,
    review: {
      version: 1,
      match_id,
      seconds: 754,
      exercise: { goal_id: "plan", agreement_id: "plan" },
    },
  });
  const guided = await reviewContext(repo, thread.review!, false, "all");
  assert.ok(guided.packet.review_candidates?.length);
  for (const candidate of guided.packet.review_candidates) {
    await reviewContext(
      repo,
      {
        ...thread.review!,
        seconds: Math.floor(candidate.seconds),
        event_id: candidate.reference_id,
      },
      true,
    );
  }
  const snapshotId = crypto.randomUUID();
  const confirmed = [0, 754];
  const inventory = await replayCaptureInventory(
    snapshotId,
    match_id,
    matches[1].game_duration_seconds,
    confirmed,
  );
  const visual = {
    decision: { phase: "contrast" },
    replay_seconds: confirmed,
    source_inventory: inventory,
  };
  assert.ok(await validReplayReferences(visual, snapshotId, thread.review));
  assert.equal(
    await validReplayReferences(visual, crypto.randomUUID(), thread.review),
    false,
  );
  assert.equal(
    await validReplayReferences(visual, snapshotId, {
      match_id: "EUW1_42",
      seconds: 754,
    }),
    false,
  );
  for (const forged of [
    { ...visual, frames: [] },
    { packet: { replay_images: [{ rgb: "BQYH" }] } },
    { ...visual, decision: { phase: "initial" } },
    { ...visual, source_inventory: { ...inventory, version: 2 } },
    {
      ...visual,
      source_inventory: {
        ...inventory,
        sources: [
          ...inventory.sources,
          { ...inventory.sources[0], type: "player" },
        ],
      },
    },
    { ...visual, replay_seconds: [754, 0] },
    {
      ...visual,
      source_inventory: {
        ...inventory,
        sources: inventory.sources.map((source) => ({
          ...source,
          context: { ...source.context, pixels: [0, 1, 2] },
        })),
      },
    },
  ])
    assert.equal(
      await validReplayReferences(forged, snapshotId, thread.review),
      false,
    );
  const ids = inventory.sources.map((source) => source.id);
  const discarded = await replayCaptureInventory(
    snapshotId,
    match_id,
    matches[1].game_duration_seconds,
    [753],
  );
  assert.match(
    verifyCoachCitations(discarded.sources[0].id, inventory.sources),
    /sin verificar/,
  );
  assert.match(verifyCoachCitations(ids[1], inventory.sources), /Referencia/);
  for (const invalid of [[-1], [0, 0], [0, 1, 2, 3], [99999]])
    await assert.rejects(
      replayCaptureInventory(snapshotId, match_id, 900, invalid),
    );
  const turn = await chats.beginTurn(
    thread,
    {
      content: "¿Qué comuniqué?",
      client_request_id: "request-123",
      match_ids: [match_id],
      goal_ids: ["plan"],
    },
    {
      schema_version: 3,
      decision: { phase: "contrast" },
      replay_seconds: confirmed,
      source_inventory: inventory,
    },
    undefined,
    snapshotId,
  );
  await chats.finish(
    { ...turn.message, content: "Avisar antes." },
    "completed",
  );
  await chats.confirmReview(thread.id, turn.message.id);
  const full = store(t),
    segmented = store(t);
  const related = await relatedReviews(
    repo,
    chats,
    "different",
    "¿Qué hago?",
    "plan",
  );
  assert.equal(related[0].relation, "same_exercise");
  const key = JSON.stringify([match_id, "plan"]);
  const guide = {
    version: 1,
    focus: "rotations",
    steps: [{ seconds: 754, thread: thread.id }],
    pending: thread.id,
  };
  const hidden = {
    ...guide,
    prepared: true,
    steps: [{ ...guide.steps[0], hidden: true }],
  };
  const context = { label: "Consulta", match_ids: [], goal_ids: [] };
  await repo.saveWorkspace("coach.contexts", {
    home: { draft: "¿Qué practico?", context },
  });
  await full.repo.saveWorkspace("coach.contexts", {
    other: { draft: "Anterior", context },
  });
  await repo.saveWorkspace("coach.guides", { [key]: guide, hidden });
  await repo.saveWorkspace("coach.replayDrafts", { point: "¿Cuánto perdía?" });
  await repo.saveWorkspace("coach.replayModes", {
    point: { phase: "initial", method: "hint" },
  });
  await full.repo.saveWorkspace("coach.guides", { other: guide });
  const doc = await (await exportProfileBackup(repo, chats)).json();
  await full.repo.importDocument(parseDocument(doc));
  const response = await exportSegmentedProfile(runtime, profile, "local");
  await restoreSegmentedProfile(
    segmented.runtime,
    profile,
    "local",
    new Request("http://localhost", {
      method: "POST",
      body: await response.arrayBuffer(),
    }),
    null,
  );
  for (const target of [full, segmented]) {
    const sources = await resolveEvidenceReferences(
      target.repo,
      target.chats,
      ids,
    );
    assert.deepEqual(
      sources.map(
        (s) =>
          s.kind === "source" &&
          s.source.type === "replay" &&
          s.source.context?.timestamp_seconds,
      ),
      confirmed,
    );
    assert.doesNotMatch(
      JSON.stringify(await target.chats.snapshot(snapshotId)),
      /thumbnail|pixels|rgb|data:image/,
    );
    const workspace = await target.repo.workspace();
    assert.deepEqual(workspace["coach.guides"]?.[key], guide);
    assert.deepEqual(workspace["coach.guides"]?.hidden, hidden);
    assert.equal(workspace["coach.contexts"]?.home.draft, "¿Qué practico?");
    if (target === full)
      assert.equal(workspace["coach.contexts"]?.other.draft, "Anterior");
    if (target === full)
      assert.deepEqual(workspace["coach.guides"]?.other, guide);
    assert.equal(workspace["coach.replayDrafts"]?.point, "¿Cuánto perdía?");
    assert.equal(workspace["coach.replayModes"]?.point?.method, "hint");
    assert.deepEqual((await target.chats.thread(thread.id))?.review, {
      ...thread.review,
      confirmed_message_id: turn.message.id,
    });
    assert.deepEqual(
      (await target.chats.messages(thread.id)).map((m) => m.content),
      ["¿Qué comuniqué?", "Avisar antes."],
    );
  }

  const altered = structuredClone(doc) as {
    web_coaching: { messages: { id: string; content: string }[] };
  };
  altered.web_coaching.messages.find(
    (m: { id: string }) => m.id === turn.message.id,
  )!.content = "Otra conclusión";
  await assert.rejects(full.repo.importDocument(parseDocument(altered)));
  assert.equal(
    (await full.chats.messages(thread.id))[1].content,
    "Avisar antes.",
  );
});
