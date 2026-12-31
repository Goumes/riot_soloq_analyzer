import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { arch, cpus, platform, release, totalmem } from "node:os";
import { pathToFileURL } from "node:url";
import { percentiles } from "../../web/desktop-preview/benchmark-rank-page.mjs";
import { checkOfflineVideo, makeSyntheticVideo } from "./video.mjs";
import { withDashboardFixture, withDashboardWorker } from "./worker.mjs";

const require = createRequire(
  new URL("../../web/package.json", import.meta.url),
);
const { chromium, expect } = require("@playwright/test");
export const dashboardViewport = { width: 960, height: 680 };
const matchRows = ".history-panel .match-row";
const dashboardReady = "desktop-dashboard-rendered";

export { withDashboardWorker } from "./worker.mjs";

async function timeHistoryAction(locator, { expectedCount, query }) {
  return locator.evaluate(
    (element, { expectedCount, query, matchRows }) => {
      const started = performance.now();
      if (query === undefined) {
        element.click();
      } else {
        Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          "value",
        ).set.call(element, query);
        element.dispatchEvent(new Event("input", { bubbles: true }));
      }
      return new Promise((resolve, reject) => {
        let frame;
        const timeout = setTimeout(() => {
          cancelAnimationFrame(frame);
          reject(new Error(`History did not render ${expectedCount} rows`));
        }, 8_000);
        const measure = () => {
          if (document.querySelectorAll(matchRows).length === expectedCount) {
            frame = requestAnimationFrame(() => {
              clearTimeout(timeout);
              resolve(performance.now() - started);
            });
          } else frame = requestAnimationFrame(measure);
        };
        frame = requestAnimationFrame(measure);
      });
    },
    { expectedCount, query, matchRows },
  );
}

async function checkReview(page, matchIds, videoFixture) {
  await page.locator(matchRows).first().click();
  const detail = page.getByRole("dialog", { name: "Detalle de partida" });
  await detail.getByRole("tab", { name: "Revisión", exact: true }).click();
  const timeline = detail.getByRole("button", { name: "Cronología", exact: true });
  await timeline.click();
  await expect(timeline).toHaveAttribute("aria-expanded", "true");
  await expect(
    detail.getByRole("heading", { name: "Eventos de la partida", exact: true }),
  ).toBeVisible();
  const localFile = detail.locator('input[type="file"]');
  await expect(localFile).toBeAttached();
  const backup = await page.evaluate(async () => {
    const response = await fetch("/api/export");
    if (!response.ok)
      throw new Error(`Synthetic export returned ${response.status}`);
    return response.json();
  });
  assert.equal(backup.schema_version, 3);
  assert.deepEqual(
    backup.matches.map(({ match_id }) => match_id).sort(),
    [...matchIds].sort(),
  );
  return {
    timelineTab: true,
    localVideoPicker: true,
    exportedMatches: backup.matches.length,
    ...(videoFixture
      ? { video: await checkOfflineVideo(page, detail, videoFixture) }
      : {}),
  };
}

export async function sampleDashboard(
  page,
  url,
  matchIds,
  { functional = false, videoFixture } = {},
) {
  const origin = new URL(url).origin;
  let blockedRequests = 0;
  const routeOrigin = (route) => {
    const target = new URL(route.request().url());
    if (target.origin === origin || target.protocol === "data:")
      return route.continue();
    blockedRequests++;
    return route.abort();
  };
  await page.route("**/*", routeOrigin);
  try {
    await page.addInitScript((name) => {
      const markDashboard = () => {
        const stats = document.querySelector(
          ".dashboard-view .dashboard-context-stats",
        );
        if (stats?.getBoundingClientRect().width) {
          requestAnimationFrame(() => performance.mark(name));
        } else if (performance.now() < 12_000) {
          requestAnimationFrame(markDashboard);
        }
      };
      requestAnimationFrame(markDashboard);
    }, dashboardReady);
    // Force a document navigation even when an adapter already opened the origin.
    const entry = new URL(url);
    entry.searchParams.set("desktop-benchmark", "1");
    await page.goto(entry.href, {
      waitUntil: "domcontentloaded",
      timeout: 15_000,
    });
    const ready = await page.waitForFunction(
      (name) => performance.getEntriesByName(name, "mark")[0]?.startTime,
      dashboardReady,
      { timeout: 12_000 },
    );
    const dashboardMs = await ready.jsonValue();
    await ready.dispose();
    const viewport = await page.evaluate(() => ({
      width: innerWidth,
      height: innerHeight,
      scale: devicePixelRatio,
    }));
    assert.deepEqual(viewport, { ...dashboardViewport, scale: 1 });

    const history = page
      .getByRole("navigation")
      .getByRole("button", { name: "Mis partidas", exact: true });
    const historyMs = await timeHistoryAction(history, {
      expectedCount: matchIds.length,
    });
    const search = page.getByRole("textbox", { name: "Buscar partida" });
    const filterMs = await timeHistoryAction(search, {
      expectedCount: 1,
      query: matchIds[0],
    });
    const review = functional
      ? await checkReview(page, matchIds, videoFixture)
      : undefined;
    if (functional) {
      await page
        .getByRole("dialog", { name: "Detalle de partida" })
        .getByRole("button", { name: "Cerrar detalle" })
        .click();
    }
    await search.fill("");
    await expect(page.locator(matchRows)).toHaveCount(matchIds.length);
    await expect(
      page.getByText("Cambios guardados", { exact: true }),
    ).toBeAttached();
    const timings = { dashboardMs, historyMs, filterMs };
    assert(
      Object.values(timings).every(
        (value) => Number.isFinite(value) && value > 0,
      ),
    );
    return { timings, viewport, blockedRequests, functional: review };
  } finally {
    await page.unroute("**/*", routeOrigin);
  }
}

