import {
  checkOfflineVideo,
  makeSyntheticVideo,
} from "../../experiments/desktop-dashboard/video.mjs";
import { TEST_MODELS } from "../tests/helpers/coach-models";
import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { defaultContext } from "../lib/domain/importer";
import { normalizeRiotMatch } from "../lib/domain/riot-normalizer";
import { PROFILE_HEADER, type TrainingRole } from "../lib/domain/profiles";
import type { AppBootstrap } from "../lib/domain/types";
import { type ChatMessage, type ChatThread } from "../lib/domain/chat";

async function trainingFixture(
  role: TrainingRole,
  skill: "vision" | "survival",
  count = 10,
  missing = false,
) {
  const fixture = JSON.parse(
    readFileSync(
      new URL("../tests/fixtures/riot-parity.json", import.meta.url),
      "utf8",
    ),
  );
  const unique = randomUUID();
  const player = {
    riot_id: `${skill === "vision" ? "Vision" : "Risk"}#TEST`,
    puuid: `ux-${unique}`,
    platform: "euw1",
    regional_routing: "europe",
  };
  const selected = fixture.raw_match.info.participants.find(
    (participant: { puuid: string }) => participant.puuid === fixture.puuid,
  );
  const previousRole = selected.teamPosition;
  const teammate = fixture.raw_match.info.participants.find(
    (participant: { teamId: number; teamPosition: string; puuid: string }) =>
      participant.teamId === selected.teamId &&
      participant.teamPosition === role &&
      participant.puuid !== selected.puuid,
  );
  if (teammate)
    teammate.teamPosition = teammate.individualPosition = previousRole;
  selected.teamPosition = selected.individualPosition = role;
  if (Array.isArray(fixture.raw_match.metadata.participants)) {
    const index = fixture.raw_match.metadata.participants.indexOf(
      selected.puuid,
    );
    fixture.raw_match.metadata.participants[index] = player.puuid;
  }
  selected.puuid = player.puuid;
  selected.championName = role === "UTILITY" ? "Lux" : "Xayah";
  const context = defaultContext(player, role);
  const goalId = `goal-${skill}-${unique}`;
  context.active_goals = [
    {
      id: goalId,
      focus:
        skill === "vision"
          ? "Preparar información antes de moverme"
          : "Elegir una salida tras las peleas",
      exercise:
        skill === "vision"
          ? "Revisar una colocación antes de un objetivo"
          : "Antes de avanzar, localizar las amenazas",
      skill,
      role,
      status: "active",
      after_game_start_timestamp: 0,
      review_after_games: 5,
    },
  ];
  const matches = await Promise.all(
    Array.from({ length: count }, async (_, matchIndex) => {
      const raw = structuredClone(fixture.raw_match),
        timeline = structuredClone(fixture.raw_timeline);
      raw.metadata.matchId =
        timeline.metadata.matchId = `EUW1_${9900001 + matchIndex}`;
      raw.info.gameStartTimestamp += matchIndex * 3600_000;
      const participant = raw.info.participants.find(
        (participant: { puuid: string }) => participant.puuid === player.puuid,
      );
      participant.visionScore = 20 + matchIndex * 4;
      if (missing)
        for (const key of [
          "visionScore",
          "wardsPlaced",
          "wardsKilled",
          "visionWardsBoughtInGame",
        ])
          delete participant[key];
      return normalizeRiotMatch(raw, missing ? null : timeline, player);
    }),
  );
  return {
    label: `UX ${skill} ${unique.slice(0, 6)}`,
    role,
    document: {
      schema_version: 3,
      player,
      matches,
      coaching_context: context,
    },
    goalId,
  };
}
async function training(
  request: APIRequestContext,
  role: TrainingRole,
  skill: "vision" | "survival",
  count = 10,
  missing = false,
) {
  const { goalId, ...data } = await trainingFixture(
    role,
    skill,
    count,
    missing,
  );
  const response = await request.post("/api/profiles", {
    data,
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  const profile = await response.json();
  return { ...profile, goalId };
}
async function selectProfile(request: APIRequestContext, id: string) {
  expect(
    (await request.post("/api/profiles/selection", { data: { id } })).ok(),
  ).toBeTruthy();
}
async function switchTo(page: Page, label: string) {
  if (
    await page
      .getByRole("button", { name: "Abrir menú", exact: true })
      .isVisible()
  )
    await page.getByRole("button", { name: "Abrir menú", exact: true }).click();
  await page
    .getByRole("button", { name: /Cuenta activa:.*Cambiar cuenta/ })
    .click();
  await page.getByRole("menuitemradio").filter({ hasText: label }).click();
  await expect(
    page.getByRole("button", { name: /Cuenta activa:.*Cambiar cuenta/ }),
  ).toContainText(label);
}

test("evolución se personaliza por cuenta y conserva cada selección al volver", async ({
  page,
  request,
}) => {
  const risk = await training(request, "BOTTOM", "survival"),
    vision = await training(request, "UTILITY", "vision");
  await selectProfile(request, risk.id);
  await page.goto("/#evolution");
  const metric = page.getByLabel("Indicador que quieres explorar", {
    exact: true,
  });
  await expect(metric).toHaveValue("deaths_per_10min_after_14");
  await expect(
    page.getByRole("heading", { name: "Elegir una salida tras las peleas" }),
  ).toBeVisible();
  await metric.selectOption("deaths_per_10min_after_20");
  await switchTo(page, vision.label);
  await expect(metric).toHaveValue("vision_score_per_min");
  await expect(metric.locator("option")).not.toContainText([
    "Riesgo después del minuto 14",
  ]);
  await expect(
    page.getByRole("heading", {
      name: "Preparar información antes de moverme",
    }),
  ).toBeVisible();
  await metric.selectOption("wards_placed_per_min");
  await switchTo(page, risk.label);
  await expect(metric).toHaveValue("deaths_per_10min_after_20");
  await page.reload();
  await expect(metric).toHaveValue("deaths_per_10min_after_20");
  await page.screenshot({
    path: test.info().outputPath("evolution-personalized-desktop.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: test.info().outputPath("evolution-personalized-mobile.png"),
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
});

test("revisar una decisión abre el objetivo correcto y prepara el coach sin borrar el borrador", async ({
  page,
  request,
}) => {
  const profile = await training(request, "BOTTOM", "survival");
  await selectProfile(request, profile.id);
  await request.patch("/api/workspace", {
    headers: { [PROFILE_HEADER]: profile.id },
    data: { key: "coach.chatDraft", value: "Conserva esta pregunta previa." },
  });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/#evolution");
  await page
    .getByRole("button", { name: "Revisar una decisión", exact: true })
    .click();
  const detail = page.getByRole("dialog", { name: "Detalle de partida" });
  await expect(
    detail.getByRole("tab", { name: "Revisión", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(detail.getByLabel("Vincular a un objetivo")).toHaveValue(
    profile.goalId,
  );
  await detail
    .getByLabel("Nota rápida", { exact: true })
    .fill("Revisé las amenazas antes de avanzar y elegí retirarme.");
  await detail.getByText("Ajustar detalles", { exact: true }).click();
  await detail
    .getByLabel("¿Aplicaste el ejercicio?", { exact: true })
    .selectOption("yes");
  await detail
    .getByRole("button", { name: "Guardar nota", exact: true })
    .click();
  await expect(
    detail.getByText(
      "Revisé las amenazas antes de avanzar y elegí retirarme.",
      { exact: true },
    ),
  ).toBeVisible();
  await detail.getByRole("button", { name: "Cerrar detalle" }).click();
  await expect(page.locator(".practice-summary")).toContainText("1");
  await page
    .getByRole("button", {
      name: "Preparar revisión con el coach",
      exact: true,
    })
    .click();
  const draft = page.getByRole("textbox", { name: "Tu mensaje al coach" });
  await expect(draft).toHaveValue(/Conserva esta pregunta previa/);
  await expect(draft).toHaveValue(/Elegir una salida tras las peleas/);
  const workspace = await request.get("/api/workspace", {
    headers: { [PROFILE_HEADER]: profile.id },
  });
  await expect
    .poll(
      async () =>
        (
          await (
            await request.get("/api/workspace", {
              headers: { [PROFILE_HEADER]: profile.id },
            })
          ).json()
        )["coach.goalIds"],
    )
    .toEqual([profile.goalId]);
  expect(workspace.ok()).toBeTruthy();
  expect(errors).toEqual([]);
});

test("dos objetivos comparten historial y su comparación llega al Coach con las dos partidas correctas", async ({
  page,
  request,
}) => {
  const fixture = await trainingFixture("BOTTOM", "survival", 14);
  fixture.document.coaching_context.active_goals = [];
  await selectProfile(request, "default");
  await page.goto("/#plan");
  const account = page.getByRole("button", {
    name: /Cuenta activa:.*Cambiar cuenta/,
  });
  await account.click();
  await page
    .getByRole("menuitem", { name: "Añadir cuenta", exact: true })
    .click();
  const accountForm = page.getByRole("dialog", {
    name: "Añadir cuenta de entrenamiento",
  });
  await accountForm.getByLabel("Nombre del entrenamiento").fill(fixture.label);
  await accountForm
    .getByLabel("Rol de entrenamiento")
    .selectOption(fixture.role);
  await accountForm.getByLabel("Cómo añadir la cuenta").selectOption("json");
  await accountForm.getByLabel("JSON completo de la cuenta").setInputFiles({
    name: "historial-comparacion.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(fixture.document)),
  });
  const accountSaved = page.waitForResponse(
    (result) =>
      result.url().endsWith("/api/profiles") &&
      result.request().method() === "POST" &&
      result.status() === 201,
  );
  await accountForm
    .getByRole("button", { name: "Crear entrenamiento" })
    .click();
  const profile = await (await accountSaved).json();
  await expect(account).toContainText(fixture.label);
  const headers = { [PROFILE_HEADER]: profile.id };
  const bootstrap: AppBootstrap = await (
    await request.get("/api/bootstrap", { headers })
  ).json();
  expect(bootstrap.context!.active_goals).toHaveLength(0);
  async function saveGoal(
    focus: string,
    exercise: string,
    skill: string,
    after: number,
  ) {
    // Seed pre-existing legacy exercises with their historical start dates.
    const response = await request.post("/api/goals", {
      headers,
      data: {
        focus,
        exercise,
        skill,
        role: "BOTTOM",
        status: "active",
        review_after_games: 5,
        after_game_start_timestamp: after,
      },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    const goal = await response.json();
    return goal;
  }
  const fight = await saveGoal(
    "Elegir cuándo pelear",
    "Antes de entrar, mira qué aliados pueden seguirte.",
    "fight_selection",
    bootstrap.matches.at(-1)!.game_start_timestamp - 3600_000,
  );
  const late = await saveGoal(
    "Sobrevivir en juego tardío",
    "Comprueba dónde están las amenazas a partir del minuto 20.",
    "late_survival",
    bootstrap.matches[7].game_start_timestamp,
  );

  const created = await request.post("/api/coach/threads", {
    headers,
    data: { title: "Revisión de partidas", goal_ids: [fight.id] },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  let thread: ChatThread = await created.json();
  for (const [key, value] of [
    ["coach.selectedThread", thread.id],
    ["coach.chatDraft", "Conserva mi pregunta anterior."],
    ["coach.goalIds", [fight.id]],
    ["coach.matchIds", [bootstrap.matches[0].match_id]],
  ]) {
    expect(
      (
        await request.patch("/api/workspace", { headers, data: { key, value } })
      ).ok(),
    ).toBeTruthy();
  }
  await page.route("**/api/coach/status", (route) =>
    route.fulfill({
      json: {
        connected: true,
        authenticated: true,
        auth_mode: "chatgpt",
        models: TEST_MODELS,
        state: "ready",
      },
    }),
  );
  await page.goto("/#evolution");
  await page.reload();
  const metric = page.getByLabel("Indicador que quieres explorar");
  const goal = page.getByLabel("Objetivo que quieres revisar");
  const size = page.getByLabel("Partidas por bloque");
  await expect(goal).toHaveValue(fight.id);
  await expect(
    page.getByRole("heading", {
      name: "Decisiones alrededor de objetivos y ventajas",
    }),
  ).toBeVisible();
  await expect(metric).toHaveCount(0);
  await expect(size).toHaveCount(0);
  await goal.selectOption(late.id);
  await expect(metric).toHaveValue("deaths_per_10min_after_20");
  await expect(
    page.getByRole("heading", {
      name: "Muertes registradas desde el minuto 20",
    }),
  ).toBeVisible();
  await metric.selectOption("deaths_at_or_after_20");
  await size.selectOption("10");
  await page
    .getByRole("button", { name: "Visión general", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Resumen del historial" }),
  ).toBeVisible();
  await metric.selectOption("deaths");
  await size.selectOption("20");
  await page
    .getByRole("group", { name: "Vista de evolución" })
    .getByRole("button", { name: "Mi entrenamiento", exact: true })
    .click();
  await expect(goal).toHaveValue(late.id);
  await expect(metric).toHaveValue("deaths_at_or_after_20");
  await expect(size).toHaveValue("10");
  await goal.selectOption(fight.id);
  await expect(metric).toHaveCount(0);
  await goal.selectOption(late.id);
  await expect(metric).toHaveValue("deaths_at_or_after_20");
  await expect(
    page.getByText("Cambios guardados", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(goal).toHaveValue(late.id);
  await expect(size).toHaveValue("10");
  await page
    .getByRole("button", { name: "Visión general", exact: true })
    .click();
  await expect(metric).toHaveValue("deaths");
  await expect(size).toHaveValue("20");
  await goal.selectOption(late.id);

  const cases = page.getByRole("list", { name: "Partidas de la comparación" });
  const caseButtons = cases.getByRole("button");
  await expect(caseButtons).toHaveCount(2);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  const matchIds: string[] = [];
  for (const button of await caseButtons.all()) {
    await button.press("Enter");
    const detail = page.getByRole("dialog", { name: "Detalle de partida" });
    await expect(detail).toBeVisible();
    const query = new URL(page.url()).hash.split("?")[1];
    const params = new URLSearchParams(query);
    expect(params.get("goal")).toBe(late.id);
    matchIds.push(params.get("match")!);
    await detail.getByRole("button", { name: "Cerrar detalle" }).click();
    await expect(detail).toHaveCount(0);
  }
  expect(new Set(matchIds).size).toBe(2);

  const answer: ChatMessage = {
    id: "comparison-answer",
    thread_id: thread.id,
    role: "assistant",
    status: "completed",
    content: "Revisa qué amenazas podías ver después del minuto 20.",
    created_at: thread.created_at,
    updated_at: thread.updated_at,
  };
  const messages: ChatMessage[] = [];
  await page.route(`**/api/coach/threads/${thread.id}`, (route) => {
    expect(route.request().headers()[PROFILE_HEADER.toLowerCase()]).toBe(
      profile.id,
    );
    return route.fulfill({ json: { thread, messages, proposals: [] } });
  });
  await page.route(`**/api/coach/threads/${thread.id}/messages`, (route) => {
    const sent = route.request().postDataJSON();
    expect(sent.goal_ids).toEqual([late.id]);
    expect([...sent.match_ids].sort()).toEqual([...matchIds].sort());
    expect(sent.evolution_scope).toMatchObject({
      goal_id: late.id,
      role: "BOTTOM",
      filters: {
        champion: "all",
        patch: "all",
        metric: "deaths_at_or_after_20",
        size: 10,
        mode: "median",
      },
      example_ids: matchIds,
      previous_match_ids: bootstrap.matches
        .filter(
          (match) =>
            match.game_start_timestamp <= late.after_game_start_timestamp,
        )
        .map((match) => match.match_id),
      current_match_ids: bootstrap.matches
        .filter(
          (match) =>
            match.game_start_timestamp > late.after_game_start_timestamp,
        )
        .map((match) => match.match_id),
    });
    expect(sent.content).toContain("Muertes desde el minuto 20");
    expect(sent.content).toContain("Conserva mi pregunta anterior.");
    thread = { ...thread, goal_ids: sent.goal_ids, match_ids: sent.match_ids };
    messages.push(
      { ...answer, id: "comparison-user", role: "user", content: sent.content },
      answer,
    );
    return route.fulfill({
      contentType: "application/x-ndjson",
      body:
        [
          { type: "start", message_id: answer.id, run_id: "comparison-run" },
          { type: "done", message: answer, thread },
        ]
          .map((event) => JSON.stringify(event))
          .join("\n") + "\n",
    });
  });
  await page
    .getByRole("button", { name: "Explicar estas dos partidas con el coach" })
    .click();
  const draft = page.getByRole("textbox", { name: "Tu mensaje al coach" });
  await expect(
    page.getByText("Comparación de Evolución adjunta", { exact: true }),
  ).toBeVisible();
  await expect(draft).toHaveValue(/Conserva mi pregunta anterior/);
  await expect(draft).toHaveValue(/Sobrevivir en juego tardío/);
  await page
    .getByRole("button", { name: "2 partidas · 1 objetivo", exact: true })
    .click();
  const preview = page.waitForResponse(
    (result) =>
      result.url().endsWith("/api/coach/packet") &&
      result.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Ver contexto", exact: true }).click();
  const packet = await preview;
  expect(packet.ok(), await packet.text()).toBeTruthy();
  expect((await packet.json()).evolution_comparison).toMatchObject({
    goal_id: late.id,
    metric: {
      id: "deaths_at_or_after_20",
      source: "verified_match_timeline",
      aggregation: "median",
    },
    blocks: [
      { name: "línea base", example: { match_id: matchIds[0] } },
      { name: "durante el objetivo", example: { match_id: matchIds[1] } },
    ],
  });
  const inspection = page.getByRole("dialog", {
    name: "Contexto de tu próxima revisión",
  });
  await inspection.getByRole("button", { name: "Cerrar", exact: true }).click();
  await page
    .getByRole("button", { name: "Cerrar selección de contexto", exact: true })
    .click();
  await page.getByRole("button", { name: "Enviar mensaje al coach" }).click();
  await expect(
    page
      .getByLabel("Respuesta del coach")
      .getByText(answer.content, { exact: true }),
  ).toBeVisible();
});

test("cambiar la habilidad o el rol adapta evolución y los datos ausentes no parecen ceros", async ({
  page,
  request,
}) => {
  const profile = await training(request, "UTILITY", "vision", 2, true);
  await selectProfile(request, profile.id);
  await page.goto("/#evolution");
  await expect(
    page.getByRole("heading", {
      name: "Este indicador todavía no tiene datos fiables",
    }),
  ).toBeVisible();
  await expect(page.locator(".evolution-change")).toContainText(
    "Por comprobar",
  );
  await page
    .getByRole("button", {
      name: "Ajustar el objetivo y sus indicadores",
      exact: true,
    })
    .click();
  await page
    .getByRole("button", { name: "Editar objetivo", exact: true })
    .click();
  const editor = page.getByRole("dialog", { name: "Editar objetivo" });
  await editor.getByLabel("Habilidad del objetivo").selectOption("waves");
  await editor
    .getByRole("button", { name: "Guardar objetivo", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Ver evolución", exact: true })
    .click();
  await expect(page.getByLabel("Indicador que quieres explorar")).toHaveValue(
    "cs_delta_at_10",
  );
  await expect(
    page.getByText("Este objetivo necesita revisar jugadas.", { exact: false }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Datos y conexiones", exact: true })
    .click();
  await page
    .getByLabel("Rol de entrenamiento", { exact: true })
    .selectOption("MIDDLE");
  await page
    .getByRole("button", { name: "Guardar perfil", exact: true })
    .click();
  await expect(
    page.getByText("Perfil y preferencias de entrenamiento guardados.", {
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Evolución", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "No hay partidas para esta selección" }),
  ).toBeVisible();
  await expect(
    page.getByText("Todavía no hay objetivos activos para este rol.", {
      exact: false,
    }),
  ).toBeVisible();
});

test("el teclado queda en los diálogos y Atrás recupera la pantalla y el foco", async ({
  page,
  request,
}) => {
  const profile = await training(request, "BOTTOM", "survival");
  await selectProfile(request, profile.id);
  await page.goto("/#home");
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Mis partidas", exact: true })
    .click();
  const row = page.locator(".history-panel .match-row").first();
  await row.click();
  const detail = page.getByRole("dialog", { name: "Detalle de partida" });
  await expect(
    detail.getByRole("tab", { name: "Resumen", exact: true }),
  ).toBeVisible();
  await detail.getByRole("tab", { name: "Resumen", exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(
    detail.getByRole("tab", { name: "Revisión", exact: true }),
  ).toBeFocused();
  await expect(
    detail.getByRole("tab", { name: "Revisión", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  for (let i = 0; i < 18; i++) {
    await page.keyboard.press("Tab");
    expect(
      await detail.evaluate((element) =>
        element.contains(document.activeElement),
      ),
    ).toBeTruthy();
  }
  await detail.getByRole("button").last().focus();
  await page.keyboard.press("Tab");
  await expect(
    detail.getByRole("button", { name: "Volver", exact: true }),
  ).toBeFocused();
  await page.goBack();
  await expect(detail).toHaveCount(0);
  await expect(row).toBeFocused();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Risk" })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Abrir menú", exact: true }).click();
  const menu = page.getByRole("dialog", { name: "Menú de navegación" });
  await expect(menu).toBeVisible();
  for (let i = 0; i < 16; i++) {
    await page.keyboard.press("Tab");
    expect(
      await menu.evaluate((element) =>
        element.contains(document.activeElement),
      ),
    ).toBeTruthy();
  }
  await menu.getByRole("button").last().focus();
  await page.keyboard.press("Tab");
  await expect(
    menu.getByRole("button", { name: "Cerrar menú", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Abrir menú", exact: true }),
  ).toBeFocused();
});

test("una importación fallida muestra su error y el estado vacío ofrece un alta real", async ({
  page,
  request,
}) => {
  await selectProfile(request, "default");
  await page.goto("/#data");
  await page
    .locator('input[type="file"][accept=".json,application/json"]')
    .setInputFiles({
      name: "invalid.json",
      mimeType: "application/json",
      buffer: Buffer.from("{not-json}"),
    });
  await expect(page.locator(".import-report")).toContainText(
    "No importado: invalid.json",
  );
  await expect(page.locator(".toast.error")).toContainText(
    "No se pudo importar ningún archivo",
  );
  const initial = (await (
    await request.get("/api/bootstrap", {
      headers: { [PROFILE_HEADER]: "default" },
    })
  ).json()) as AppBootstrap;
  await page.route("**/api/bootstrap", (route) =>
    route.fulfill({
      json: {
        ...initial,
        player: null,
        context: null,
        matches: [],
        annotations: [],
        sessions: [],
        workspace: {},
      },
    }),
  );
  await page.goto("/#home");
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Prepara tu primer entrenamiento" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Añadir cuenta", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Añadir cuenta de entrenamiento" }),
  ).toBeVisible();
});

test("el scroll del chat encadena con la página y los nombres manuales persisten", async ({
  page,
  request,
  browser,
}) => {
  const profile = await training(request, "BOTTOM", "survival");
  const headers = { [PROFILE_HEADER]: profile.id };
  const created = await request.post("/api/coach/threads", {
    headers,
    data: {},
  });
  expect(created.ok()).toBeTruthy();
  const thread = await created.json();
  await selectProfile(request, profile.id);
  await page.setViewportSize({ width: 1440, height: 700 });
  await page.goto("/#coach");
  await page
    .getByRole("button", { name: "Renombrar Nueva conversación", exact: true })
    .click();
  const modal = page.getByRole("dialog", { name: "Renombrar conversación" });
  await modal
    .getByLabel("Nombre de la conversación")
    .fill("Mis decisiones antes de pelear");
  await modal
    .getByRole("button", { name: "Guardar nombre", exact: true })
    .click();
  await expect(modal).not.toBeVisible();
  await expect(page.locator(".coach-chat-main-header")).toContainText(
    "Mis decisiones antes de pelear",
  );
  await page.reload();
  await expect(
    page.getByRole("button", {
      name: "Renombrar Mis decisiones antes de pelear",
      exact: true,
    }),
  ).toBeVisible();
  const detail = await (
    await request.get(`/api/coach/threads/${thread.id}`, { headers })
  ).json();
  expect(detail.thread.title_source).toBe("manual");
  const chat = page.getByLabel("Mensajes del coach", { exact: true });
  await chat.scrollIntoViewIfNeeded();
  await chat.evaluate((element) => {
    element.scrollTop = 0;
    element.scrollIntoView({ block: "center", behavior: "instant" });
  });
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(0);
  const before = await page.evaluate(() => window.scrollY);
  await chat.hover();
  await page.mouse.wheel(0, -450);
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeLessThan(before);
  expect(
    await chat.evaluate(
      (element) => getComputedStyle(element).overscrollBehaviorY,
    ),
  ).toBe("auto");
  // When a long conversation has room, its native scroller consumes the gesture.
  await page.route(`**/api/coach/threads/${thread.id}`, async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    await route.fulfill({
      json: {
        ...detail,
        messages: [
          {
            id: "long-answer",
            thread_id: thread.id,
            role: "assistant",
            content:
              "Revisa qué rivales veías antes de entrar y qué elegiste hacer.\n\n".repeat(
                100,
              ),
            status: "completed",
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
        ],
      },
    });
  });
  await page.reload();
  await expect(page.locator(".coach-chat-message-list")).toContainText(
    "Revisa qué rivales",
  );
  await chat.evaluate((element) => {
    element.scrollIntoView({ block: "center", behavior: "instant" });
    element.scrollTop = 0;
  });
  expect(
    await chat.evaluate(
      (element) => element.scrollHeight > element.clientHeight,
    ),
  ).toBeTruthy();
  await chat.hover();
  const outerBeforeInnerScroll = await page.evaluate(() => window.scrollY);
  await page.mouse.wheel(0, 200);
  await expect
    .poll(() => chat.evaluate((element) => element.scrollTop))
    .toBeGreaterThan(0);
  expect(await page.evaluate(() => window.scrollY)).toBe(
    outerBeforeInnerScroll,
  );
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  try {
    const touchPage = await mobile.newPage();
    await touchPage.goto(new URL("/#coach", page.url()).href);
    const touchChat = touchPage.getByLabel("Mensajes del coach", {
      exact: true,
    });
    await expect(touchChat).toBeVisible();
    await expect(touchPage.locator(".coach-chat-welcome")).toBeVisible();
    await touchChat.evaluate((element) => {
      element.scrollTop = 0;
      element.scrollIntoView({ block: "center", behavior: "instant" });
    });
    const touchBefore = await touchPage.evaluate(() => window.scrollY);
    expect(touchBefore).toBeGreaterThan(0);
    const bounds = (await touchChat.boundingBox())!;
    const x = bounds.x + bounds.width / 2,
      y = Math.max(40, Math.min(480, bounds.y + bounds.height / 2));
    const cdp = await mobile.newCDPSession(touchPage);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y }],
    });
    for (let step = 1; step <= 10; step++) {
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x, y: y + step * 25 }],
      });
      await touchPage.waitForTimeout(20);
    }
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await expect
      .poll(() => touchPage.evaluate(() => window.scrollY))
      .toBeLessThan(touchBefore);
    await cdp.detach();
    await touchPage
      .getByRole("button", { name: "Conversaciones", exact: true })
      .click();
    await expect(
      touchPage.getByRole("button", {
        name: "Renombrar Mis decisiones antes de pelear",
        exact: true,
      }),
    ).toBeVisible();
    expect(
      await touchPage.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
  } finally {
    await mobile.close();
  }
});

test("un ejercicio de decisiones muestra su revisión, sus eventos y una lectura que caduca al añadir notas", async ({
  page,
  request,
}) => {
  const { goalReviewBasis, evolutionSourceVersion } =
    await import("../lib/domain/training-review");
  const profile = await training(request, "BOTTOM", "survival");
  const headers = { [PROFILE_HEADER]: profile.id };
  const bootstrap: AppBootstrap = await (
    await request.get("/api/bootstrap", { headers })
  ).json();
  const goal = bootstrap.context!.active_goals[0];
  goal.focus = "Saber si puedo aceptar la pelea";
  goal.exercise =
    "Antes de entrar, mira qué rivales ves y decide si tienes ayuda.";
  goal.skill = "custom";
  goal.monitor_metrics = [];
  goal.evolution_definition = {
    version: 1,
    sections: [
      {
        kind: "reflections",
        title: "Qué sabías antes de entrar",
        questions: ["¿Qué rivales veías y quién podía ayudarte?"],
      },
      {
        kind: "moments",
        title: "Muertes para revisar con calma",
        sources: ["player_deaths"],
      },
    ],
  };
  goal.evolution_basis = goalReviewBasis(goal);
  goal.coach_assessment = {
    source_version: await evolutionSourceVersion(goal, bootstrap.matches, []),
    created_at: new Date().toISOString(),
    summary: "Tenemos eventos, pero aún falta tu explicación de la pelea.",
    recommendation: "Revisa una muerte y cuenta qué rivales veías.",
    match_ids: [bootstrap.matches[0].match_id],
  };
  expect(
    (
      await request.put("/api/context", { headers, data: bootstrap.context })
    ).ok(),
  ).toBeTruthy();
  await selectProfile(request, profile.id);
  const inference: string[] = [];
  page.on("request", (r) => {
    if (
      r.method() === "POST" &&
      /\/api\/coach\/threads\/[^/]+\/messages/.test(r.url())
    )
      inference.push(r.url());
  });
  await page.goto("/#evolution");
  await expect(
    page.getByRole("heading", { name: "Qué sabías antes de entrar" }),
  ).toBeVisible();
  await expect(
    page.getByLabel("Indicador que quieres explorar", { exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByText("Lectura sobre tus datos actuales", { exact: true }),
  ).toBeVisible();
  const moment = page.locator(".training-moment").first();
  await expect(moment).toBeVisible();
  await moment.click();
  const detail = page.getByRole("dialog", { name: "Detalle de partida" });
  await expect(
    detail.getByRole("tab", { name: "Revisión", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await detail.getByRole("button", { name: "Cerrar detalle" }).click();
  expect(
    (
      await request.post("/api/annotations", {
        headers,
        data: {
          match_id: bootstrap.matches[0].match_id,
          goal_id: goal.id,
          kind: "reflection",
          body: "Entré sin saber dónde estaba su jungla.",
          exercise_applied: true,
        },
      })
    ).ok(),
  ).toBeTruthy();
  await page.reload();
  await expect(
    page.getByText("Hay datos o un objetivo distintos desde esta lectura", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.locator(".training-notes")).toContainText(
    "Entré sin saber dónde estaba su jungla.",
  );
  await page
    .getByRole("button", { name: "Visión general", exact: true })
    .click();
  await expect(
    page.getByLabel("Indicador que quieres explorar", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("group", { name: "Vista de evolución" })
    .getByRole("button", { name: "Mi entrenamiento", exact: true })
    .click();
  await expect(
    page.getByLabel("Indicador que quieres explorar", { exact: true }),
  ).toHaveCount(0);
  expect(inference).toHaveLength(0);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await page.screenshot({
    path: test.info().outputPath("training-evolution-mobile.png"),
    fullPage: true,
  });
});

test("el banner recupera campeón, identidad y rol de cada cuenta y funciona sin la imagen", async ({
  page,
  request,
}) => {
  const adc = await training(request, "BOTTOM", "survival"),
    support = await training(request, "UTILITY", "vision");
  await page.route("**/cdn/img/champion/splash/*", (route) =>
    route.fulfill({ status: 404, body: "Not available" }),
  );
  await selectProfile(request, adc.id);
  await page.goto("/#home");
  const banner = page.getByRole("region", { name: "Tu perfil de jugador" });
  await expect(banner).toContainText("Xayah");
  await expect(banner).toContainText("ADC");
  await expect(banner).toContainText(adc.label);
  await expect(banner.locator(".player-banner-art")).toHaveCount(0);
  await switchTo(page, support.label);
  await expect(banner).toContainText("Lux");
  await expect(banner).toContainText("Support");
  await expect(banner).toContainText(support.label);
  await expect(banner).not.toContainText("Xayah");
  await page.reload();
  await expect(banner).toContainText("Lux");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await page.screenshot({
    path: test.info().outputPath("player-banner-mobile.png"),
    fullPage: true,
  });
  await banner
    .getByRole("button", { name: "Editar perfil", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Datos y conexiones", exact: true }),
  ).toBeVisible();
});

test("el indicador filtrado recupera el foco desde el Plan y tras recargar", async ({
  page,
  request,
}) => {
  const profile = await training(request, "BOTTOM", "survival");
  await selectProfile(request, profile.id);
  await page.goto("/#evolution");
  const metric = page.getByLabel("Indicador que quieres explorar");
  await metric.selectOption("deaths");
  const size = page.getByLabel("Partidas por bloque");
  await size.selectOption("10");
  await expect(
    page.getByText("Cambios guardados", { exact: true }),
  ).toBeVisible();
  const evidence = page.locator(".evolution-case-button").last();
  await evidence.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Detalle de partida" });
  const video = await makeSyntheticVideo(page);
  await dialog
    .getByRole("tab", { name: "Revisión", exact: true })
    .press("Enter");
  await checkOfflineVideo(page, dialog, video);
  await dialog
    .getByRole("button", { name: /Ver objetivo en el Plan/ })
    .press("Enter");
  await expect(
    page.getByRole("heading", { name: "Elegir una salida tras las peleas" }),
  ).toBeFocused();
  const practice = page.getByRole("button", {
    name: /Abrir partida de práctica de/,
  });
  await practice.press("Enter");
  await expect(dialog.getByLabel("Vincular a un objetivo")).toHaveValue(
    profile.goalId,
  );
  await page.reload();
  await dialog.getByRole("button", { name: "Cerrar detalle" }).press("Enter");
  await expect(practice).toBeFocused();
  await page.goBack();
  await expect(metric).toHaveValue("deaths");
  await expect(size).toHaveValue("10");
  await expect(evidence).toBeFocused();
  // Half the CSS viewport models reflow at 200% on a 1440 × 1000 display.
  await page.setViewportSize({ width: 720, height: 500 });
  const comparison = page.locator(".evolution-values");
  await expect(comparison).toContainText("muertes");
  expect(
    await comparison.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true);
  await evidence.press("Enter");
  await expect(dialog).toBeVisible();
  await page.reload();
  await dialog.press("Escape");
  await expect(evidence).toBeFocused();
  await expect(metric).toHaveValue("deaths");
  await expect(size).toHaveValue("10");
});

test("los textos secundarios de Evolución mantienen el contraste sobre su fondo", async ({
  page,
  request,
}) => {
  const profile = await training(request, "BOTTOM", "survival");
  await selectProfile(request, profile.id);
  await page.goto("/#evolution");
  await expect(page.getByLabel("Indicador que quieres explorar")).toBeVisible();
  for (const selector of [
    ".workspace-label",
    ".sidebar-intent p",
    ".evolution-view > .source-note",
    ".app-footer",
  ]) {
    const text = page.locator(selector);
    await expect(text).toBeVisible();
    const contrast = await page.evaluate((selector) => {
      const element = document.querySelector(selector);
      if (!element) throw new Error(selector);
      // Estos cuatro textos tienen fondos sólidos y opacos.
      function luminance(rgb: string) {
        const match = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(rgb);
        if (!match) throw new Error(`Color sin resolver: ${rgb}`);
        const [r, g, b] = match.slice(1).map((value) => {
          const c = Number(value) / 255;
          return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      }
      const ink = luminance(getComputedStyle(element).color);
      for (
        let node: Element | null = element;
        node;
        node = node.parentElement
      ) {
        const style = getComputedStyle(node);
        if (style.backgroundImage !== "none")
          throw new Error("Se necesita medir el fondo compuesto");
        if (style.backgroundColor === "rgba(0, 0, 0, 0)") continue;
        const bg = luminance(style.backgroundColor);
        return (Math.max(ink, bg) + 0.05) / (Math.min(ink, bg) + 0.05);
      }
      throw new Error("Falta el fondo del texto");
    }, selector);
    expect(contrast, selector).toBeGreaterThanOrEqual(4.5);
  }
});

test("el seguimiento confirmado conserva la referencia en Plan y Evolución y aísla los perfiles", async ({
  page,
  request,
}) => {
  const risk = await training(request, "BOTTOM", "survival");
  const other = await training(request, "BOTTOM", "survival");
  await selectProfile(request, risk.id);
  await page.goto("/#plan");
  const panel = page.getByRole("region", {
    name: "Seguimiento de muertes por partida",
  });
  const start = panel.getByRole("button", { name: "Iniciar seguimiento" });
  const confirm = page
    .getByRole("dialog")
    .getByRole("button", { name: "Confirmar" });
  await start.click();
  await page.getByRole("button", { name: "Cancelar" }).click();
  await expect(start).toBeVisible();
  await start.click();
  await confirm.click();
  await expect(panel).toContainText("10/10 con datos");
  await expect(panel).toContainText("Faltan datos");
  const headers = { [PROFILE_HEADER]: risk.id };
  const previous = await (
    await request.get("/api/context", { headers })
  ).json();
  const tracked = previous.active_goals.find(
    (g: { id: string }) => g.id === risk.goalId,
  );
  expect(tracked.outcome.baseline.points).toHaveLength(10);
  const closeWithoutReview = await request.patch("/api/goals/" + risk.goalId, {
    headers,
    data: { status: "completed" },
  });
  expect([400, 409]).toContain(closeWithoutReview.status());
  delete tracked.outcome;
  expect(
    (await request.put("/api/context", { headers, data: previous })).status(),
  ).toBe(409);
  await panel.getByRole("button", { name: "Guardar revisión" }).click();
  await confirm.click();
  await expect(panel).toContainText("Revisión 1");
  const plan = await panel.locator(".outcome-blocks").first().innerText();
  await page
    .getByRole("button", { name: "Ver evolución", exact: true })
    .click();
  await page.reload();
  await expect(panel).toContainText("Revisión 1");
  expect(await panel.locator(".outcome-blocks").first().innerText()).toBe(plan);
  await switchTo(page, other.label);
  await expect(panel).toHaveCount(0);
  await switchTo(page, risk.label);
  await expect(panel).toContainText("Revisión 1");

  await page.goto("/#plan");
  await panel.getByRole("button", { name: "Ajustar ejercicio" }).click();
  const adjustment = "Decidir una salida antes de atacar";
  await page.getByLabel("Nuevo ejercicio").fill(adjustment);
  await confirm.click();
  await expect(panel).toContainText("Revisión 2");
  await page.reload();
  await expect(page.getByText(adjustment, { exact: true })).toBeVisible();
  await panel.getByRole("button", { name: "Cerrar objetivo" }).click();
  await confirm.click();
  await expect(panel).toHaveCount(0);
  await page.getByLabel("Mostrar completados y retirados").check();
  await expect(panel).toContainText("Revisión 3");
  await expect(
    panel.getByRole("button", { name: "Iniciar seguimiento" }),
  ).toHaveCount(0);
});

test("acuerdo personal en Inicio por teclado, correcciones, revisión y cambio de perfil", async ({
  page,
  request,
}) => {
  const { personalGoal } = await import("../lib/domain/training-agreement");
  const { terms } = JSON.parse(
    readFileSync(
      new URL("../tests/fixtures/personal-proposal.json", import.meta.url),
      "utf8",
    ),
  );
  async function personal(priority: string, multiple: boolean) {
    const { goalId, ...fixture } = await trainingFixture(
      "BOTTOM",
      "survival",
      3,
    );
    const goal = personalGoal(goalId, {
      id: goalId,
      version: 2,
      effective:
        Number(
          (fixture.document.matches[0] as { game_start_timestamp: number })
            .game_start_timestamp,
        ) - 1,
      previous: null,
      terms: { ...terms, priority },
    });
    fixture.document.coaching_context.active_goals = [goal];
    if (multiple)
      fixture.document.coaching_context.active_goals.push(
        personalGoal("otra", {
          ...goal.agreement!,
          id: "otra",
          terms: {
            ...terms,
            priority: "Volver a base",
            exercise: "Avisar al volver",
          },
        }),
      );
    const response = await request.post("/api/profiles", { data: fixture });
    expect(response.ok(), await response.text()).toBeTruthy();
    return { ...(await response.json()), label: fixture.label, goalId };
  }
  const a = await personal("Coordinar la entrada", true),
    b = await personal("Preparar la salida", false);
  await selectProfile(request, a.id);
  let turns = 0;
  const sent: string[] = [];
  await page.route("**/api/coach/threads/*/messages", async (route) => {
    turns++;
    const input = route.request().postDataJSON();
    sent.push(input.client_request_id);
    expect(input.content).not.toContain("BORRADOR");
    if (turns === 1) return route.abort();
    await route.fulfill({
      contentType: "application/x-ndjson",
      body:
        JSON.stringify({
          type: "done",
          message: { content: "Avisa al equipo antes de entrar." },
        }) + "\n",
    });
  });
  const headers = { [PROFILE_HEADER]: a.id };
  await request.patch("/api/workspace", {
    headers,
    data: { key: "coach.chatDraft", value: "BORRADOR" },
  });
  await page.goto("/#home");
  const select = page.getByRole("combobox", { name: "Próxima partida" });
  await select.press("ArrowDown");
  await expect(select).toHaveValue(a.goalId);
  await page.getByLabel("Nota opcional").fill("Antes del río");
  await select.press("ArrowDown");
  await expect(page.getByLabel("Nota opcional")).toHaveValue("");
  await select.press("ArrowUp");
  await expect(page.getByLabel("Nota opcional")).toHaveValue("Antes del río");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Omitir").press("Enter");
  let fail = true;
  await page.route("**/api/personal-training", (route) => {
    if (fail) {
      fail = false;
      return route.fulfill({ status: 503, json: { error: "Fallo de prueba" } });
    }
    return route.continue();
  });
  await button("Lo intenté").press("Enter");
  await expect(page.getByText(/Vuelve a elegir/)).toBeVisible();
  for (const label of ["Lo intenté", "No lo intenté", "No hubo ocasión"]) {
    await button(label).press("Enter");
    await expect(button(label)).toHaveAttribute("aria-pressed", "true");
  }
  await expect(
    page.getByText("Cambios guardados", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(button("No hubo ocasión")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByLabel("Nota opcional")).toHaveValue("Antes del río");
  expect(turns).toBe(0);
  await button("Consejo para la siguiente partida").press("Enter");
  await button("Reintentar · Consejo para la siguiente partida").press("Enter");
  await expect(page.getByText("Avisa al equipo antes de entrar.")).toHaveCount(
    1,
  );
  expect(sent[0]).toBe(sent[1]);
  await button("Revisar sesión").press("Enter");
  await expect(page.getByText("Avisa al equipo antes de entrar.")).toHaveCount(
    2,
  );
  expect(turns).toBe(3);
  expect(
    (await (await request.get("/api/workspace", { headers })).json())[
      "coach.chatDraft"
    ],
  ).toBe("BORRADOR");
  await switchTo(page, b.label);
  await expect(
    page.getByRole("heading", { name: "Preparar la salida" }).first(),
  ).toBeVisible();
  await expect(page.getByLabel("Nota opcional")).toHaveValue("");
  await switchTo(page, a.label);
  await expect(button("No hubo ocasión")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("Plan abre evidencia de la primera partida y conserva las ventanas locales sin Coach", async ({
  page,
  request,
}) => {
  const { personalGoal } = await import("../lib/domain/training-agreement");
  const { terms } = JSON.parse(
    readFileSync(
      new URL("../tests/fixtures/personal-proposal.json", import.meta.url),
      "utf8",
    ),
  );
  const { goalId, ...fixture } = await trainingFixture(
    "BOTTOM",
    "survival",
    15,
  );
  const games = fixture.document.matches as { game_start_timestamp: number }[];
  games.forEach((g, i) => {
    g.game_start_timestamp = 1750000000000 + i * 5 * 3600000;
  });
  const measure = {
    unit: "muertes",
    reference: 100,
    minimumGames: 5,
    windowGames: 5,
    rule: { source: "metric", metric: "deaths", aggregate: "mean" },
    target: { direction: "down", threshold: 1 },
  };
  fixture.document.coaching_context.active_goals = [
    personalGoal(goalId, {
      version: 2,
      id: goalId,
      effective: games[4].game_start_timestamp,
      previous: null,
      terms: { ...terms, measure },
    }),
    personalGoal("first", {
      version: 2,
      id: "first",
      effective: games[13].game_start_timestamp,
      previous: null,
      terms: { ...terms, priority: "Mi primera práctica" },
    }),
  ];
  const created = await request.post("/api/profiles", { data: fixture });
  expect(created.ok(), await created.text()).toBeTruthy();
  const profile = await created.json();
  await selectProfile(request, profile.id);
  await page.route("**/api/coach/**", (route) => route.abort());
  await page.goto("/#plan");
  await page
    .getByText("Los dos bloques alcanzan el criterio acordado.", {
      exact: true,
    })
    .click();
  await expect(page.getByText(/Segundo bloque.*5 de 5 partidas/)).toBeVisible();
  const first = page
    .locator(".goal-card")
    .filter({ hasText: "Mi primera práctica" });
  await first.getByText("Revisar partidas (1)", { exact: true }).click();
  await first.getByRole("button", { name: /Xayah/ }).click();
  const dialog = page.getByRole("dialog", { name: "Detalle de partida" });
  await expect(dialog.getByLabel("Vincular a un objetivo")).toHaveValue(
    "first",
  );
  await dialog.getByRole("button", { name: "Cerrar detalle" }).press("Enter");
  await expect(first).toBeVisible();
  await first.getByRole("button", { name: "Cerrar por logro" }).click();
  const close = page.getByRole("dialog", { name: /Cerrar por logro/ });
  await close.getByLabel("Motivo de la decisión").fill("Ya es habitual");
  await close.getByRole("checkbox").check();
  await close.getByRole("button", { name: /Confirmar/ }).click();
  await expect(close).toHaveCount(0);
  await page.getByLabel("Mostrar completados y retirados").check();
  await first.getByText("Historial de decisiones").click();
  await expect(first.getByText(/Ya es habitual/)).toBeVisible();
});

test("la falta de ocasión y la cronología ausente se distinguen al cambiar de cuenta durante el guardado", async ({
  page,
  request,
}) => {
  const { personalGoal } = await import("../lib/domain/training-agreement");
  const { terms } = JSON.parse(
    readFileSync(
      new URL("../tests/fixtures/personal-proposal.json", import.meta.url),
      "utf8",
    ),
  );
  async function create(missing: boolean) {
    const goalId = "shared-goal";
    const { label, role, document } = await trainingFixture(
      "BOTTOM",
      "survival",
      2,
      missing,
    );
    const fixture = { label, role, document };
    const measure = {
      unit: "%",
      reference: 50,
      minimumGames: 2,
      rule: {
        source: "events",
        reference: {
          type: "ELITE_MONSTER_KILL",
          team: "ally",
          monster: "DRAGON",
        },
        aggregate: "proportion",
        exists: {
          event: { type: "CHAMPION_KILL", team: "ally" },
          from: -60,
          through: 0,
          includeFrom: true,
          includeThrough: false,
        },
      },
      target: { direction: "up", threshold: 5 },
    };
    fixture.document.coaching_context.active_goals = [
      personalGoal(goalId, {
        version: 2,
        id: goalId,
        effective: 1,
        previous: null,
        terms: { ...terms, measure },
      }),
    ];
    const response = await request.post("/api/profiles", { data: fixture });
    expect(response.ok(), await response.text()).toBeTruthy();
    return { ...(await response.json()), label: fixture.label };
  }
  const a = await create(false),
    b = await create(true);
  await selectProfile(request, a.id);
  await page.route("**/api/coach/**", (route) => route.abort());
  await page.goto("/#home");
  await expect(page.getByText("Sin ocasión", { exact: true })).toBeVisible();
  await page.getByLabel("Partida de práctica").selectOption({ index: 1 });
  let release!: () => void, written!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  const persisted = new Promise<void>((resolve) => {
    written = resolve;
  });
  await page.route("**/api/personal-training", async (route) => {
    const response = await route.fetch();
    expect(response.ok()).toBeTruthy();
    written();
    await hold;
    await route.fulfill({ response }).catch(() => {
      /* The originating page has closed. */
    });
  });
  await page
    .getByRole("button", { name: "No hubo ocasión", exact: true })
    .press("Enter");
  await persisted;
  try {
    await switchTo(page, b.label);
  } finally {
    release();
  }
  await page.getByLabel("Partida de práctica").selectOption({ index: 1 });
  await expect(
    page.getByText("Falta la cronología.", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Respuesta guardada.", { exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "No hubo ocasión" }),
  ).toHaveAttribute("aria-pressed", "false");
  await switchTo(page, a.label);
  await page.getByLabel("Partida de práctica").selectOption({ index: 1 });
  await expect(
    page.getByRole("button", { name: "No hubo ocasión" }),
  ).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Plan de mejora" })
    .click();
  await expect(
    page.getByText(
      /Práctica declarada.*0 intentos.*1 sin ocasión.*1 sin responder/,
    ),
  ).toBeVisible();
});

test("el acuerdo guardado abre la referencia en Inicio y Plan sin duplicar la práctica", async ({
  page,
  request,
}) => {
  const { personalGoal } = await import("../lib/domain/training-agreement");
  const { referenceHref } = await import("../lib/domain/coach-references");
  const { terms } = JSON.parse(
    readFileSync(
      new URL("../tests/fixtures/personal-proposal.json", import.meta.url),
      "utf8",
    ),
  );
  const { goalId, ...fixture } = await trainingFixture("BOTTOM", "survival", 2);
  const match = fixture.document.matches[0] as { match_id: string };
  const reason =
    "Contrasta esta jugada. [Ejemplo](" + referenceHref(match.match_id) + ")";
  fixture.document.coaching_context.active_goals = [
    personalGoal(goalId, {
      version: 2,
      id: goalId,
      effective: 1,
      previous: null,
      terms: {
        ...terms,
        reason,
        exercise:
          "Avisar antes de iniciar. " +
          "Comprobar dónde están las amenazas antes de avanzar. ".repeat(5),
      },
    }),
    personalGoal("otra", {
      version: 2,
      id: "otra",
      effective: 1,
      previous: null,
      terms: {
        ...terms,
        priority: "Segunda prioridad " + "W".repeat(90),
        exercise: "Retirarse al río",
      },
    }),
  ];
  const response = await request.post("/api/profiles", { data: fixture });
  expect(response.ok(), await response.text()).toBeTruthy();
  await selectProfile(request, (await response.json()).id);
  await page.goto("/#home");
  const choice = page.getByRole("combobox", { name: "Próxima partida" });
  await choice.selectOption(goalId);
  await page.getByText("Mi acuerdo", { exact: true }).click();
  for (const zone of [
    page.getByRole("region", { name: "Tu siguiente paso" }),
    page.locator(".goal-card").filter({ hasText: terms.priority }),
  ]) {
    await expect(zone).toContainText("Contrasta esta jugada.");
    await expect(zone).not.toContainText("soloq://");
    await expect(zone.getByText(/Avisar antes de iniciar/)).toHaveCount(1);
    await checkCards();
    await zone.locator(".coach-reference-link").click();
    await expect(
      page.getByRole("dialog", { name: "Detalle de la referencia" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    if (page.url().endsWith("#home"))
      await page
        .getByRole("navigation")
        .getByRole("button", { name: "Plan de mejora" })
        .click();
  }

  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Evolución", exact: true })
    .click();
  await page.getByLabel("Objetivo que quieres revisar").selectOption("otra");
  await expect(page.locator(".evolution-focus h3")).toContainText(
    "Segunda prioridad",
  );
  await checkCards();

  async function checkCards() {
    for (const width of [1440, 1024, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      const overflow = await page
        .locator(
          ".training-next-step, .dashboard-goal, .goal-card, .evolution-focus",
        )
        .evaluateAll((cards) =>
          cards
            .filter(
              (card) =>
                card.scrollWidth > card.clientWidth + 1 ||
                card.getBoundingClientRect().right > innerWidth + 1,
            )
            .map((card) => card.className),
        );
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      if (page.url().endsWith("#plan")) {
        await expect(
          page.getByRole("button", { name: "Nuevo objetivo" }),
        ).not.toHaveCSS("font-size", "0px");
      }
      expect(overflow, page.url() + " a " + width + " px").toEqual([]);
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
  }
});
