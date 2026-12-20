import {
  TEST_ADVANCED_MODEL,
  TEST_MODEL,
  TEST_MODELS,
} from "../tests/helpers/coach-models";
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { type ChatMessage, type ChatThread } from "../lib/domain/chat";
import type {
  AppBootstrap,
  CoachingContext,
  MatchDetail,
} from "../lib/domain/types";
import {
  momentTime,
  referenceHref,
  unverifiedSourceId,
} from "../lib/domain/coach-references";
import { COACH_GUIDES } from "../lib/domain/coach-sources";
import { summarizeMatch } from "../lib/domain/importer";
import { buildCoachSourceInventory } from "../lib/server/coach-evidence";

test.beforeEach(async ({ request }) => {
  await request.patch("/api/workspace", {
    headers: { "X-SoloQ-Profile": "default" },
    data: { key: "coach.mode", value: "chat" },
  });
  await request.patch("/api/workspace", {
    headers: { "X-SoloQ-Profile": "default" },
    data: { key: "coach.chatDraft", value: "" },
  });
  await request.patch("/api/workspace", {
    headers: { "X-SoloQ-Profile": "default" },
    data: { key: "coach.inference", value: {} },
  });
});

test("ignora un historial tardío y guarda el borrador y contexto de cada conversación", async ({
  page,
  request,
}) => {
  const headers = { "X-SoloQ-Profile": "default" };
  const createdAt = "2026-10-30T12:00:00Z";
  const details = await (
    await request.get("/api/bootstrap", { headers })
  ).json();
  const matchIds = details.matches
    .slice(0, 2)
    .map((match: MatchDetail) => match.match_id);
  expect(matchIds).toHaveLength(2);
  const alpha: ChatThread = {
    id: "conversation-alpha",
    title: "Hilo A",
    model: TEST_MODEL,
    effort: "high",
    match_ids: [matchIds[0]],
    goal_ids: [],
    created_at: createdAt,
    updated_at: createdAt,
  };
  const beta: ChatThread = {
    ...alpha,
    id: "conversation-beta",
    title: "Hilo B",
    match_ids: [matchIds[1]],
  };
  for (const [key, value] of [
    ["coach.selectedThread", alpha.id],
    ["coach.chatDraft", "Borrador A"],
    ["coach.matchIds", alpha.match_ids],
    ["coach.goalIds", []],
    ["coach.threadWorkspace", {}],
  ]) {
    const response = await request.patch("/api/workspace", {
      headers,
      data: { key, value },
    });
    expect(response.ok()).toBeTruthy();
  }
  await page.addInitScript(() =>
    sessionStorage.setItem("soloq.training.profile", "default"),
  );
  let releaseAlpha!: () => void;
  const holdAlpha = new Promise<void>((resolve) => {
    releaseAlpha = resolve;
  });
  let tries = 0;
  await page.route(/\/api\/coach\/threads(?:\/[^/]+)?$/, async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/threads"))
      return route.fulfill({ json: [alpha, beta] });
    const thread = path.endsWith(alpha.id) ? alpha : beta;
    const delayed = thread === alpha && ++tries === 1;
    if (delayed) await holdAlpha;
    const message: ChatMessage = {
      id: `message-${thread.id}`,
      thread_id: thread.id,
      role: "assistant",
      status: "completed",
      content: `Respuesta de ${thread.title}`,
      created_at: createdAt,
      updated_at: createdAt,
    };
    try {
      await route.fulfill({ json: { thread, messages: [message] } });
    } catch (error) {
      if (!delayed) throw error;
    }
  });
  await page.setViewportSize({ width: 900, height: 720 });
  const firstAlpha = page.waitForRequest(`**/api/coach/threads/${alpha.id}`);
  await page.goto("/#coach");
  await firstAlpha;
  const draft = page.getByRole("textbox", { name: "Tu mensaje al coach" });
  const history = page.getByRole("button", {
    name: "Conversaciones",
    exact: true,
  });
  async function openThread(name: "A" | "B") {
    await history.click();
    await page
      .getByRole("button", { name: new RegExp(`^Hilo ${name}`) })
      .click();
    await expect(
      page.getByText(`Respuesta de Hilo ${name}`, { exact: true }),
    ).toBeVisible();
  }
  try {
    await openThread("B");
  } finally {
    releaseAlpha();
  }
  await expect(page.getByText("Respuesta de Hilo A")).toHaveCount(0);
  await draft.fill("Borrador B");
  await openThread("A");
  await expect(draft).toHaveValue("Borrador A");
  await page.getByRole("button", { name: "1 partida · 0 objetivos" }).click();
  await page.getByRole("button", { name: "Limpiar", exact: true }).click();
  await openThread("B");
  await expect(draft).toHaveValue("Borrador B");
  await expect(
    page.getByRole("button", { name: "1 partida · 0 objetivos" }),
  ).toBeVisible();
  await openThread("A");
  await expect(draft).toHaveValue("Borrador A");
  await expect(
    page.getByRole("button", { name: "0 partidas · 0 objetivos" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Nueva conversación", exact: true })
    .click();
  await draft.fill("Siguiente conversación");
  await expect
    .poll(async () => {
      const workspace = await (
        await request.get("/api/workspace", { headers })
      ).json();
      return [workspace["coach.selectedThread"], workspace["coach.chatDraft"]];
    })
    .toEqual(["", "Siguiente conversación"]);
  await page.reload();
  await expect(draft).toHaveValue("Siguiente conversación");
  await expect(
    page.getByText("¿Qué quieres revisar?", { exact: true }),
  ).toBeVisible();
});

test("el coach conserva la conversación y el contexto al recargar", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  let thread: ChatThread | null = null;
  let messages: ChatMessage[] = [];
  let sends = 0;
  await page.route("**/api/coach/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const now = "2026-10-30T12:00:00Z";
    if (path === "/api/coach/status")
      return route.fulfill({
        json: {
          connected: true,
          authenticated: true,
          auth_mode: "chatgpt",
          models: TEST_MODELS,
        },
      });
    if (path === "/api/coach/threads" && request.method() === "GET")
      return route.fulfill({ json: thread ? [thread] : [] });
    if (path === "/api/coach/threads" && request.method() === "POST") {
      const input = request.postDataJSON();
      expect(input.title).toBeUndefined();
      thread = {
        id: "browser-test-thread",
        title: "Nueva conversación",
        title_source: "automatic",
        title_revision: 0,
        match_ids: input.match_ids,
        goal_ids: input.goal_ids,
        model: TEST_MODEL,
        effort: "high",
        created_at: now,
        updated_at: now,
      };
      return route.fulfill({ json: thread });
    }
    if (path.endsWith("/messages")) {
      sends++;
      if (thread)
        thread = {
          ...thread,
          title: "Cuándo dejar de perseguir",
          title_revision: 1,
          title_auto_updates: 1,
          coaching_followup: {
            phase: "diagnosis",
            topic: "Proteger una ventaja",
            checkpoint: "Falta saber qué ayuda tenías al avanzar.",
            question: "¿Quién podía seguirte en esa jugada?",
          },
        };
      const input = request.postDataJSON();
      expect(input.client_request_id).toBeTruthy();
      expect(input.match_ids).toHaveLength(5);
      expect(input.inference).toEqual({
        model: TEST_ADVANCED_MODEL,
        effort: "xhigh",
      });
      const answer: ChatMessage = {
        id: "assistant-1",
        thread_id: thread!.id,
        role: "assistant",
        content: `## Tu siguiente práctica\n**Conserva la ventaja.** Revisa tu siguiente decisión tras conseguir una baja. [Guía](${COACH_GUIDES.fights[0].url})`,
        status: "completed",
        created_at: now,
        updated_at: now,
      };
      messages = [
        { ...answer, id: "user-1", role: "user", content: input.content },
        answer,
      ];
      return route.fulfill({
        contentType: "application/x-ndjson",
        body:
          [
            { type: "start", message_id: answer.id, run_id: "run-1" },
            { type: "tool", name: "get_coaching_context" },
            { type: "delta", text: answer.content },
            { type: "done", message: answer, thread },
          ]
            .map((event) => JSON.stringify(event))
            .join("\n") + "\n",
      });
    }
    if (thread && path === `/api/coach/threads/${thread.id}`)
      return route.fulfill({ json: { thread, messages, proposals: [] } });
    return route.fulfill({
      status: 404,
      json: { error: "Unexpected coaching request" },
    });
  });
  await page.goto("/#coach");
  await expect(
    page.getByRole("heading", { name: "Tu coach, dentro de SoloQ Lab" }),
  ).toBeVisible();
  await expect(
    page.getByText("Tu cuenta de ChatGPT está conectada"),
  ).toBeVisible();
  await page.locator(".coach-model summary").press("Enter");
  await page
    .getByLabel("Modelo del próximo mensaje")
    .selectOption(TEST_ADVANCED_MODEL);
  await page.getByLabel("Esfuerzo de razonamiento").selectOption("xhigh");
  await page.locator(".coach-model summary").press("Enter");
  const draft = page.getByRole("textbox", { name: "Tu mensaje al coach" });
  await draft.fill("Revisa cómo protejo mis ventajas.");
  await draft.press("Shift+Enter");
  await expect(draft).toHaveValue("Revisa cómo protejo mis ventajas.\n");
  await draft.press("Enter");
  await expect(
    page.getByLabel("Respuesta del coach").getByText("Conserva la ventaja."),
  ).toBeVisible();
  await expect(page.locator(".coach-chat-main-header")).toContainText(
    "Cuándo dejar de perseguir",
  );
  await expect(
    page.getByRole("button", { name: "Copiar respuesta" }),
  ).toBeVisible();
  await expect(
    page.getByText("Cambios guardados", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Tu mensaje", { exact: true })).toContainText(
    "Revisa cómo protejo mis ventajas.",
  );
  await expect(page.getByLabel("Respuesta del coach")).toContainText(
    "Tu siguiente práctica",
  );
  await expect(
    page.getByText("Modelo avanzado · Muy alto", { exact: true }),
  ).toBeVisible();
  const source = COACH_GUIDES.fights[0];
  await expect(page.getByRole("link", { name: source.name })).toHaveAttribute(
    "href",
    source.url,
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByText("Buscando la causa · Proteger una ventaja")
    .press("Enter");
  await expect(
    page.getByText("¿Quién podía seguirte en esa jugada?"),
  ).toBeVisible();
  await draft.fill("Quiero preguntar por otra cosa");
  await page.getByRole("button", { name: "Retomar seguimiento" }).click();
  await expect(draft).toHaveValue("Quiero preguntar por otra cosa");
  await expect(draft).toBeFocused();
  expect(sends).toBe(1);
  expect(errors).toEqual([]);
});

test("el coach web abre el chat en automático y puede recuperar una opción antigua", async ({
  page,
  request,
}) => {
  await request.patch("/api/workspace", {
    headers: { "X-SoloQ-Profile": "default" },
    data: {
      key: "coach.inference",
      value: { model: TEST_ADVANCED_MODEL, effort: "xhigh" },
    },
  });
  await page.route("**/api/coach/status", (route) =>
    route.fulfill({
      json: {
        connected: true,
        authenticated: true,
        account: { plan_type: "free" },
        models: [TEST_MODELS[1]],
      },
    }),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#coach");
  const draft = page.getByRole("textbox", { name: "Tu mensaje al coach" });
  await draft.fill("¿Cómo practico el farmeo?");
  const send = page.getByRole("button", { name: "Enviar mensaje al coach" });
  await expect(send).toBeDisabled();
  await page.getByRole("button", { name: "Usar Automático" }).click();
  await expect(send).toBeEnabled();
  await expect(draft).toHaveValue("¿Cómo practico el farmeo?");
  await page.locator(".coach-model summary").press("Enter");
  const picker = page.getByLabel("Modelo del próximo mensaje");
  await expect(picker.locator("option")).toHaveCount(2);
  await expect(picker).toHaveValue("");
});

test("el coach móvil muestra la conexión pendiente y conserva la pregunta", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/coach/status", (route) =>
    route.fulfill({
      json: {
        connected: false,
        authenticated: false,
        models: [],
        setup_required: true,
      },
    }),
  );
  await page.route("**/api/coach/threads", (route) =>
    route.fulfill({ json: [] }),
  );
  await page.goto("/#coach");
  await expect(page.getByText("npm start", { exact: true })).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Comprobar conexión del coach" }),
  ).toContainText("Reparar conexión");
  await page.getByRole("button", { name: "Encuentra una prioridad" }).click();
  const draft = page.getByRole("textbox", { name: "Tu mensaje al coach" });
  await expect(draft).toHaveValue(/Ayúdame a encontrar la causa/);
  await expect(
    page.getByRole("button", { name: "Enviar mensaje al coach" }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "5 partidas ·", exact: false })
    .click();
  await expect(
    page.getByText("Contexto para tu siguiente mensaje"),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
});

test("el chat y las propuestas muestran enlaces legibles que abren los datos reales, también al recargar", async ({
  page,
  request,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const match = (await (
    await request.get("/api/matches/EUW1_9000001")
  ).json()) as MatchDetail;
  const event = match.timeline!.events.find(
    (event) => event.victim_participant_id === match.participant_id,
  )!;
  const snapshot = match.timeline!.snapshots.find(
    (sample) => sample.timestamp_seconds >= 600,
  )!;
  const now = "2026-11-01T12:00:00Z";
  const coaching = (await (
    await request.get("/api/context")
  ).json()) as CoachingContext;
  coaching.active_goals.push({
    id: "practice_map_awareness",
    focus: "Mirar el mapa antes de avanzar",
    exercise: "Comprueba dónde están las amenazas tras una baja",
    status: "active",
    review_after_games: 2,
  });
  expect(
    (await request.put("/api/context", { data: coaching })).ok(),
  ).toBeTruthy();
  const thread: ChatThread = {
    id: "reference-thread",
    title: "Mi entrenamiento",
    match_ids: [match.match_id],
    goal_ids: [],
    model: TEST_MODEL,
    effort: "high",
    created_at: now,
    updated_at: now,
  };
  const content = `## Tu siguiente práctica\nEl bloque elegible está completo (5/5), pero el cumplimiento sigue sin verificar. Hubo 8 muertes post-14.\nContinúa practice_map_awareness.\n[Esta jugada](${referenceHref(event.event_id)}) y \`${snapshot.snapshot_id}\`.\n| Partida | Resultado |\n| --- | --- |\n| ${match.match_id} | Victoria |\nReferencia antigua: EUW1_9999999:event:missing.\n[Referencia inventada](soloq://reference/constructor)\n[Enlace sin permiso](javascript:alert%281%29)`;
  const message: ChatMessage = {
    id: "reference-answer",
    thread_id: thread.id,
    role: "assistant",
    content,
    status: "completed",
    created_at: now,
    updated_at: now,
  };
  await request.patch("/api/workspace", {
    data: { key: "coach.selectedThread", value: thread.id },
  });
  const sampleGoal = JSON.parse(
    readFileSync(
      new URL("../tests/fixtures/personal-proposal.json", import.meta.url),
      "utf8",
    ),
  );
  const exercise = sampleGoal.exercise + " · " + event.event_id;
  const reason = `Contrasta el momento. [Ver ejemplo](${referenceHref(snapshot.snapshot_id)})`;
  let referenceRequests = 0;
  await page.route("**/api/coach/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/coach/references") {
      referenceRequests++;
      return route.continue();
    }
    if (path === "/api/coach/status")
      return route.fulfill({
        json: {
          connected: true,
          authenticated: true,
          auth_mode: "chatgpt",
          models: TEST_MODELS,
        },
      });
    if (path === "/api/coach/threads") return route.fulfill({ json: [thread] });
    if (path === `/api/coach/threads/${thread.id}`)
      return route.fulfill({
        json: {
          thread,
          messages: [message],
          proposals: [
            {
              id: "legacy-ui",
              thread_id: thread.id,
              run_id: "run-ref",
              kind: "goal",
              status: "pending",
              goal: {
                id: "legacy-goal",
                focus: "Proteger la siguiente jugada",
                exercise: `Revisa ${event.event_id}`,
                review_after_games: 2,
              },
              reason: `Consulta ${snapshot.snapshot_id}`,
              created_at: now,
            },
            {
              id: "proposal-ui",
              thread_id: thread.id,
              run_id: "run-ref",
              kind: "goal",
              status: "pending",
              goal: {
                id: "goal-ui",
                ...sampleGoal,
                exercise,
                terms: {
                  ...sampleGoal.terms,
                  exercise,
                  reason,
                  reviewAfterGames: 5,
                  success: "Identificar la amenaza " + "W".repeat(90),
                },
              },
              reason,
              created_at: now,
            },
          ],
        },
      });
    return route.continue();
  });
  await page.goto("/#coach");
  const answer = page.getByLabel("Respuesta del coach");
  await expect(answer.getByRole("link", { name: /Tu muerte/ })).toBeVisible();
  await expect(answer).not.toContainText("EUW1_");
  await expect(answer).not.toContainText("cumplimiento sigue sin verificar");
  await expect(answer).toContainText("después del minuto 14");
  await expect(answer.getByRole("table")).toBeVisible();
  await expect(
    answer.getByText("Referencia no disponible", { exact: true }),
  ).toHaveCount(2);
  await expect(
    answer.getByRole("link", { name: "Enlace sin permiso" }),
  ).toHaveCount(0);
  const eventLink = answer.getByRole("link", { name: /Tu muerte/ });
  await eventLink.click();
  const detail = page.getByRole("dialog", { name: "Detalle de la referencia" });
  await expect(detail).toContainText(momentTime(event.timestamp_seconds));
  await expect(detail).toContainText("evento registrado por Riot");
  await expect(detail).not.toContainText(event.event_id);
  await page.screenshot({
    path: test.info().outputPath("reference-detail.png"),
  });
  await page.keyboard.press("Escape");
  await expect(eventLink).toBeFocused();
  await answer
    .getByRole("link", { name: "Mirar el mapa antes de avanzar" })
    .click();
  await expect(detail).toContainText(
    "Comprueba dónde están las amenazas tras una baja",
  );
  await expect(
    detail.getByRole("button", { name: "Ver mi plan" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await answer.getByRole("link", { name: /Situación a/ }).click();
  await expect(detail).toContainText("Tus súbditos");
  await expect(detail).toContainText(String(snapshot.player?.cs));
  await page
    .getByRole("button", { name: "Abrir partida", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Detalle de partida" }),
  ).toContainText(match.champion);
  await page.getByRole("button", { name: "Cerrar detalle" }).click();
  await page.getByRole("button", { name: "Copiar respuesta" }).click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain("Tu muerte");
  expect(copied).not.toMatch(/EUW1_|soloq:|:snapshot:|:event:/);
  const legacy = page
    .locator(".coach-chat-proposal")
    .filter({ hasText: "Proteger la siguiente jugada" });
  await expect(legacy).not.toContainText("EUW1_");
  await expect(legacy.getByRole("link", { name: /Tu muerte/ })).toBeVisible();
  const proposal = page
    .locator(".coach-chat-proposal")
    .filter({ hasText: sampleGoal.focus });
  await expect(proposal).not.toContainText("EUW1_");
  await expect(proposal.getByRole("link", { name: /Tu muerte/ })).toBeVisible();
  await expect(proposal).not.toContainText("soloq://");
  await expect(proposal.getByText(/Contrasta el momento/)).toHaveCount(1);
  await expect(proposal.getByText(/Avisar antes de iniciar/)).toHaveCount(1);
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await proposal.evaluate(
        (card) =>
          card.scrollWidth <= card.clientWidth + 1 &&
          card.getBoundingClientRect().right <= innerWidth + 1,
      ),
      "Propuesta a " + width + " px",
    ).toBe(true);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  const proof = proposal.getByRole("link", { name: /Situación a/ });
  await expect(proof).toHaveCount(1);
  await proof.click();
  await expect(detail).toContainText("Tus súbditos");
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(
    page
      .getByLabel("Respuesta del coach")
      .getByRole("link", { name: /Tu muerte/ }),
  ).toBeVisible();
  expect(referenceRequests).toBeGreaterThanOrEqual(2);
  await page.screenshot({
    path: test.info().outputPath("readable-coaching.png"),
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByLabel("Respuesta del coach")).not.toContainText(
    "EUW1_",
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
});

test("el respaldo del turno abre las muestras y conserva un evento histórico del coach", async ({
  page,
  request,
}) => {
  const headers = { "X-SoloQ-Profile": "default" };
  const match = (await (
    await request.get("/api/matches/EUW1_9000001", { headers })
  ).json()) as MatchDetail;
  const bootstrap = (await (
    await request.get("/api/bootstrap", { headers })
  ).json()) as AppBootstrap;
  const event = match.timeline?.events.find(
    (candidate) => candidate.victim_participant_id === match.participant_id,
  );
  expect(event).toBeDefined();
  const matchId = match.match_id;
  const snapshotId = "34000000-0000-4000-8000-000000000001";
  const runId = "e2e-evidence-run";
  const stamp = "2026-11-01T12:00:00Z";
  const previousMatchVersion = "a".repeat(24);
  const sourceInventory = await buildCoachSourceInventory(snapshotId, [
    {
      type: "metric",
      label: "Ritmo de farmeo",
      path: ["evolution_comparison"],
      definition: "Súbditos por minuto de juego.",
      unit: "CS/min",
      coverage: "Comparación de dos bloques conservados en el turno.",
      samples: [
        {
          label: "Bloque anterior",
          value: 0,
          n: 1,
          total: 2,
          match_ids: [matchId],
        },
        {
          label: "Bloque reciente",
          value: 8.5,
          n: 1,
          total: 1,
          match_ids: [matchId],
        },
      ],
    },
    {
      type: "riot",
      label: "Evento histórico de la partida",
      path: ["match_evidence", "events", 0],
      match_ids: [matchId],
      match_versions: { [matchId]: previousMatchVersion },
      record: {
        id: event!.event_id,
        kind: "event",
        label: "Evento guardado",
        match: {
          ...summarizeMatch(match),
          evidence_version: previousMatchVersion,
        },
        event: { ...event!, timestamp_seconds: 321 },
      },
    },
  ]);
  const [metric, riot] = sourceInventory.sources;
  const thread: ChatThread = {
    id: "e2e-evidence-thread",
    title: "Evidencia guardada",
    match_ids: [matchId],
    goal_ids: [],
    model: TEST_MODEL,
    effort: "medium",
    created_at: stamp,
    updated_at: stamp,
  };
  const message: ChatMessage = {
    id: "e2e-evidence-answer",
    thread_id: thread.id,
    run_id: runId,
    context_snapshot_id: snapshotId,
    source_inventory_version: 1,
    role: "assistant",
    status: "completed",
    content: [
      `Compara [los bloques](${referenceHref(metric.id)}).`,
      `Revisa [la jugada](${referenceHref(riot.id)}).`,
      `[Afirmación sin fuente](${referenceHref(unverifiedSourceId)}).`,
    ].join("\n"),
    created_at: stamp,
    updated_at: stamp,
  };
  const imported = await request.post("/api/import", {
    headers,
    data: {
      schema_version: 3,
      export_kind: "full_analysis",
      player: bootstrap.player,
      matches: [],
      web_coaching: {
        version: 1,
        threads: [thread],
        messages: [message],
        proposals: [],
        snapshots: [
          {
            id: snapshotId,
            run_id: runId,
            thread_id: thread.id,
            created_at: stamp,
            data: { schema_version: 3, source_inventory: sourceInventory },
          },
        ],
      },
    },
  });
  expect(imported.ok(), await imported.text()).toBeTruthy();
  const fabricatedId = `source:${snapshotId}:${"f".repeat(32)}`;
  const rejected = await request.post("/api/coach/references", {
    headers,
    data: { ids: [fabricatedId] },
  });
  expect(rejected.ok()).toBeTruthy();
  expect((await rejected.json()).references).toEqual([
    expect.objectContaining({ id: fabricatedId, kind: "unverified" }),
  ]);
  const selection = await request.patch("/api/workspace", {
    headers,
    data: { key: "coach.selectedThread", value: thread.id },
  });
  expect(selection.ok()).toBeTruthy();
  await page.addInitScript(() =>
    sessionStorage.setItem("soloq.training.profile", "default"),
  );
  await page.goto("/#coach");
  const answer = page.getByLabel("Respuesta del coach");
  await expect(
    answer.getByText("Respaldo sin verificar", { exact: true }),
  ).toBeVisible();
  await expect(
    answer.getByRole("link", { name: /sin fuente|sin verificar/ }),
  ).toHaveCount(0);
  await answer.getByRole("link", { name: metric.label }).click();
  const detail = page.getByRole("dialog", { name: "Detalle de la referencia" });
  await expect(detail).toContainText("Indicador calculado");
  await expect(detail).toContainText("Súbditos por minuto de juego.");
  await expect(detail).toContainText("CS/min");
  await expect(
    detail.getByRole("region", { name: "Bloque anterior" }),
  ).toContainText("1 de 2");
  await expect(
    detail.getByRole("region", { name: "Bloque reciente" }),
  ).toContainText("8,5");
  await page.keyboard.press("Escape");
  await answer.getByRole("link", { name: riot.label }).click();
  await expect(detail).toContainText("Hay datos más recientes.");
  await expect(detail).toContainText("5:21");
});

test("el plan del coach queda pendiente hasta confirmarlo y luego aparece en Plan y Evolución", async ({
  page,
  request,
}) => {
  await request.post("/api/profiles/selection", { data: { id: "default" } });
  let thread: ChatThread | null = null;
  let messages: ChatMessage[] = [];
  let proposals: import("../lib/domain/chat").ChatProposal[] = [];
  const now = new Date().toISOString();
  const goal = {
    id: "e2e-coach-saved-plan",
    focus: "Mirar antes de seguir hacia la torre",
    exercise:
      "Después de ganar una pelea, mira qué rivales aparecen en el mapa antes de seguir hacia la torre.",
    success_criterion:
      "Después de jugar, recuerda una pelea y explica por qué seguiste o te retiraste.",
    skill: "survival",
    monitor_metrics: ["deaths_per_10min_after_14"],
    review_after_games: 4,
    role: "BOTTOM",
  };
  await page.route("**/api/coach/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/status"))
      return route.fulfill({
        json: {
          connected: true,
          authenticated: true,
          models: TEST_MODELS,
        },
      });
    if (path.endsWith("/usage"))
      return route.fulfill({
        json: {
          status: "unavailable",
          scope: "codex",
          fetched_at: now,
          stale: false,
          ordinary_usage_allowed: null,
          buckets: [],
        },
      });
    if (path === "/api/coach/threads" && route.request().method() === "GET")
      return route.fulfill({ json: thread ? [thread] : [] });
    if (path === "/api/coach/threads") {
      const input = route.request().postDataJSON();
      thread = {
        id: "saved-plan-chat",
        title: input.title,
        match_ids: input.match_ids,
        goal_ids: input.goal_ids,
        model: TEST_MODEL,
        effort: "high",
        created_at: now,
        updated_at: now,
      };
      return route.fulfill({ json: thread });
    }
    if (path.endsWith("/messages")) {
      const input = route.request().postDataJSON();
      const answer: ChatMessage = {
        id: "saved-plan-answer",
        thread_id: thread!.id,
        role: "assistant",
        content:
          "Tu plan está preparado para confirmar.&#x20; Mira qué rivales aparecen en el mapa antes de seguir hacia la torre.",
        status: "completed",
        run_id: "saved-plan-run",
        created_at: now,
        updated_at: now,
      };
      messages = [
        {
          ...answer,
          id: "saved-plan-question",
          role: "user",
          content: input.content,
        },
        answer,
      ];
      proposals = [
        {
          id: "saved-plan-proposal",
          thread_id: thread!.id,
          run_id: "saved-plan-run",
          kind: "plan",
          status: "pending",
          context_version: "0".repeat(64),
          plan: { goals: [goal], replace_goal_ids: [] },
          replaces: [],
          created_at: now,
        },
      ];
      return route.fulfill({
        contentType: "application/x-ndjson",
        body:
          [
            { type: "start", message_id: answer.id, run_id: answer.run_id },
            { type: "tool", name: "save_training_plan" },
            { type: "delta", text: answer.content },
            { type: "done", message: answer, thread },
          ]
            .map((event) => JSON.stringify(event))
            .join("\n") + "\n",
      });
    }
    if (path === "/api/coach/proposals/saved-plan-proposal/apply") {
      expect(route.request().postDataJSON()).toEqual({
        profile_id: "default",
        version: "saved-plan-proposal",
      });
      expect(route.request().headers()["x-soloq-profile"]).toBe("default");
      const response = await request.post("/api/goals", {
        headers: { "X-SoloQ-Profile": "default" },
        data: goal,
      });
      expect(response.ok()).toBeTruthy();
      thread!.goal_ids = [goal.id];
      proposals = proposals.map((proposal) => ({
        ...proposal,
        status: "applied",
        applied_at: now,
      }));
      return route.fulfill({ json: { proposal: proposals[0] } });
    }
    if (thread && path.endsWith(`/threads/${thread.id}`))
      return route.fulfill({ json: { thread, messages, proposals } });
    return route.continue();
  });
  await page.goto("/#coach");
  await expect(
    page.getByText("Automático · Modelo ligero", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("textbox", { name: "Tu mensaje al coach" })
    .fill("Crea y guarda un plan para mis próximas partidas.");
  await page.getByRole("button", { name: "Enviar mensaje al coach" }).click();
  await expect(page.getByLabel("Respuesta del coach")).toContainText(
    "Tu plan está preparado para confirmar.",
  );
  await expect(page.getByLabel("Respuesta del coach")).not.toContainText(
    "&#x20;",
  );
  await expect(page.getByText("Plan propuesto", { exact: true })).toBeVisible();
  const confirm = page.getByRole("button", {
    name: "Confirmar plan",
    exact: true,
  });
  await expect(confirm).toBeEnabled();
  expect(thread!.goal_ids).toEqual([]);
  await confirm.click();
  await expect(page.getByText("Guardado", { exact: true })).toBeVisible();
  await expect(confirm).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: test.info().outputPath("saved-plan-desktop.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo(0, 0));
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await page.screenshot({
    path: test.info().outputPath("saved-plan-mobile.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Plan de mejora", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: goal.focus, exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: goal.focus, exact: true }),
  ).toBeVisible();
  const bootstrap = await (
    await request.get("/api/bootstrap", {
      headers: { "X-SoloQ-Profile": "default" },
    })
  ).json();
  expect(bootstrap.workspace["coach.goalIds"]).toContain(goal.id);
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Evolución", exact: true })
    .click();
  await page.getByLabel("Objetivo que quieres revisar").selectOption(goal.id);
  await expect(page.getByLabel("Indicador que quieres explorar")).toHaveValue(
    "deaths_per_10min_after_14",
  );
});