export async function withChromiumDashboard(url, visit) {
  const browser = await chromium.launch({
    headless: process.platform !== "win32",
  });
  try {
    const page = await browser.newPage({
      viewport: dashboardViewport,
      deviceScaleFactor: 1,
    });
    await page.goto(new URL("/api/health", url).href);
    return await visit(page, browser.version());
  } finally {
    await browser.close();
  }
}

export async function runDashboardBenchmark({
  candidates = { chromium: withChromiumDashboard },
  samples = 30,
  verifyVideo = true,
  withWorker = withDashboardWorker,
} = {}) {
  const entries = Object.entries(candidates);
  assert(entries.length && Number.isSafeInteger(samples) && samples > 0);
  return withWorker(async (url, matchIds) => {
    const videoFixture = verifyVideo
      ? await withChromiumDashboard(url, makeSyntheticVideo)
      : undefined;
    const evidence = Object.fromEntries(
      entries.map(([name]) => [name, { samples: [] }]),
    );
    for (let index = 0; index <= samples; index++) {
      const offset = index ? (index - 1) % entries.length : 0;
      for (const [name, run] of [
        ...entries.slice(offset),
        ...entries.slice(0, offset),
      ]) {
        try {
          const result = await run(url, async (page, version) => {
            assert.equal(typeof version, "string", "Missing browser version");
            return {
              version,
              ...(await sampleDashboard(page, url, matchIds, {
                functional: index === 0,
                videoFixture,
              })),
            };
          });
          if (index === 0) {
            evidence[name].version = result.version;
            evidence[name].functional = result.functional;
          } else {
            assert.equal(result.version, evidence[name].version);
            evidence[name].samples.push(result);
          }
        } catch (error) {
          throw new Error(
            `${name}: ${index ? `sample ${index} of ${samples}` : "warm up"}`,
            { cause: error },
          );
        }
      }
    }
    for (const candidate of Object.values(evidence)) {
      candidate.summary = Object.fromEntries(
        Object.keys(candidate.samples[0].timings).map((metric) => [
          metric,
          percentiles(candidate.samples.map(({ timings }) => timings[metric])),
        ]),
      );
    }
    return {
      schema: 1,
      commit: process.env.GITHUB_SHA ?? null,
      fixtureMatches: matchIds.length,
      system: {
        platform: platform(),
        arch: arch(),
        osRelease: release(),
        cpu: cpus()[0]?.model,
        logicalCpus: cpus().length,
        totalMemory: totalmem(),
        node: process.version,
      },
      candidates: evidence,
    };
  });
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const args = process.argv.slice(2);
  const desktop = args[0] === "--desktop";
  if (desktop) args.shift();
  assert(args.length <= 1, "Usage: benchmark.mjs [--desktop] [samples]");
  const withWorker = desktop
    ? async (visit) => {
        const { withOptimizedWorker } = await import("../../desktop/worker.mjs");
        let health;
        const result = await withOptimizedWorker((url) => {
          health = new URL("/api/health", url);
          return withDashboardFixture(url, visit);
        });
        await assert.rejects(
          fetch(health, { signal: AbortSignal.timeout(3000) }),
          (error) => error.cause?.code === "ECONNREFUSED",
          "The desktop Worker must stop after the benchmark",
        );
        return result;
      }
    : withDashboardWorker;
  const report = await runDashboardBenchmark({
    samples: Number(args[0] ?? 30),
    withWorker,
  });
  console.log(JSON.stringify(report, null, 2));
}
