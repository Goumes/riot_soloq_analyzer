import { expect, test } from "@playwright/test";
import type { AppBootstrap } from "../lib/domain/types.ts";

test("Evolución distingue el intervalo por sesiones del cambio descriptivo de CS/min", async ({
  page,
  request,
}) => {
  const response = await request.get("/api/bootstrap");
  expect(response.ok()).toBeTruthy();
  const data = (await response.json()) as AppBootstrap;
  expect(data.matches.length).toBeGreaterThan(0);
  const matches = Array.from({ length: 40 }, (_, index) => {
    const value = (index % 20) / 2 + (index < 20 ? 0 : 1);
    return {
      ...data.matches[0],
      match_id: `EUW1_${9000100 + index}`,
      game_start_timestamp: 1793300000000 + index * 4 * 3_600_000,
      champion: "Xayah",
      patch: "16.21",
      role: "BOTTOM",
      queue_id: 420,
      cs_per_min: value,
      metrics: { ...data.matches[0].metrics, cs_per_min: value },
      data_quality: { eligible_for_coaching: true, exclusion_reasons: [] },
    };
  });
  await page.route("**/api/bootstrap", (route) =>
    route.fulfill({ json: { ...data, matches, workspace: {} } }),
  );
  await page.goto("/");
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Evolución", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Visión general", exact: true })
    .click();
  await page
    .getByLabel("Indicador que quieres explorar")
    .selectOption("cs_per_min");
  const estimate = page.getByRole("note", { name: "Estimación por sesiones" });
  await expect(estimate).toContainText("Evidencia insuficiente");
  await page.getByLabel("Partidas por bloque").selectOption("20");
  await expect(estimate).toContainText("+1 CS/min");
  await expect(estimate).toContainText(
    "Intervalo de confianza al 95 % de -4,5 a 6,5 CS/min",
  );
  await expect(estimate).toContainText(
    "20 sesiones en el bloque anterior y 20 en el reciente",
  );
  await expect(estimate).toContainText("sesiones independientes y comparables");
  await page.getByRole("button", { name: "Media", exact: true }).click();
  await expect(estimate).toHaveCount(0);
  await expect(
    page.getByText("Cambio observado", { exact: true }),
  ).toBeVisible();
});
