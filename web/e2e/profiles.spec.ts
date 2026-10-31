import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { defaultContext } from "../lib/domain/importer";
import { normalizeRiotMatch } from "../lib/domain/riot-normalizer";
import { PROFILE_HEADER } from "../lib/domain/profiles";

test.beforeEach(async ({ request }) => {
  await request.post("/api/profiles/selection", { data: { id: "default" } });
});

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
      page.getByRole("button", { name: /Cuenta activa:.*Cambiar cuenta/ }),
    ).toContainText(label);
}

async function midDocument(puuid = "player-4", riotId = "Mid#TEST") {
  const fixture = JSON.parse(
    readFileSync(
      new URL("../tests/fixtures/riot-parity.json", import.meta.url),
      "utf8",
    ),
  );
  const player = {
    riot_id: riotId,
    puuid,
    platform: "euw1",
    regional_routing: "europe",
  };
  fixture.raw_match.metadata.matchId = fixture.raw_timeline.metadata.matchId =
    "EUW1_9000001";
  return {
    schema_version: 3,
    player,
    coaching_context: defaultContext(player, "MIDDLE"),
    matches: [
      await normalizeRiotMatch(fixture.raw_match, fixture.raw_timeline, player),
    ],
  };
}

test("creates a mid account, switches training without mixing goals or matches and preserves the selection", async ({
  page,
  request,
}) => {
  await request.post("/api/profiles/selection", { data: { id: "default" } });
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
  await modal.getByLabel("JSON completo de la cuenta").setInputFiles({
    name: "synthetic-mid.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(await midDocument())),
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
    (item: { player: { puuid: string } }) => item.player.puuid === "player-4",
  );
  await expect(selector).toContainText("Práctica de mid");
  await expect(
    page.getByText("Objetivo exclusivo de la principal", { exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Mi entrenamiento", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Vamos a por más, Mid." }),
  ).toBeVisible();
  await expect(page.getByText("SoloQ · Mid", { exact: true })).toBeVisible();
  await page.reload();
  await expect(selector).toContainText("Práctica de mid");
  const exported = await request.get("/api/export", {
    headers: { [PROFILE_HEADER]: profile.id },
  });
  expect(exported.ok()).toBeTruthy();
  const copy = await exported.json();
  expect(copy.player.puuid).toBe("player-4");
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
    data: await midDocument(),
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
      name: `Vamos a por más, ${baseline.player.riot_id.split("#")[0]}.`,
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
  const response = await request.post("/api/profiles", {
    data: {
      label: "Mid móvil",
      role: "MIDDLE",
      document: await midDocument("player-9", "MobileMid#TEST"),
    },
  });
  expect(response.ok()).toBeTruthy();
  await response.json();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await chooseAccount(page, "Mid móvil");
  await expect(
    page.getByRole("heading", { name: "Vamos a por más, MobileMid." }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  const other = await context.newPage();
  await other.goto("/");
  await expect(
    other.getByRole("button", { name: /Cuenta activa:.*Mid móvil/ }),
  ).toBeVisible();
  const primary = (await (await request.get("/api/profiles")).json()).find(
    (item: { id: string }) => item.id === "default",
  );
  await chooseAccount(other, primary.label);
  await expect(
    other.getByRole("button", { name: /Cuenta activa:.*Cambiar cuenta/ }),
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
  await request.post("/api/profiles/selection", { data: { id: "default" } });
  const profiles = await (await request.get("/api/profiles")).json();
  const primary = profiles.find(
    (item: { id: string }) => item.id === "default",
  );
  const mid = profiles.find(
    (item: { player: { puuid: string } }) => item.player.puuid === "player-4",
  );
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
  await expect(page.locator(".hero-art img")).toHaveAttribute(
    "src",
    /Ahri_0\.jpg$/,
  );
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
  await request.post("/api/profiles/selection", { data: { id: "default" } });
  const profiles = await (await request.get("/api/profiles")).json();
  const mid = profiles.find(
    (item: { player: { puuid: string } }) => item.player.puuid === "player-4",
  );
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
      headers: { [PROFILE_HEADER]: "default" },
    })
  ).json();
  expect(workspace["coach.chatDraft"]).toBe(
    "Este borrador debe conservarse incluso al fallar la conexión",
  );
  await request.post("/api/profiles/selection", { data: { id: "default" } });
});

test("goal and review drafts, saved reflections, sessions and replay links remain private to their account", async ({
  page,
  request,
}) => {
  const profiles = await (await request.get("/api/profiles")).json();
  const primary = profiles.find(
    (item: { id: string }) => item.id === "default",
  );
  const mid = profiles.find(
    (item: { player: { puuid: string } }) => item.player.puuid === "player-4",
  );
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
  await goalDialog.getByLabel("Revisar después de", { exact: true }).fill("7");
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
  await detail.getByRole("tab", { name: "Revisión y notas" }).click();
  await detail
    .getByLabel("¿Qué ocurrió y qué información tenías?", { exact: true })
    .fill("Reflexión de la principal que no debe mezclarse con mid");
  await detail
    .getByRole("button", { name: "Cerrar detalle", exact: true })
    .click();
  await chooseAccount(page, mid.label);
  await page.locator(".history-panel .match-row").first().click();
  detail = page.getByRole("dialog", { name: "Detalle de partida" });
  await detail.getByRole("tab", { name: "Revisión y notas" }).click();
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
  await detail.getByRole("tab", { name: "Revisión y notas" }).click();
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
  await detail
    .getByRole("tab", { name: "Repetición y VOD", exact: true })
    .click();
  const replayCalls: string[] = [];
  await page.route("http://127.0.0.1:8766/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    replayCalls.push(path);
    return route.fulfill({
      headers: {
        "access-control-allow-origin": new URL(page.url()).origin,
        "access-control-allow-methods": "GET, POST, OPTIONS",
        "access-control-allow-headers": "authorization, content-type",
        "access-control-allow-private-network": "true",
      },
      json: {
        replay_availability: true,
        connected: true,
        state: "ready",
        availability: "downloaded",
        availability_label: "Lista para ver",
        can_download: false,
        can_watch: true,
        should_poll: false,
        message: "Cliente simulado disponible",
      },
    });
  });
  await detail
    .getByRole("textbox", { name: "Token del Companion", exact: true })
    .fill("synthetic-device-pairing");
  await detail
    .getByRole("button", { name: "Comprobar conexión", exact: true })
    .click();
  await detail
    .getByRole("button", {
      name: "Consultar estado de repetición",
      exact: true,
    })
    .click();
  await detail
    .getByRole("button", { name: "Ver en League", exact: true })
    .click();
  expect(replayCalls.some((path) => path.endsWith("/watch"))).toBeTruthy();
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
      headers: { [PROFILE_HEADER]: "default" },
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
