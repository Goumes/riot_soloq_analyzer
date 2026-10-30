import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { defaultContext } from "../lib/domain/importer";
import { normalizeRiotMatch } from "../lib/domain/riot-normalizer";
import { PROFILE_HEADER } from "../lib/domain/profiles";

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
  await page
    .getByRole("button", { name: "Añadir cuenta", exact: true })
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
  const selector = page.getByRole("combobox", {
    name: "Cambiar cuenta de entrenamiento",
  });
  await expect(selector.locator("option:checked")).toContainText(
    "Práctica de mid",
  );
  const profiles = await (await request.get("/api/profiles")).json();
  const profile = profiles.find(
    (item: { player: { puuid: string } }) => item.player.puuid === "player-4",
  );
  await expect(selector).toHaveValue(profile.id);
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
  await expect(selector).toHaveValue(profile.id);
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
    data: await midDocument(),
  });
  expect(wrongImport.status()).toBe(400);
  await page
    .getByRole("button", { name: "Editar entrenamiento", exact: true })
    .click();
  const editor = page.getByRole("dialog", { name: "Editar entrenamiento" });
  await editor.getByLabel("Nombre del entrenamiento").fill("Mid · oleadas");
  await editor
    .getByRole("button", { name: "Guardar entrenamiento", exact: true })
    .click();
  await expect(selector).toHaveValue(profile.id);
  await expect(selector.locator("option:checked")).toContainText(
    "Mid · oleadas",
  );
  await selector.selectOption("default");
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
  const profile = await response.json();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const selector = page.getByRole("combobox", {
    name: "Cambiar cuenta de entrenamiento",
  });
  await selector.selectOption(profile.id);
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
    other.getByRole("combobox", { name: "Cambiar cuenta de entrenamiento" }),
  ).toHaveValue("default");
  await expect(selector).toHaveValue(profile.id);
  await other.close();
});
