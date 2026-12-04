import { TEST_MODELS } from "../tests/helpers/coach-models";
import { expect, test } from "@playwright/test";
import type { CoachUsage } from "../lib/domain/usage";

const base: CoachUsage = {
  status: "available",
  scope: "codex",
  fetched_at: "2026-10-30T12:00:00Z",
  stale: false,
  ordinary_usage_allowed: true,
  buckets: [
    {
      id: "bucket-1",
      name: "Codex",
      applies_to_coach: true,
      primary: {
        remaining_percent: 0,
        window_minutes: 300,
        resets_at: "2026-10-30T17:00:00Z",
      },
      secondary: {
        remaining_percent: 88,
        window_minutes: 10080,
        resets_at: null,
      },
      credits: null,
      individual_limit: null,
      spend_control_reached: false,
    },
  ],
};

test.beforeEach(async ({ page, request }) => {
  await request.patch("/api/workspace", {
    headers: { "X-SoloQ-Profile": "default" },
    data: { key: "coach.mode", value: "chat" },
  });
  await page.route("**/api/coach/status", (route) =>
    route.fulfill({
      json: {
        connected: true,
        authenticated: true,
        auth_mode: "chatgpt",
        models: TEST_MODELS,
      },
    }),
  );
  await page.route("**/api/coach/threads", (route) =>
    route.fulfill({ json: [] }),
  );
});

test("muestra ventanas independientes, cuota agotada y actualización manual sin sondeo por turno", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install();
  const requests: string[] = [];
  await page.route("**/api/coach/usage**", (route) => {
    requests.push(route.request().url());
    const value = structuredClone(base);
    if (new URL(route.request().url()).searchParams.get("force") === "true")
      value.buckets[0].primary!.remaining_percent = 25;
    return route.fulfill({ json: value });
  });
  await page.goto("/#coach");
  const usage = page.getByRole("region", {
    name: "Uso disponible para coaching",
  });
  await expect(usage.getByText("0 %", { exact: true })).toBeVisible();
  await expect(usage.getByText("88 %", { exact: true })).toBeVisible();
  await usage.locator("summary").press("Enter");
  await expect(usage.getByText("0 % restante", { exact: true })).toBeVisible();
  await expect(usage.getByText("88 % restante", { exact: true })).toBeVisible();
  await expect(
    usage.getByRole("progressbar", { name: "Uso restante · 5 h" }),
  ).toHaveAttribute("value", "0");
  await expect(
    usage.getByRole("progressbar", { name: "Uso restante · Semanal" }),
  ).toHaveAttribute("value", "88");
  await expect(usage.getByText("Reinicio no informado")).toBeVisible();
  await expect(usage.getByText(/No representan el uso global/)).toBeVisible();
  await page.clock.fastForward(10_000);
  expect(requests).toHaveLength(1);
  await usage
    .getByRole("button", { name: "Actualizar uso disponible" })
    .click();
  await expect(usage.getByText("25 % restante", { exact: true })).toBeVisible();
  expect(new URL(requests[1]).searchParams.get("force")).toBe("true");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
});

test("no convierte créditos ilimitados en porcentaje y marca lecturas antiguas tras un fallo", async ({
  page,
}) => {
  let fail = false;
  const value = structuredClone(base);
  value.buckets[0].primary = null;
  value.buckets[0].secondary = null;
  value.buckets[0].credits = { has_credits: true, unlimited: true };
  value.ordinary_usage_allowed = false;
  await page.route("**/api/coach/usage**", (route) =>
    route.fulfill(
      fail ? { status: 503, json: { error: "Unavailable" } } : { json: value },
    ),
  );
  await page.goto("/#coach");
  await page.getByText("Uso de la cuenta", { exact: true }).click();
  const usage = page.getByRole("region", {
    name: "Uso disponible para coaching",
  });
  await expect(usage.getByText(/Créditos ilimitados informados/)).toBeVisible();
  await expect(usage.getByText(/uso incluido está bloqueado/)).toBeVisible();
  await expect(usage.getByRole("progressbar")).toHaveCount(0);
  await expect(usage.getByText(/100 %/)).toHaveCount(0);
  fail = true;
  await usage
    .getByRole("button", { name: "Actualizar uso disponible" })
    .click();
  await expect(usage.getByText(/Lectura desactualizada/)).toBeVisible();
  await expect(usage.getByText(/No se pudo actualizar/)).toBeVisible();
  await expect(usage.getByText(/Créditos ilimitados informados/)).toBeVisible();
});

test("los límites no informados no se sustituyen por una cuota inventada", async ({
  page,
}) => {
  await page.route("**/api/coach/usage**", (route) =>
    route.fulfill({
      json: {
        ...base,
        status: "unavailable",
        buckets: [],
      },
    }),
  );
  await page.goto("/#coach");
  await page.getByText("Uso de la cuenta", { exact: true }).click();
  const usage = page.getByRole("region", {
    name: "Uso disponible para coaching",
  });
  await expect(usage.getByText(/El proveedor no ha informado/)).toBeVisible();
  await expect(usage.getByRole("progressbar")).toHaveCount(0);
});
