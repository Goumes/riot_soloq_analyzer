import { strict as assert } from "node:assert";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  chromium,
  expect,
} from "../../web/node_modules/@playwright/test/index.mjs";
import {
  measureOfflineRank,
  offlineRankViewport,
  reportOfflineTimings,
} from "./measure.mjs";
import { serveRankPwa } from "./server.mjs";

async function checkRankPage(page) {
  await expect(page.getByRole("heading", { name: "Rango y LP" })).toBeVisible();
  await expect(
    page.getByText("Oro III · 0 LP", { exact: true }).first(),
  ).toBeVisible();
  await expect(page.locator(".rank-point-demo")).toHaveCount(4);
  const curve = page.locator(".rank-chart .recharts-area-curve");
  await expect(curve).toHaveAttribute("d", /^M[^M]+M[^M]+$/);
  await expect
    .poll(() =>
      page
        .locator(".rank-emblem")
        .first()
        .evaluate((image) => image.naturalWidth),
    )
    .toBeGreaterThan(0);
  await page.getByRole("button", { name: "Rango visible" }).click();
  await expect(
    page.getByRole("button", { name: "Rango visible", pressed: true }),
  ).toBeVisible();
  await expect(curve).toHaveAttribute("d", /^M[^M]+M[^M]+$/);
}

const profile = await mkdtemp(join(tmpdir(), "soloq-pwa-"));
const launch = () =>
  chromium.launchPersistentContext(profile, {
    channel: "chromium",
    viewport: offlineRankViewport,
    deviceScaleFactor: 1,
  });

async function launchInstalledApp(context, url) {
  const control = await context.newCDPSession(context.pages()[0]);
  const launchRequested = Date.now();
  const [app] = await Promise.all([
    context.waitForEvent("page", { timeout: 10_000 }),
    control.send("PWA.launch", { manifestId: url }),
  ]);
  await app.waitForURL(url, { timeout: 10_000 });
  return { app, control, launchRequested };
}

let server;
let context;
let serverClosed = false;
let installed = false;
try {
  server = await serveRankPwa();
  context = await launch();
  const page = context.pages()[0];
  const browserVersion = context.browser().version();
  const cdp = await context.newCDPSession(page);
  await page.goto(server.url);
  await page.waitForFunction(
    () => window.isSecureContext && navigator.serviceWorker.controller,
    null,
    {
      timeout: 10_000,
    },
  );
  const manifest = await cdp.send("Page.getAppManifest");
  const { installabilityErrors } = await cdp.send(
    "Page.getInstallabilityErrors",
  );
  assert.deepEqual(manifest.errors, []);
  assert.deepEqual(installabilityErrors, []);
  assert.equal(manifest.url, new URL("manifest.webmanifest", server.url).href);
  assert.equal(
    await page.evaluate(async () => (await fetch("/api/bootstrap")).status),
    404,
  );
  const cachedPaths = await page.evaluate(async () => {
    const keys = await caches.keys();
    const [key] = keys;
    if (keys.length !== 1) throw new Error("Expected one synthetic cache");
    return (await (await caches.open(key)).keys()).map(
      (request) => new URL(request.url).pathname,
    );
  });
  assert.deepEqual(cachedPaths.sort(), [...server.precache].sort());

  await cdp.send("PWA.install", {
    manifestId: server.url,
    installUrlOrBundleUrl: server.url,
  });
  installed = true;
  await cdp.send("PWA.changeAppUserSettings", {
    manifestId: server.url,
    displayMode: "standalone",
  });
  await context.close();
  context = undefined;
  await server.close();
  serverClosed = true;
  await assert.rejects(() => fetch(server.url));

  context = await launch();
  const { app, control } = await launchInstalledApp(context, server.url);
  await checkRankPage(app);
  assert.equal(
    await app.evaluate(() => matchMedia("(display-mode: standalone)").matches),
    true,
  );
  assert.equal((await app.reload()).fromServiceWorker(), true);
  await checkRankPage(app);
  assert.equal(
    await app.evaluate(async () => {
      try {
        await fetch("/api/bootstrap");
        return true;
      } catch {
        return false;
      }
    }),
    false,
  );
  let uninstallControl = control;
  let timings;
  if (process.argv.includes("--benchmark")) {
    await context.close();
    context = undefined;
    const samples = [];
    for (let index = 0; index < 30; index++) {
      const processStarted = Date.now();
      context = await launch();
      try {
        assert.equal(context.browser().version(), browserVersion);
        const { app: offlineApp, launchRequested } = await launchInstalledApp(
          context,
          server.url,
        );
        samples.push(
          await measureOfflineRank(offlineApp, {
            processStarted,
            launchRequested,
          }),
        );
      } catch (error) {
        throw new Error(`Offline PWA sample ${index + 1} of 30`, {
          cause: error,
        });
      } finally {
        await context.close();
        context = undefined;
      }
    }
    timings = reportOfflineTimings(samples);
    context = await launch();
    uninstallControl = await context.newCDPSession(context.pages()[0]);
  }
  await uninstallControl.send("PWA.uninstall", { manifestId: server.url });
  installed = false;

  console.log(
    JSON.stringify(
      {
        browserVersion,
        installabilityErrors,
        cachedResources: cachedPaths.length,
        cachePayloadSha256: server.cachePayloadSha256,
        offlineProcessRelaunch: true,
        offlineStandaloneReload: true,
        timings,
      },
      null,
      2,
    ),
  );
} finally {
  if (installed) {
    context ??= await launch();
    const cdp = await context.newCDPSession(context.pages()[0]);
    await cdp.send("PWA.uninstall", { manifestId: server.url }).catch(() => {});
  }
  await context?.close();
  if (!serverClosed) await server?.close();
  await rm(profile, { recursive: true, force: true });
}
