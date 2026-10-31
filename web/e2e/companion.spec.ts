import { expect, test } from "@playwright/test";

test("pairing distinguishes a running Companion from a detected League client", async ({
  page,
}) => {
  let connected = false;
  let pairingValid = true;
  const clientMessage =
    "El Companion no encuentra League. Indica su carpeta con --league-dir.";
  await page.route("http://127.0.0.1:8766/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({
      status: path === "/status" && !pairingValid ? 401 : 200,
      headers: {
        "access-control-allow-origin": new URL(page.url()).origin,
        "access-control-allow-methods": "GET, POST, OPTIONS",
        "access-control-allow-headers": "authorization, content-type",
        "access-control-allow-private-network": "true",
      },
      json:
        path === "/health"
          ? { service: "riot-coach-companion", version: "1.0.1" }
          : !pairingValid
            ? {
                error: {
                  code: "pairing_required",
                  message: "Token incorrecto",
                },
              }
            : connected
              ? { connected: true, client_region: "EUW" }
              : {
                  connected: false,
                  error: { code: "client_not_running", message: clientMessage },
                },
    });
  });
  await page.goto("/#data");
  const setup = page.locator(".panel").filter({
    has: page.getByRole("heading", { name: "SoloQ Companion", exact: true }),
  });
  await setup
    .getByLabel("Token del Companion", { exact: true })
    .fill("synthetic-pairing");
  const check = setup.getByRole("button", {
    name: "Comprobar conexión",
    exact: true,
  });
  await check.click();
  await expect(
    setup.getByText("LoL sin detectar", { exact: true }),
  ).toBeVisible();
  const clientStatus = setup.getByRole("status", { name: "Estado de League" });
  await expect(clientStatus).toHaveText(clientMessage);
  await expect(setup.getByText("LoL conectado", { exact: true })).toHaveCount(
    0,
  );

  connected = true;
  await check.click();
  await expect(setup.getByText("LoL conectado", { exact: true })).toBeVisible();
  await expect(clientStatus).toHaveCount(0);

  pairingValid = false;
  await check.click();
  await expect(
    setup.getByText("Conexión local", { exact: true }),
  ).toBeVisible();
  await expect(setup.getByText("LoL conectado", { exact: true })).toHaveCount(
    0,
  );
});
