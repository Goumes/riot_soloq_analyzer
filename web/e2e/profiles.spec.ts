import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { defaultContext } from "../lib/domain/importer";
import { normalizeRiotMatch } from "../lib/domain/riot-normalizer";
import {
  DEFAULT_PROFILE_ID,
  PROFILE_HEADER,
  type TrainingProfile,
} from "../lib/domain/profiles";

test.beforeEach(async ({ request }) => {
  await selectProfile(request, DEFAULT_PROFILE_ID);
});

test.afterEach(async ({ request }) => {
  await selectProfile(request, DEFAULT_PROFILE_ID);
});

async function selectProfile(request: APIRequestContext, id: string) {
  await expect(
    await request.post("/api/profiles/selection", { data: { id } }),
  ).toBeOK();
}

async function openAccounts(page: Page) {
  const trigger = page.getByRole("button", {
    name: /Cuenta activa:.*Cambiar cuenta/,
  });
  const mobileMenu = page.getByRole("button", {
    name: "Abrir menú",
    exact: true,
  });
  if (
    (await mobileMenu.isVisible()) &&
    !(await page
      .locator(".sidebar")
      .evaluate((element) => element.classList.contains("open")))
  )
    await mobileMenu.click();
  if ((await trigger.getAttribute("aria-expanded")) !== "true")
    await trigger.click();
}
async function chooseAccount(page: Page, label: string, waitForSwitch = true) {
  await openAccounts(page);
  await page.getByRole("menuitemradio").filter({ hasText: label }).click();
  if (waitForSwitch)
    await expect(
      page.getByRole("button", {
        name: /Cuenta activa:.*Cambiar cuenta/,
        includeHidden: true,
      }),
    ).toContainText(label);
}

async function accountDocument(role: "BOTTOM" | "MIDDLE", riotId: string) {
  const fixture = JSON.parse(
    readFileSync(
      new URL("../tests/fixtures/riot-parity.json", import.meta.url),
      "utf8",
    ),
  );
  const player = {
    riot_id: riotId,
    puuid: randomUUID(),
    platform: "euw1",
    regional_routing: "europe",
  };
  const participant = fixture.raw_match.info.participants.find(
    (item: { teamId: number; teamPosition: string }) =>
      item.teamId === 100 && item.teamPosition === role,
  );
  participant.puuid = player.puuid;
  fixture.raw_match.metadata.matchId = fixture.raw_timeline.metadata.matchId =
    "EUW1_9000001";
  return {
    schema_version: 3,
    player,
    coaching_context: defaultContext(player, role),
    matches: [
      await normalizeRiotMatch(fixture.raw_match, fixture.raw_timeline, player),
    ],
  };
}

async function createProfile(
  request: APIRequestContext,
  role: "BOTTOM" | "MIDDLE",
  riotId: string,
  label: string,
): Promise<TrainingProfile> {
  const document = await accountDocument(role, riotId);
  const response = await request.post("/api/profiles", {
    data: {
      label: `${label} · ${document.player.puuid.slice(0, 8)}`,
      role,
      document,
    },
  });
  await expect(response).toBeOK();
  return response.json();
}

async function createProfilePair(request: APIRequestContext) {
  const primary = await createProfile(
    request,
    "BOTTOM",
    "Primary#TEST",
    "Principal",
  );
  const mid = await createProfile(request, "MIDDLE", "Mid#TEST", "Mid");
  await selectProfile(request, primary.id);
  return { primary, mid };
}

async function setCoachChatMode(
  request: APIRequestContext,
  ...profileIds: string[]
) {
  for (const id of profileIds) {
    await expect(
      await request.patch("/api/workspace", {
        headers: { [PROFILE_HEADER]: id },
        data: { key: "coach.mode", value: "chat" },
      }),
    ).toBeOK();
  }
}

