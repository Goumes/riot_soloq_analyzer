import { expect, test } from "@playwright/test";

test("el historial importado permite revisar una partida y preparar el contexto del coach", async ({
  page,
  request,
}) => {
  const bootstrap = await request.get("/api/bootstrap");
  expect(bootstrap.ok()).toBeTruthy();
  const data = await bootstrap.json();
  expect(
    data.matches.length,
    "La instancia de pruebas necesita partidas sintéticas importadas",
  ).toBeGreaterThan(0);
  const runtimeErrors: string[] = [];
  page.on("pageerror", (error) => runtimeErrors.push(error.message));
  await page.goto("/");
  await expect(
    page.getByRole("heading", {
      name: data.player.riot_id.split("#")[0],
    }),
  ).toBeVisible();
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Mis partidas" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Tus partidas, con contexto" }),
  ).toBeVisible();
  await page.locator(".history-panel .match-row").first().click();
  const detail = page.getByRole("dialog", { name: "Detalle de partida" });
  await expect(
    detail.getByRole("tab", { name: "Resumen", exact: true }),
  ).toBeVisible();
  await detail.getByRole("tab", { name: "Revisión", exact: true }).click();
  await detail.getByRole("button", { name: "Cronología", exact: true }).click();
  await expect(
    detail.getByRole("heading", { name: "Eventos de la partida" }),
  ).toBeVisible();
  await expect(detail.locator(".loading-screen")).toHaveCount(0);
  await detail.getByRole("button", { name: /^Notas/ }).click();
  await expect(
    detail.getByRole("textbox", { name: "Nota rápida" }),
  ).toBeVisible();
  await expect(detail.getByRole("tab")).toHaveCount(2);
  await expect(detail.getByText("Vincular vídeo")).toHaveCount(0);
  await expect(
    detail.getByText("Grabación propia", { exact: true }),
  ).toBeHidden();
  await detail.getByText("Opciones de revisión", { exact: true }).click();
  await detail.getByText("Grabación propia", { exact: true }).click();
  await expect(
    detail.getByRole("button", { name: "Guardar VOD", exact: true }),
  ).toBeVisible();
  await detail.getByRole("button", { name: "Cerrar detalle" }).click();
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Evolución", exact: true })
    .click();
  await expect(page.locator(".loading-screen")).toHaveCount(0);
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Coach de IA", exact: false })
    .click();
  await page
    .getByRole("tab", { name: "Paquetes y sesiones anteriores" })
    .click();
  await page
    .getByRole("button", { name: "Preparar contexto", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Tu contexto está listo" }),
  ).toBeVisible();
  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Descargar JSON", exact: true })
    .click();
  expect((await download).suggestedFilename()).toBe("soloq-coach-context.json");
  expect(runtimeErrors).toEqual([]);
});

test("la navegación móvil abre el historial sin desbordamiento horizontal", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator(".loading-screen")).toHaveCount(0);
  await page.getByRole("button", { name: "Abrir menú" }).click();
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Mis partidas" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Tus partidas, con contexto" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();
});
