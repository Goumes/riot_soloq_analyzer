import { expect, test, type Page } from "@playwright/test";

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
          ? {
              service: "riot-coach-companion",
              version: "1.1.0",
              replay_availability: true,
            }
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

async function openReplay(page: Page) {
  await page.addInitScript(() =>
    sessionStorage.setItem("soloq-companion-token", "synthetic-pairing"),
  );
  await page.goto("/#matches");
  await page.locator(".history-panel .match-row").first().click();
  const detail = page.getByRole("dialog", { name: "Detalle de partida" });
  await detail
    .getByRole("tab", { name: "Repetición y VOD", exact: true })
    .click();
  return detail;
}
const cors = (page: Page) => ({
  "access-control-allow-origin": new URL(page.url()).origin,
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "authorization, content-type",
  "access-control-allow-private-network": "true",
});
function replayStatus(availability: string) {
  return {
    availability,
    availability_label:
      availability === "downloaded"
        ? "Lista para ver"
        : availability === "downloadable"
          ? "Disponible para descargar"
          : availability === "downloading"
            ? "Descargando"
            : "Caducada o retirada por Riot",
    message:
      availability === "expired"
        ? "Riot ya no ofrece esta repetición. Puedes revisar el análisis o un VOD guardado."
        : "Estado confirmado por el cliente de League.",
    can_download: availability === "downloadable",
    can_watch: availability === "downloaded",
    should_poll: ["checking", "downloading"].includes(availability),
  };
}

test("an expired replay is checked automatically, cannot be downloaded and a changed Riot decision is handled safely", async ({
  page,
}) => {
  let availability = "expired";
  const nativeDownloads: string[] = [];
  const checks: string[] = [];
  await page.route("http://127.0.0.1:8766/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/availability")) checks.push(path);
    if (path.endsWith("/download")) nativeDownloads.push(path);
    return route.fulfill({
      headers: cors(page),
      status: path.endsWith("/download") ? 409 : 200,
      json:
        path === "/health"
          ? { replay_availability: true }
          : path.endsWith("/download")
            ? {
                error: {
                  code: "replay_expired",
                  message:
                    "Riot ha retirado esta repetición desde la última comprobación.",
                },
              }
            : replayStatus(availability),
    });
  });
  const detail = await openReplay(page);
  const download = detail.getByRole("button", {
    name: "Descargar repetición",
    exact: true,
  });
  const watch = detail.getByRole("button", {
    name: "Ver en League",
    exact: true,
  });
  await expect(
    detail.getByRole("status", { name: "Disponibilidad de la repetición" }),
  ).toContainText("Riot ya no ofrece");
  await expect(download).toBeDisabled();
  await expect(watch).toBeDisabled();
  expect(nativeDownloads).toEqual([]);
  expect(checks).toHaveLength(1);
  await page.clock.install();
  await page.clock.fastForward(8000);
  expect(checks).toHaveLength(1);
  await page.clock.resume();
  await expect(
    detail.getByLabel("URL del VOD", { exact: true }),
  ).toBeEditable();
  availability = "downloadable";
  await detail
    .getByRole("button", {
      name: "Consultar estado de repetición",
      exact: true,
    })
    .click();
  await expect(download).toBeEnabled();
  await download.click();
  await expect(detail.getByRole("alert")).toContainText("Riot ha retirado");
  await expect(download).toBeDisabled();
  expect(nativeDownloads).toHaveLength(1);
});

test("an eligible replay goes through confirmation and download before playback becomes available", async ({
  page,
}) => {
  let state = "downloadable";
  let downloads = 0,
    watches = 0;
  await page.route("http://127.0.0.1:8766/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/download")) {
      downloads++;
      state = "downloading";
    }
    if (path.endsWith("/watch")) watches++;
    return route.fulfill({
      headers: cors(page),
      json:
        path === "/health"
          ? { replay_availability: true }
          : path.endsWith("/download") || path.endsWith("/watch")
            ? { accepted: true }
            : replayStatus(state),
    });
  });
  const detail = await openReplay(page);
  const download = detail.getByRole("button", {
    name: "Descargar repetición",
    exact: true,
  });
  const watch = detail.getByRole("button", {
    name: "Ver en League",
    exact: true,
  });
  await expect(download).toBeEnabled();
  await expect(watch).toBeDisabled();
  await download.click();
  await expect(download).toBeDisabled();
  await expect(watch).toBeDisabled();
  state = "downloaded";
  await expect(watch).toBeEnabled({ timeout: 10000 });
  await watch.click();
  expect(downloads).toBe(1);
  await expect.poll(() => watches).toBe(1);
});

test("old Companions, unknown availability and rate limits cannot enable downloads", async ({
  page,
}) => {
  let supported = false;
  let rateLimited = false;
  let availabilityCalls = 0,
    downloadCalls = 0;
  await page.route("http://127.0.0.1:8766/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/availability")) availabilityCalls++;
    if (path.endsWith("/download")) downloadCalls++;
    return route.fulfill({
      headers: cors(page),
      json:
        path === "/health"
          ? { replay_availability: supported }
          : rateLimited
            ? {
                ...replayStatus("rate_limited"),
                availability_label: "Límite de descargas",
                retry_after_seconds: 120,
              }
            : { state: "futureClientState", can_watch: false },
    });
  });
  const detail = await openReplay(page);
  const download = detail.getByRole("button", {
    name: "Descargar repetición",
    exact: true,
  });
  await expect(detail.getByRole("alert")).toContainText(
    "Actualiza SoloQ Companion",
  );
  await expect(download).toBeDisabled();
  expect(availabilityCalls).toBe(0);
  supported = true;
  await detail
    .getByRole("button", {
      name: "Consultar estado de repetición",
      exact: true,
    })
    .click();
  await expect(detail.getByRole("alert")).toContainText("No se pudo confirmar");
  await expect(download).toBeDisabled();
  rateLimited = true;
  await detail
    .getByRole("button", {
      name: "Consultar estado de repetición",
      exact: true,
    })
    .click();
  await expect(
    detail.getByRole("status", { name: "Disponibilidad de la repetición" }),
  ).toContainText("Reintenta en unos 2 minutos");
  await expect(download).toBeDisabled();
  expect(downloadCalls).toBe(0);
});
