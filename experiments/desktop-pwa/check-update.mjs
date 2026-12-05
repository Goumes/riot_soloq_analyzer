import { strict as assert } from "node:assert";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  chromium,
  expect,
} from "../../web/node_modules/@playwright/test/index.mjs";
import { serveRankPwa } from "./server.mjs";

async function updateWorker(page) {
  return page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration?.active) throw new Error("Missing active service worker");
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("Update did not settle")),
        10_000,
      );
      registration.addEventListener(
        "updatefound",
        () => {
          const worker = registration.installing;
          function checkState() {
            if (worker.state === "activated" || worker.state === "redundant") {
              clearTimeout(timer);
              worker.removeEventListener("statechange", checkState);
              resolve(worker.state);
            }
          }
          worker.addEventListener("statechange", checkState);
          checkState();
        },
        { once: true },
      );
      registration.update().catch((error) => {
        clearTimeout(timer);
        reject(error);
      });
    });
  });
}

async function checkOfflineRelease(page, url, expectedRelease) {
  await assert.rejects(() => fetch(url));
  assert.equal((await page.reload()).fromServiceWorker(), true);
  assert.equal(
    await page
      .locator('meta[name="rank-fixture-release"]')
      .getAttribute("content"),
    String(expectedRelease),
  );
  assert.equal(
    await page.evaluate(() => matchMedia("(display-mode: standalone)").matches),
    true,
  );
  await expect(
    page.getByText("Oro III · 0 LP", { exact: true }).first(),
  ).toBeVisible();
  await expect(page.locator(".rank-point-demo")).toHaveCount(4);
  await expect(
    page.locator(".rank-chart .recharts-area-curve"),
  ).toHaveAttribute("d", /^M[^M]+M[^M]+$/);
}

const profile = await mkdtemp(join(tmpdir(), "soloq-pwa-update-"));
let server;
let context;
let control;
let installedId;
try {
  server = await serveRankPwa(0, { fixtureRelease: 1 });
  const { url, precache, cachePayloadSha256: original } = server;
  const port = Number(new URL(url).port);
  const missingAsset = precache.find((path) => /^\/assets\/.+\.js$/.test(path));
  assert.ok(missingAsset, "Missing production JavaScript path");
  context = await chromium.launchPersistentContext(profile, {
    channel: "chromium",
    viewport: { width: 1028, height: 749 },
  });
  context.setDefaultTimeout(10_000);
  const page = context.pages()[0];
  await page.goto(url);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  control = await context.newCDPSession(page);
  await control.send("PWA.install", {
    manifestId: url,
    installUrlOrBundleUrl: url,
  });
  installedId = url;
  await control.send("PWA.changeAppUserSettings", {
    manifestId: url,
    displayMode: "standalone",
  });
  const [app] = await Promise.all([
    context.waitForEvent("page"),
    control.send("PWA.launch", { manifestId: url }),
  ]);
  await app.waitForURL(url);

  await server.close();
  server = await serveRankPwa(port, { fixtureRelease: 2, missingAsset });
  const updated = server.cachePayloadSha256;
  assert.notEqual(updated, original);
  assert.equal((await fetch(new URL(missingAsset, url))).status, 404);
  assert.equal(await updateWorker(app), "redundant");
  await server.close();
  server = undefined;
  await checkOfflineRelease(app, url, 1);

  server = await serveRankPwa(port, { fixtureRelease: 2 });
  assert.equal(server.cachePayloadSha256, updated);
  assert.equal((await fetch(new URL(missingAsset, url))).status, 200);
  assert.equal(await updateWorker(app), "activated");
  const remainingCaches = await app.evaluate(() => caches.keys());
  assert.deepEqual(remainingCaches, [
    `soloq-rank-preview-${updated.slice(0, 12)}`,
  ]);
  await server.close();
  server = undefined;
  await checkOfflineRelease(app, url, 2);

  await control.send("PWA.uninstall", { manifestId: installedId });
  installedId = undefined;
  console.log(
    JSON.stringify(
      {
        browserVersion: context.browser().version(),
        missingAsset,
        releases: [
          {
            release: 1,
            cachePayloadSha256: original,
            observedOfflineAfterFailedUpdate: true,
          },
          {
            release: 2,
            cachePayloadSha256: updated,
            observedOfflineAfterRecovery: true,
          },
        ],
        failedWorkerState: "redundant",
        recoveredWorkerState: "activated",
        remainingCaches,
      },
      null,
      2,
    ),
  );
} finally {
  if (installedId) {
    await control
      .send("PWA.uninstall", { manifestId: installedId })
      .catch(() => {});
  }
  await context?.close();
  await server?.close();
  await rm(profile, { recursive: true, force: true });
}