test("creates a mid account, switches training without mixing goals or matches and preserves the selection", async ({
  page,
  request,
}) => {
  const baseline = await (await request.get("/api/bootstrap")).json();
  const goal = await request.post("/api/goals", {
    data: {
      focus: "Objetivo exclusivo de la principal",
      role: "BOTTOM",
      exercise: "Revisar salidas",
      review_after_games: 5,
    },
  });
  expect(goal.ok()).toBeTruthy();
  await page.goto("/#plan");
  await expect(
    page.getByText("Objetivo exclusivo de la principal", { exact: true }),
  ).toBeVisible();
  await openAccounts(page);
  await page
    .getByRole("menuitem", { name: "Añadir cuenta", exact: true })
    .click();
  const modal = page.getByRole("dialog", {
    name: "Añadir cuenta de entrenamiento",
  });
  await modal.getByLabel("Nombre del entrenamiento").fill("Práctica de mid");
  await modal.getByLabel("Rol de entrenamiento").selectOption("MIDDLE");
  await modal.getByLabel("Cómo añadir la cuenta").selectOption("json");
  const document = await accountDocument("MIDDLE", "Mid#TEST");
  await modal.getByLabel("JSON completo de la cuenta").setInputFiles({
    name: "synthetic-mid.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(document)),
  });
  await modal
    .getByRole("button", { name: "Crear entrenamiento", exact: true })
    .click();
  const selector = page.getByRole("button", {
    name: /Cuenta activa:.*Cambiar cuenta/,
  });
  await expect(selector).toContainText("Práctica de mid");
  const profiles = await (await request.get("/api/profiles")).json();
  const profile = profiles.find(
    (item: TrainingProfile) => item.player?.puuid === document.player.puuid,
  );
  await expect(selector).toContainText("Práctica de mid");
  await expect(
    page.getByText("Objetivo exclusivo de la principal", { exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Mi entrenamiento", exact: true })
    .click();
  await expect(page.getByRole("heading", { name: "Mid" })).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Tu perfil de jugador" })
      .getByText("Mid#TEST", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(selector).toContainText("Práctica de mid");
  const exported = await request.get("/api/export", {
    headers: { [PROFILE_HEADER]: profile.id },
  });
  expect(exported.ok()).toBeTruthy();
  const copy = await exported.json();
  expect(copy.player.puuid).toBe(document.player.puuid);
  expect(copy.matches).toHaveLength(1);
  expect(copy.matches[0].role).toBe("MIDDLE");
  expect(copy.coaching_context.active_goals).toHaveLength(0);
  const primaryThread = await (
    await request.post("/api/coach/threads", {
      headers: { [PROFILE_HEADER]: "default" },
      data: { title: "Coach de la principal", match_ids: [], goal_ids: [] },
    })
  ).json();
  const midThreadResponse = await request.post("/api/coach/threads", {
    headers: { [PROFILE_HEADER]: profile.id },
    data: { title: "Coach de mid", match_ids: [], goal_ids: [] },
  });
  expect(midThreadResponse.ok()).toBeTruthy();
  const midThread = await midThreadResponse.json();
  const privateThread = await request.get(
    `/api/coach/threads/${primaryThread.id}`,
    { headers: { [PROFILE_HEADER]: profile.id } },
  );
  expect(privateThread.status()).toBe(404);
  const midThreads = await (
    await request.get("/api/coach/threads", {
      headers: { [PROFILE_HEADER]: profile.id },
    })
  ).json();
  expect(midThreads.map((thread: { id: string }) => thread.id)).toEqual([
    midThread.id,
  ]);
  const wrongImport = await request.post("/api/import", {
    headers: { [PROFILE_HEADER]: "default" },
    data: document,
  });
  expect(wrongImport.status()).toBe(400);
  await openAccounts(page);
  await page
    .getByRole("menuitem", { name: "Editar entrenamiento", exact: true })
    .click();
  const editor = page.getByRole("dialog", { name: "Editar entrenamiento" });
  await editor.getByLabel("Nombre del entrenamiento").fill("Mid · oleadas");
  await editor
    .getByRole("button", { name: "Guardar entrenamiento", exact: true })
    .click();
  await expect(selector).toContainText("Mid · oleadas");
  await chooseAccount(
    page,
    baseline.profiles.find((item: { id: string }) => item.id === "default")
      .label,
  );
  await expect(
    page.getByRole("heading", {
      name: baseline.player.riot_id.split("#")[0],
    }),
  ).toBeVisible();
  const restored = await (await request.get("/api/bootstrap")).json();
  expect(restored.matches).toHaveLength(baseline.matches.length);
  expect(
    restored.matches.find(
      (match: { match_id: string }) => match.match_id === "EUW1_9000001",
    ).champion,
  ).toBe("Xayah");
  expect(
    restored.context.active_goals.some(
      (item: { focus: string }) =>
        item.focus === "Objetivo exclusivo de la principal",
    ),
  ).toBeTruthy();
});

test("mobile training selection fits the screen and remains independent between tabs", async ({
  page,
  request,
  context,
}) => {
  const mobile = await createProfile(
    request,
    "MIDDLE",
    "MobileMid#TEST",
    "Mid móvil",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await chooseAccount(page, mobile.label);
  await expect(page.getByRole("heading", { name: "MobileMid" })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  const other = await context.newPage();
  await other.goto("/");
  await openAccounts(other);
  await expect(
    other.getByRole("button", { name: /Cuenta activa:.*Mid móvil/ }),
  ).toBeVisible();
  const primary = (await (await request.get("/api/profiles")).json()).find(
    (item: { id: string }) => item.id === "default",
  );
  await chooseAccount(other, primary.label);
  await expect(
    other.getByRole("button", {
      name: /Cuenta activa:.*Cambiar cuenta/,
      includeHidden: true,
    }),
  ).toContainText(primary.label);
  await page.reload();
  await page.getByRole("button", { name: "Abrir menú", exact: true }).click();
  await expect(
    page.getByRole("button", { name: /Cuenta activa:.*Cambiar cuenta/ }),
  ).toContainText("Mid móvil");
  await other.close();
});

test("filters, preferences and coaching drafts persist in the database across accounts and new browsers", async ({
  page,
  request,
  browser,
}) => {
  const { primary, mid } = await createProfilePair(request);
  await setCoachChatMode(request, primary.id, mid.id);
  await page.goto("/#matches");
  await page.getByPlaceholder("Buscar campeón, rival o ID…").fill("Xayah");
  await page.getByLabel("Filtrar resultado").selectOption("win");
  await page
    .getByRole("button", { name: "Datos y conexiones", exact: true })
    .click();
  await expect(
    page.getByRole("textbox", { name: "Clave de API de Riot" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", {
      name: "Comprobar conexión con Riot",
      exact: true,
    }),
  ).toBeDisabled();
  await page.getByLabel("Rango objetivo").fill("DIAMOND");
  await page.getByLabel("Campeón principal").fill("Ahri");
  await page.getByLabel("Tiempo disponible").fill("Tres partidas por semana");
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
    .getByRole("button", { name: "Mi entrenamiento", exact: true })
    .click();
  await expect(
    page
      .getByRole("region", { name: "Tu perfil de jugador" })
      .locator(".player-banner-champion"),
  ).toContainText("Ahri");
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Coach de IA", exact: false })
    .click();
  const draft = page.getByRole("textbox", { name: "Tu mensaje al coach" });
  await draft.fill("Pregunta exclusiva de la principal sin enviar");
  await chooseAccount(page, mid.label);
  await expect(
    page.getByRole("button", { name: /Cuenta activa:.*Cambiar cuenta/ }),
  ).toContainText(mid.label);
  await expect(draft).toHaveValue("");
  await draft.fill("Pregunta exclusiva de mid sin enviar");
  await page
    .getByRole("tab", { name: "Paquetes y sesiones anteriores", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Pregunta para el coach", exact: true })
    .fill("¿Cómo gestiono la oleada de mid?");
  await chooseAccount(page, primary.label);
  await expect(draft).toHaveValue(
    "Pregunta exclusiva de la principal sin enviar",
  );
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Mis partidas", exact: true })
    .click();
  await expect(
    page.getByPlaceholder("Buscar campeón, rival o ID…"),
  ).toHaveValue("Xayah");
  await expect(page.getByLabel("Filtrar resultado")).toHaveValue("win");
  await chooseAccount(page, mid.label);
  await expect(
    page.getByPlaceholder("Buscar campeón, rival o ID…"),
  ).toHaveValue("");
  const midWorkspace = await (
    await request.get("/api/workspace", {
      headers: { [PROFILE_HEADER]: mid.id },
    })
  ).json();
  expect(midWorkspace["coach.chatDraft"]).toBe(
    "Pregunta exclusiva de mid sin enviar",
  );
  expect(midWorkspace["coach.manualQuestion"]).toBe(
    "¿Cómo gestiono la oleada de mid?",
  );
  const fresh = await browser.newContext();
  const other = await fresh.newPage();
  await other.goto("/#coach");
  await expect(
    other.getByRole("tab", {
      name: "Paquetes y sesiones anteriores",
      exact: true,
    }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(
    other.getByRole("textbox", { name: "Pregunta para el coach", exact: true }),
  ).toHaveValue("¿Cómo gestiono la oleada de mid?");
  const copy = await (
    await request.get("/api/export", { headers: { [PROFILE_HEADER]: mid.id } })
  ).json();
  expect(copy.web_workspace["coach.chatDraft"]).toBe(
    "Pregunta exclusiva de mid sin enviar",
  );
  expect(copy.coaching_context.player_profile.main_role).toBe("MIDDLE");
  await fresh.close();
  await chooseAccount(page, primary.label);
});

test("a failed draft save prevents account changes until retry succeeds", async ({
  page,
  request,
}) => {
  const { primary, mid } = await createProfilePair(request);
  await setCoachChatMode(request, primary.id);
  let fails = true;
  await page.route("**/api/workspace", (route) =>
    fails && route.request().method() === "PATCH"
      ? route.fulfill({
          status: 503,
          json: { error: "Error temporal de guardado" },
        })
      : route.continue(),
  );
  await page.goto("/#coach");
  const draft = page.getByRole("textbox", { name: "Tu mensaje al coach" });
  await draft.fill(
    "Este borrador debe conservarse incluso al fallar la conexión",
  );
  await chooseAccount(page, mid.label, false);
  await expect(page.getByRole("alert")).toContainText(
    "Reintenta antes de cambiar de cuenta",
  );
  await expect(draft).toHaveValue(
    "Este borrador debe conservarse incluso al fallar la conexión",
  );
  fails = false;
  await page
    .getByRole("button", { name: "Reintentar guardado", exact: true })
    .click();
  await expect(
    page.getByText("Cambios guardados", { exact: true }),
  ).toBeVisible();
  await chooseAccount(page, mid.label);
  await expect(
    page.getByRole("button", { name: /Cuenta activa:.*Cambiar cuenta/ }),
  ).toContainText(mid.label);
  const workspace = await (
    await request.get("/api/workspace", {
      headers: { [PROFILE_HEADER]: primary.id },
    })
  ).json();
  expect(workspace["coach.chatDraft"]).toBe(
    "Este borrador debe conservarse incluso al fallar la conexión",
  );
});

test("goal and review drafts, saved reflections, sessions and replay links remain private to their account", async ({
  page,
  request,
}) => {
  const { primary, mid } = await createProfilePair(request);
  await page.goto("/#plan");
  await page
    .getByRole("button", { name: "Nuevo objetivo", exact: true })
    .click();
  let goalDialog = page.getByRole("dialog", {
    name: "Nuevo foco de entrenamiento",
  });
  await goalDialog
    .getByLabel("¿Qué habilidad quieres trabajar?", { exact: true })
    .fill("Borrador de objetivo persistente");
  await goalDialog
    .getByLabel("Ejercicio concreto", { exact: true })
    .fill("Revisar una decisión por partida");
  await goalDialog
    .getByLabel("Partidas hasta revisar (opcional)", { exact: true })
    .fill("7");
  await goalDialog.getByRole("button", { name: "Cerrar", exact: true }).click();
  await chooseAccount(page, mid.label);
  await expect(
    page.getByRole("heading", { name: "Tu plan de mejora" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Nuevo objetivo", exact: true })
    .click();
  await expect(
    page
      .getByRole("dialog")
      .getByLabel("¿Qué habilidad quieres trabajar?", { exact: true }),
  ).toHaveValue("");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Cerrar", exact: true })
    .click();
  await chooseAccount(page, primary.label);
  await page
    .getByRole("button", { name: "Nuevo objetivo", exact: true })
    .click();
  goalDialog = page.getByRole("dialog", {
    name: "Nuevo foco de entrenamiento",
  });
  await expect(
    goalDialog.getByLabel("¿Qué habilidad quieres trabajar?", { exact: true }),
  ).toHaveValue("Borrador de objetivo persistente");
  for (const [name, value] of Object.entries({
    reason: "Ayudar al equipo",
    situation: "Al entrar en el río",
    success: "Esperar respuesta",
    question: "¿Qué comuniqué?",
    reviewWhen: "Tras la pelea",
    adjustWhen: "Si llego tarde",
    closeWhen: "Cuando sea habitual",
  }))
    await goalDialog.locator(`[name="${name}"]`).fill(value);
  await goalDialog
    .getByRole("button", { name: "Guardar objetivo", exact: true })
    .click();
  await expect(
    page.getByText("Borrador de objetivo persistente", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Mis partidas", exact: true })
    .click();
  await page.locator(".history-panel .match-row").first().click();
  let detail = page.getByRole("dialog", { name: "Detalle de partida" });
  await detail.getByRole("tab", { name: "Revisión", exact: true }).click();
  await detail.getByRole("button", { name: /^Notas/ }).click();
  await detail
    .getByLabel("¿Qué ocurrió y qué información tenías?", { exact: true })
    .fill("Reflexión de la principal que no debe mezclarse con mid");
  await detail
    .getByRole("button", { name: "Cerrar detalle", exact: true })
    .click();
  await chooseAccount(page, mid.label);
  await page.locator(".history-panel .match-row").first().click();
  detail = page.getByRole("dialog", { name: "Detalle de partida" });
  await detail.getByRole("tab", { name: "Revisión", exact: true }).click();
  await detail.getByRole("button", { name: /^Notas/ }).click();
  await expect(
    detail.getByLabel("¿Qué ocurrió y qué información tenías?", {
      exact: true,
    }),
  ).toHaveValue("");
  await detail
    .getByRole("button", { name: "Cerrar detalle", exact: true })
    .click();
  await chooseAccount(page, primary.label);
  await page.locator(".history-panel .match-row").first().click();
  detail = page.getByRole("dialog", { name: "Detalle de partida" });
  await detail.getByRole("tab", { name: "Revisión", exact: true }).click();
  await detail.getByRole("button", { name: /^Notas/ }).click();
  await expect(
    detail.getByLabel("¿Qué ocurrió y qué información tenías?", {
      exact: true,
    }),
  ).toHaveValue("Reflexión de la principal que no debe mezclarse con mid");
  await detail
    .getByRole("button", { name: "Guardar reflexión", exact: true })
    .click();
  await expect(
    detail.getByText(
      "Reflexión de la principal que no debe mezclarse con mid",
      { exact: true },
    ),
  ).toBeVisible();
  await detail.getByText("Vincular vídeo", { exact: true }).click();

  await detail
    .getByRole("textbox", { name: "URL del VOD", exact: true })
    .fill("https://media.example/review");
  await detail
    .getByRole("button", { name: "Guardar VOD", exact: true })
    .click();
  await expect(
    page.getByText("Enlace del VOD guardado.", { exact: true }),
  ).toBeVisible();
  await detail
    .getByRole("button", { name: "Cerrar detalle", exact: true })
    .click();
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Coach de IA", exact: false })
    .click();
  await page
    .getByRole("tab", { name: "Paquetes y sesiones anteriores", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Guardar sesión", exact: true })
    .first()
    .click();
  const session = page.getByRole("dialog", {
    name: "Guardar una sesión con tu coach",
  });
  await session
    .getByLabel("Título de la sesión", { exact: true })
    .fill("Sesión de revisión principal");
  await session
    .getByLabel("Respuesta o notas de la sesión", { exact: true })
    .fill("Conclusiones conservadas en la base de datos de la principal.");
  await session
    .getByRole("button", { name: "Guardar sesión", exact: true })
    .click();
  await expect(
    page.getByText("Sesión de revisión principal", { exact: true }),
  ).toBeVisible();
  const exported = await (
    await request.get("/api/export", {
      headers: { [PROFILE_HEADER]: primary.id },
    })
  ).json();
  expect(
    exported.coaching_context.active_goals.find(
      (goal: { focus: string }) =>
        goal.focus === "Borrador de objetivo persistente",
    ).review_after_games,
  ).toBe(7);
  expect(
    exported.web_annotations.some((note: { body: string }) =>
      note.body.includes("no debe mezclarse"),
    ),
  ).toBeTruthy();
  expect(
    exported.web_annotations.some(
      (note: { vod_url: string | null }) =>
        note.vod_url === "https://media.example/review",
    ),
  ).toBeTruthy();
  expect(
    exported.web_sessions.some(
      (item: { title: string }) =>
        item.title === "Sesión de revisión principal",
    ),
  ).toBeTruthy();
  const privateCopy = await (
    await request.get("/api/export", { headers: { [PROFILE_HEADER]: mid.id } })
  ).json();
  expect(privateCopy.web_annotations).toHaveLength(0);
  expect(privateCopy.web_sessions).toHaveLength(0);
  await expect(
    page.getByText("Cambios guardados", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByText("Sesión de revisión principal", { exact: true }),
  ).toBeVisible();
});

test("the account menu supports keyboard navigation and a stale tab recovers a valid profile", async ({
  page,
}) => {
  await page.addInitScript(() =>
    sessionStorage.setItem(
      "soloq.training.profile",
      "11111111-1111-4111-8111-111111111111",
    ),
  );
  await page.goto("/");
  const trigger = page.getByRole("button", {
    name: /Cuenta activa:.*Cambiar cuenta/,
  });
  await expect(trigger).toBeVisible();
  await trigger.focus();
  await trigger.press("ArrowDown");
  const menu = page.getByRole("menu", {
    name: "Cuentas de entrenamiento",
    exact: true,
  });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("menuitemradio").first()).toBeFocused();
  await menu.getByRole("menuitemradio").first().press("End");
  await expect(
    menu.getByRole("menuitem", { name: "Añadir cuenta", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test("una partida pendiente con el mismo ID no recupera el foco de otra cuenta", async ({
  page,
  request,
}) => {
  const { primary, mid } = await createProfilePair(request);
  const selection = Promise.withResolvers<void>();
  const captured = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const delivered = Promise.withResolvers<void>();
  const path = "**/api/matches/EUW1_9000001";
  await page.route("**/api/profiles/selection", async (route) => {
    await selection.promise;
    await route.continue();
  });
  await page.route(path, async (route) => {
    if (route.request().headers()[PROFILE_HEADER.toLowerCase()] !== primary.id)
      return route.continue();
    const response = await route.fetch();
    captured.resolve();
    await release.promise;
    await route.fulfill({ response });
    delivered.resolve();
  });
  await page.goto("/#evolution");
  const origin = page.locator(".evolution-case-button").first();
  await expect(origin).toBeVisible();
  // The account switch is already in flight when a deep link arrives.
  await chooseAccount(page, mid.label, false);
  await page.evaluate(() => {
    location.hash = "evolution?match=EUW1_9000001";
  });
  await captured.promise;
  await expect(page.getByRole("dialog")).toContainText("Cargando el detalle");
  selection.resolve();
  const account = page.getByRole("button", { name: /Cuenta activa:/ });
  await expect(account).toContainText(mid.label);
  release.resolve();
  await delivered.promise;
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const pending = page.waitForRequest(path);
  await origin.press("Enter");
  expect((await pending).headers()[PROFILE_HEADER.toLowerCase()]).toBe(mid.id);
  await expect(page.getByRole("dialog")).toContainText("Resumen");
  await page.goBack();
  await expect(origin).toBeFocused();
  await expect(account).toContainText(mid.label);
});

test("Adelante descarta un enlace de otra cuenta aunque coincida la partida", async ({
  page,
  request,
}) => {
  const { mid } = await createProfilePair(request);
  await page.goto("/#evolution");
  const origin = page.locator(".evolution-case-button").first();
  await expect(origin).toBeVisible();
  await page.evaluate(() => {
    location.hash = "evolution?match=EUW1_9000001&tab=review&at=30";
  });
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await chooseAccount(page, mid.label);
  await page.goForward();
  await expect(page).toHaveURL(/#evolution$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await origin.press("Enter");
  await expect(page.getByRole("tab", { name: "Resumen" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.keyboard.press("Escape");
  await expect(origin).toBeFocused();
});

test("historial local durante una apertura lenta, filtros, continuación y cambio de cuenta", async ({
  page,
  request,
}) => {
  const { primary, mid } = await createProfilePair(request);
  const actions: string[] = [];
  let steps = 0,
    turns = 0;
  const release = Promise.withResolvers<void>();
  await page.route("**/api/bootstrap", async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    await route.fulfill({
      json: {
        ...data,
        settings: { ...data.settings, riot_key_configured: true },
        history: {
          pending: data.active_profile_id === primary.id ? 4 : 0,
          gaps: 0,
        },
      },
    });
  });
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().includes("/api/chat")) turns++;
    if (r.url().includes("/step")) steps++;
  });
  await page.route("**/api/refresh", async (route) => {
    const action = route.request().postDataJSON().action;
    actions.push(action);
    if (action === "open") await release.promise;
    await route.fulfill({
      json: {
        id: "synthetic",
        profile_id: primary.id,
        status: action === "continue" ? "pending" : "completed",
        action,
        added: 0,
        total: action === "continue" ? 4 : 0,
        errors: [],
      },
    });
  });
  await page.goto("/#matches");
  const search = page.getByLabel("Buscar partida");
  await expect(search).toBeVisible();
  await expect.poll(() => actions).toEqual(["open"]);
  await search.fill("sincoincidencias");
  await expect(
    page.getByText("No hay partidas con estos filtros"),
  ).toBeVisible();
  await expect(page.getByText(/Pendientes: 4/)).toBeVisible();
  release.resolve();
  const more = page.getByRole("button", { name: /Cargar anteriores/ });
  await expect(more).toBeEnabled();
  await more.focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => actions).toEqual(["open", "older"]);
  await expect(search).toHaveValue("sincoincidencias");
  await page.getByRole("button", { name: "Continuar", exact: true }).click();
  await expect.poll(() => actions).toEqual(["open", "older", "continue"]);
  await chooseAccount(page, mid.label);
  await expect(page.getByText(/Pendientes: 4/)).toHaveCount(0);
  await expect(search).toHaveValue("");
  expect(actions).toEqual(["open", "older", "continue"]);
  expect(steps).toBe(0);
  expect(turns).toBe(0);
});

test("alta Riot única, acceso a las incorporaciones y reconexión manual", async ({
  page,
  request,
}) => {
  const created = await createProfile(request, "BOTTOM", "New#TEST", "Alta");
  const actions: string[] = [];
  await page.route("**/api/bootstrap", async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    await route.fulfill({
      json: {
        ...data,
        settings: { ...data.settings, riot_key_configured: true },
      },
    });
  });
  await page.route("**/api/profiles", (route) =>
    route.fulfill({ status: 201, json: created }),
  );
  await page.route("**/api/refresh", async (route) => {
    const action = route.request().postDataJSON().action;
    actions.push(action);
    if (action === "open") return route.abort();
    await route.fulfill({
      json: {
        id: "synthetic",
        profile_id: created.id,
        status: "completed",
        action,
        added: 1,
        added_ids: ["EUW1_9000001"],
        total: 1,
        errors: [],
      },
    });
  });
  await page.goto("/");
  await openAccounts(page);
  await page
    .getByRole("menuitem", { name: "Añadir cuenta", exact: true })
    .click();
  const modal = page.getByRole("dialog", {
    name: "Añadir cuenta de entrenamiento",
  });
  await modal.getByLabel("Nombre del entrenamiento").fill("Alta");
  await modal.getByPlaceholder("Nombre#TAG").fill("New#TEST");
  await modal
    .getByRole("button", { name: "Crear entrenamiento", exact: true })
    .click();
  await expect.poll(() => actions).toEqual(["open", "link"]);
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Mis partidas" })
    .click();
  const search = page.getByLabel("Buscar partida");
  await search.fill("Xayah");
  await page.getByText(/1 partida incorporada/).click();
  await page.getByRole("button", { name: "EUW1_9000001", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "Detalle de partida" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(search).toHaveValue("Xayah");
  expect(actions).toEqual(["open", "link"]);
  await page.reload();
  await expect.poll(() => actions).toEqual(["open", "link", "open"]);
  const manual = page.getByRole("button", { name: "Refrescar partidas" });
  await manual.click();
  await expect.poll(() => actions).toEqual(["open", "link", "open", "update"]);
  await expect(manual).toBeEnabled();
});

test("al volver solo consulta el perfil que lo pidió y respeta una pausa entre pasos", async ({
  page,
  request,
}) => {
  const { primary, mid } = await createProfilePair(request);
  await page.clock.install();
  const actions: string[] = [];
  let steps = 0,
    turns = 0;
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().includes("/api/chat")) turns++;
  });
  await page.route("**/api/bootstrap", async (route) => {
    const response = await route.fetch();
    const data = await response.json();
    data.settings.riot_key_configured = true;
    if (steps) data.active_refresh = { action: "signal" };
    await route.fulfill({ json: data });
  });
  const job = {
    id: "synthetic",
    profile_id: primary.id,
    added: 0,
    total: 0,
    errors: [],
    status: "completed",
  };
  await page.route("**/api/refresh", async (route) => {
    const action = route.request().postDataJSON().action;
    actions.push(action);
    await route.fulfill({
      json: {
        ...job,
        action,
        ...(action === "signal" && actions.includes("update")
          ? { status: "pending", total: 2 }
          : {}),
      },
    });
  });
  await page.route("**/api/refresh/synthetic/step", async (route) => {
    steps++;
    await route.fulfill({
      json: {
        ...job,
        action: "signal",
        total: 2,
        status: "pending",
        retry_after_seconds: 12,
      },
    });
  });
  const away = async (ms: number) => {
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await page.clock.fastForward(ms);
    await page.evaluate(() => {
      window.dispatchEvent(new Event("focus"));
      window.dispatchEvent(new Event("focus"));
    });
  };
  const option = page.getByRole("checkbox", { name: /Actualizar al volver/ });
  const manual = page.getByRole("button", { name: "Refrescar partidas" });
  await page.goto("/#matches");
  await expect(option).not.toBeChecked();
  await expect.poll(() => actions).toEqual(["open"]);
  await expect(manual).toBeEnabled();
  await away(61000);
  const saved = page.waitForResponse(
    (r) =>
      r.url().endsWith("/api/workspace") &&
      r.request().postDataJSON()?.key === "matches.onReturn",
  );
  await option.check();
  expect((await saved).ok()).toBe(true);
  await chooseAccount(page, mid.label);
  await expect(option).not.toBeChecked();
  await away(61000);
  await chooseAccount(page, primary.label);
  await expect(option).toBeChecked();
  await away(1000);
  expect(actions).toEqual(["open"]);
  await away(61000);
  await expect.poll(() => actions).toEqual(["open", "signal"]);
  await expect(manual).toBeEnabled();
  await manual.click();
  await expect.poll(() => actions).toEqual(["open", "signal", "update"]);
  await expect(manual).toBeEnabled();
  await page.clock.fastForward(65000);
  await away(61000);
  await expect.poll(() => steps).toBe(1);
  await expect(page.getByText(/Descarga en pausa/)).toBeVisible();
  await page.clock.fastForward(125000);
  await page.getByRole("button", { name: "Continuar", exact: true }).click();
  await expect
    .poll(() => actions)
    .toEqual(["open", "signal", "update", "signal", "continue"]);
  await expect(manual).toBeEnabled();
  expect(steps).toBe(1);
  expect(turns).toBe(0);
});

test("una respuesta en Inicio queda en el perfil que la pidió", async ({
  page,
  request,
}) => {
  const { primary, mid } = await createProfilePair(request);
  let sent = 0;
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/coach/status", (route) =>
    route.fulfill({
      json: {
        connected: true,
        authenticated: true,
        models: [
          {
            model: "test",
            display_name: "Prueba",
            efforts: [],
            default_effort: null,
            is_default: true,
          },
        ],
      },
    }),
  );
  await page.route("**/api/coach/threads/*/messages", async (route) => {
    sent++;
    expect(route.request().headers()[PROFILE_HEADER.toLowerCase()]).toBe(
      primary.id,
    );
    expect(route.request().postDataJSON().match_ids).toEqual([]);
    await wait;
    await route.fulfill({
      contentType: "application/x-ndjson",
      body:
        JSON.stringify({
          type: "error",
          message: "Respuesta del primer perfil",
        }) + "\n",
    });
  });
  await page.goto("/");
  const open = page.getByRole("button", {
    name: "Conversar con el Coach",
    exact: true,
  });
  await open.click();
  const draft = page.getByLabel("Tu mensaje al coach");
  await draft.fill("Primer perfil");
  expect(sent).toBe(0);
  await page.getByRole("button", { name: "Enviar mensaje al coach" }).click();
  await expect.poll(() => sent).toBe(1);
  await draft.fill("Otra duda del primer perfil");
  await chooseAccount(page, mid.label);
  release();
  await open.click();
  await expect(draft).toHaveValue("");
  await draft.fill("Borrador del segundo perfil");
  await expect(page.getByText("Respuesta del primer perfil")).toHaveCount(0);
  await chooseAccount(page, primary.label);
  await open.click();
  await expect(draft).toHaveValue("Otra duda del primer perfil");
  expect(sent).toBe(1);
});
