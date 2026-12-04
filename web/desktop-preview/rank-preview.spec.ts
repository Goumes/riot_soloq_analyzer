import { chromium, expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { withNativeRankPreview } from "./native-rank-preview.ts";

async function checkRankPage(page: Page, url: string) {
  const unexpectedRequests: string[] = [];
  const origin = new URL(url).origin;
  await page.route("**/*", (route) => {
    const target = new URL(route.request().url());
    if (target.origin === origin && !target.pathname.startsWith("/api/"))
      return route.continue();
    unexpectedRequests.push(target.href);
    return route.abort();
  });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(url);

  await expect(page.getByText(/Perfil de demostración/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Rango y LP" })).toBeVisible();
  await expect(
    page.getByText("Oro III · 0 LP", { exact: true }).first(),
  ).toBeVisible();
  await expect(
    page.getByText("Observaciones sintéticas · Sombreado sin continuidad"),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "LP observados" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".rank-point-demo")).toHaveCount(4);
  await expect(
    page.locator(".rank-coverage-band .recharts-reference-area-rect"),
  ).toHaveCount(1);

  const curve = page.locator(".rank-chart .recharts-area-curve");
  const pointCoordinates = async () =>
    page
      .locator(".rank-point-demo")
      .evaluateAll((points) =>
        points.map((point) => [
          Number(point.getAttribute("cx")),
          Number(point.getAttribute("cy")),
        ]),
      );
  // Two SVG subpaths prove that the rendered series does not connect the gap.
  await expect(curve).toHaveAttribute("d", /^M[^M]+M[^M]+$/);
  const [[x1, y1], [x2, y2], [x3, y3], [x4, y4]] = await pointCoordinates();
  expect(x1 < x2 && x2 < x3 && x3 < x4).toBe(true);
  expect(y2).toBeLessThan(y1);
  expect(y4).toBeGreaterThan(y3);

  await page
    .getByText("Tramos sin continuidad (1)", { exact: true })
    .press("Enter");
  const gap = page.getByRole("listitem").filter({
    hasText: "Más de 14 días entre observaciones",
  });
  await expect(gap).toBeVisible();
  await expect(gap).toContainText("5/10/26");
  await expect(gap).toContainText("23/10/26");
  await expect
    .poll(() =>
      page
        .locator(".rank-emblem")
        .first()
        .evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBeGreaterThan(0);
  const games = page.getByText(
    "Partidas conocidas entre estas observaciones (1)",
    { exact: true },
  );
  await games.click();
  await expect(
    page.getByRole("listitem").filter({ hasText: "Jinx · derrota" }),
  ).toBeVisible();
  await page
    .getByLabel("Observación que quieres revisar")
    .selectOption({ index: 2 });
  await expect(
    page.getByRole("listitem").filter({ hasText: "Jinx · victoria" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Rango visible" }).click();
  await expect(curve).toHaveAttribute("d", /^M[^M]+M[^M]+$/);
  await expect(
    page.getByRole("button", { name: /Riot|Actualizar rango/ }),
  ).toHaveCount(0);
  expect(errors).toEqual([]);
  expect(unexpectedRequests).toEqual([]);
}

test("the packaged rank page exposes LP movements and a discontinuity with local assets", async ({
  baseURL,
}, testInfo) => {
  const executable = process.env.SOLOQ_RANK_PREVIEW_EXE;
  if (!executable) {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({
        viewport: { width: 1080, height: 850 },
      });
      await checkRankPage(page, baseURL!);
    } finally {
      await browser.close();
    }
    return;
  }

  const bytes = await readFile(executable);
  expect(bytes.toString("ascii", 0, 2)).toBe("MZ");
  const pe = bytes.readUInt32LE(0x3c);
  expect(bytes.readUInt32LE(pe)).toBe(0x4550);
  expect(bytes.readUInt16LE(pe + 4)).toBe(0x8664);

  await withNativeRankPreview(executable, async (page) => {
    await checkRankPage(page, "http://tauri.localhost/");
    await testInfo.attach("windows-rank-preview", {
      body: await page.screenshot(),
      contentType: "image/png",
    });
  });
});
