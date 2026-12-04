import { chromium, expect, test, type Page } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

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

async function reserveLoopbackPort() {
  const listener = createServer().listen(0, "127.0.0.1");
  await once(listener, "listening");
  const address = listener.address();
  if (!address || typeof address === "string")
    throw new Error("Missing CDP port");
  await new Promise<void>((resolve, reject) => {
    listener.close((error) => (error ? reject(error) : resolve()));
  });
  return address.port;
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

  const configuredPort = process.env.SOLOQ_RANK_PREVIEW_CDP_PORT;
  const port = configuredPort
    ? Number(configuredPort)
    : await reserveLoopbackPort();
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error("Invalid WebView2 CDP port");
  const endpoint = `http://127.0.0.1:${port}`;
  const profile = await mkdtemp(join(tmpdir(), "soloq-preview-"));
  let app: ChildProcess | undefined;
  try {
    app = spawn(executable, [], {
      stdio: "ignore",
      env: {
        ...process.env,
        ...(!configuredPort && {
          WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}`,
        }),
        WEBVIEW2_USER_DATA_FOLDER: profile,
      },
    });
    await once(app, "spawn");
    let lastProbe = "CDP was not probed";
    try {
      await expect
        .poll(
          async () => {
            if (app?.exitCode !== null || app.signalCode !== null)
              throw new Error(
                `The app exited with code ${app?.exitCode}, signal ${app?.signalCode}`,
              );
            try {
              const response = await fetch(`${endpoint}/json/version`, {
                signal: AbortSignal.timeout(1000),
              });
              lastProbe = `HTTP ${response.status}`;
              return response.ok;
            } catch (error) {
              lastProbe =
                error instanceof Error
                  ? String(error.cause ?? error)
                  : String(error);
              return false;
            }
          },
          { timeout: 35_000 },
        )
        .toBe(true);
    } catch (error) {
      throw new Error(
        `WebView2 CDP unavailable at ${endpoint} (app PID ${app.pid}, exit ${app.exitCode}, signal ${app.signalCode}, ${lastProbe})`,
        { cause: error },
      );
    }
    console.log(`WebView2 CDP ready for app PID ${app.pid} at ${endpoint}`);

    const nativeBrowser = await chromium.connectOverCDP(endpoint, {
      noDefaults: true,
    });
    try {
      const [context] = nativeBrowser.contexts();
      const appPage = () =>
        context
          .pages()
          .find((page) => page.url().startsWith("http://tauri.localhost/"));
      await expect
        .poll(appPage, {
          message: "an app page served by the native Tauri protocol",
          timeout: 15_000,
        })
        .toBeDefined();
      const page = appPage()!;
      await checkRankPage(page, "http://tauri.localhost/");
      await testInfo.attach("windows-rank-preview", {
        body: await page.screenshot(),
        contentType: "image/png",
      });
    } finally {
      await nativeBrowser.close();
    }
  } finally {
    if (app?.pid && app.exitCode === null && app.signalCode === null) {
      app.kill();
      await once(app, "exit");
    }
    await rm(profile, {
      recursive: true,
      force: true,
      maxRetries: 8,
      retryDelay: 250,
    });
  }
});
