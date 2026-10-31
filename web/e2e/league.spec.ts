import { expect, test, type Page } from "@playwright/test";

test("League connects through the application without pairing and installation settings persist", async ({
  page,
}) => {
  let connected = false;
  const directRequests: string[] = [];
  page.on("request", (request) => {
    if (/^http:\/\/127\.0\.0\.1:876[67]/.test(request.url()))
      directRequests.push(request.url());
  });
  await page.route("**/api/league/status", (route) =>
    route.fulfill({
      json: {
        connected,
        host_supported: true,
        ...(!connected
          ? {
              error: {
                code: "client_not_running",
                message:
                  "Abre League o configura su carpeta en esta aplicación.",
              },
            }
          : {}),
      },
    }),
  );
  await page.goto("/#data");
  await expect(
    page.getByRole("status", { name: "Estado de League" }),
  ).toContainText("Abre League");
  await expect(
    page.getByText("LoL sin detectar", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByLabel("Token del Companion", { exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Descargar SoloQ Companion", exact: true }),
  ).toHaveCount(0);
  connected = true;
  await page
    .getByRole("button", { name: "Comprobar cliente de League", exact: true })
    .click();
  await expect(page.getByText("LoL conectado", { exact: true })).toBeVisible();
  await page
    .getByLabel("Carpeta de League", { exact: true })
    .fill("E:\\Games\\League");
  await page
    .getByRole("button", { name: "Guardar ubicación", exact: true })
    .click();
  await expect(
    page.getByText("Ubicación de League guardada para esta instalación.", {
      exact: true,
    }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByLabel("Carpeta de League", { exact: true }),
  ).toHaveValue("E:\\Games\\League");
  expect(directRequests).toEqual([]);
});

async function openReplay(page: Page) {
  await page.goto("/#matches");
  await page.locator(".history-panel .match-row").first().click();
  const detail = page.getByRole("dialog", { name: "Detalle de partida" });
  await detail
    .getByRole("tab", { name: "Repetición y VOD", exact: true })
    .click();
  return detail;
}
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
  await page.route("**/api/league/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/status"))
      return route.fulfill({ json: { connected: true, host_supported: true } });
    if (path.endsWith("/availability")) checks.push(path);
    if (path.endsWith("/download")) nativeDownloads.push(path);
    return route.fulfill({
      status: path.endsWith("/download") ? 409 : 200,
      json: path.endsWith("/download")
        ? {
            error:
              "Riot ha retirado esta repetición desde la última comprobación.",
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
  await page.route("**/api/league/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/status"))
      return route.fulfill({ json: { connected: true, host_supported: true } });
    if (path.endsWith("/download")) {
      downloads++;
      state = "downloading";
    }
    if (path.endsWith("/watch")) watches++;
    return route.fulfill({
      json:
        path.endsWith("/download") || path.endsWith("/watch")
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

test("unavailable runtimes, unknown states and rate limits keep replay downloads blocked", async ({
  page,
}) => {
  let phase = 0,
    downloadCalls = 0;
  await page.route("**/api/league/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/status"))
      return route.fulfill({ json: { connected: true, host_supported: true } });
    if (path.endsWith("/download")) downloadCalls++;
    return route.fulfill({
      status: phase === 0 ? 503 : 200,
      json:
        phase === 0
          ? { error: "La integración local no responde. Reinicia SoloQ Lab." }
          : phase === 1
            ? { state: "futureClientState", can_watch: false }
            : {
                ...replayStatus("rate_limited"),
                availability_label: "Límite de descargas",
                retry_after_seconds: 120,
              },
    });
  });
  const detail = await openReplay(page);
  const download = detail.getByRole("button", {
    name: "Descargar repetición",
    exact: true,
  });
  await expect(detail.getByRole("alert")).toContainText("Reinicia SoloQ Lab");
  await expect(download).toBeDisabled();
  phase = 1;
  await detail
    .getByRole("button", {
      name: "Consultar estado de repetición",
      exact: true,
    })
    .click();
  await expect(detail.getByRole("alert")).toContainText("No se pudo confirmar");
  await expect(download).toBeDisabled();
  phase = 2;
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
