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

async function training(
  request: APIRequestContext,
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
  const response = await request.post("/api/profiles", {
    data: {
      label: `UX ${skill} ${unique.slice(0, 6)}`,
      role,
      document: {
        schema_version: 3,
        player,
        matches,
        coaching_context: context,
      },
    },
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
    detail.getByRole("tab", { name: "Revisión y notas" }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(detail.getByLabel("Vincular a un objetivo")).toHaveValue(
    profile.goalId,
  );
  await detail
    .getByLabel("¿Qué ocurrió y qué información tenías?", { exact: true })
    .fill("Revisé las amenazas antes de avanzar y elegí retirarme.");
  await detail
    .getByLabel("¿Aplicaste el ejercicio?", { exact: true })
    .selectOption("yes");
  await detail
    .getByRole("button", { name: "Guardar reflexión", exact: true })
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
    detail.getByRole("tab", { name: "Cronología", exact: true }),
  ).toBeFocused();
  await expect(
    detail.getByRole("tab", { name: "Cronología", exact: true }),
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
  await expect(
    page.getByRole("heading", { name: "Vamos a por más, Risk." }),
  ).toBeVisible();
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
