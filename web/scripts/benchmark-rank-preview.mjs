import { chromium } from "@playwright/test";
import { arch, cpus, release, totalmem } from "node:os";
import { fileURLToPath } from "node:url";
import { preview } from "vite";
import { withNativeRankPreview } from "../desktop-preview/native-rank-preview.ts";

const browserURL = "http://127.0.0.1:5176/";
const nativeExecutable = process.env.SOLOQ_RANK_PREVIEW_EXE;
const defaultViewport = { width: 1080, height: 850, scale: 1 };
const samples = 30;

async function rankReadyAt(page) {
  const marker = await page.waitForFunction(() => {
    const [ready] = performance.getEntriesByName("rank-preview-ready", "mark");
    return ready && performance.timeOrigin + ready.startTime;
  });
  return marker.jsonValue();
}

async function measure(page, launchedAt, version) {
  page.setDefaultTimeout(10_000);
  const initialReadyAt = await rankReadyAt(page);

  const reloadStarted = Date.now();
  await page.reload({ waitUntil: "domcontentloaded" });
  const reloadedReadyAt = await rankReadyAt(page);

  const changeViewMs = await page
    .getByRole("button", { name: "Rango visible" })
    .evaluate(async (button) => {
      const curve = () =>
        document
          .querySelector(".rank-chart .recharts-area-curve")
          ?.getAttribute("d");
      const originalCurve = curve();
      if (!originalCurve || button.getAttribute("aria-pressed") !== "false") {
        throw new Error("Missing initial LP chart state");
      }
      const started = performance.now();
      button.click();
      return new Promise((resolve, reject) => {
        function checkChart() {
          if (
            curve() &&
            curve() !== originalCurve &&
            button.getAttribute("aria-pressed") === "true"
          ) {
            requestAnimationFrame(() => resolve(performance.now() - started));
          } else if (performance.now() - started > 5_000) {
            reject(new Error("Rank view did not draw a new trajectory"));
          } else {
            requestAnimationFrame(checkChart);
          }
        }
        requestAnimationFrame(checkChart);
      });
    });

  const sample = {
    launchMs: initialReadyAt - launchedAt,
    reloadMs: reloadedReadyAt - reloadStarted,
    changeViewMs,
  };
  if (
    Object.values(sample).some((value) => !Number.isFinite(value) || value <= 0)
  ) {
    throw new Error("Invalid benchmark timings");
  }
  return {
    version,
    viewport: await page.evaluate(() => ({
      width: innerWidth,
      height: innerHeight,
      scale: devicePixelRatio,
    })),
    sample,
  };
}

async function measureChromium({ width, height, scale }) {
  const launchedAt = Date.now();
  const browser = await chromium.launch({ headless: !nativeExecutable });
  try {
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor: scale,
    });
    await page.goto(browserURL, { waitUntil: "domcontentloaded" });
    return await measure(page, launchedAt, browser.version());
  } finally {
    await browser.close();
  }
}

function report(runs) {
  const [{ version, viewport, sample }] = runs;
  const summary = Object.fromEntries(
    Object.keys(sample).map((metric) => {
      const ordered = runs
        .map((run) => run.sample[metric])
        .sort((a, b) => a - b);
      const percentile = (fraction) =>
        Math.round(ordered[Math.ceil(runs.length * fraction) - 1]);
      return [
        metric,
        { p50: percentile(0.5), p95: percentile(0.95), p99: percentile(0.99) },
      ];
    }),
  );
  return { version, viewport, summary, samples: runs.map((run) => run.sample) };
}

const results = {};
const server = nativeExecutable
  ? await preview({
      configFile: fileURLToPath(
        new URL("../vite.desktop.config.ts", import.meta.url),
      ),
      logLevel: "silent",
    })
  : undefined;
try {
  const measureTauri = () => withNativeRankPreview(nativeExecutable, measure);
  const tauriWarmup = nativeExecutable ? await measureTauri() : undefined;
  const viewport = tauriWarmup?.viewport ?? defaultViewport;
  const runChromium = () => measureChromium(viewport);
  const chromiumWarmup = await runChromium();
  const candidates = { chromium: runChromium };
  const versions = { chromium: chromiumWarmup.version };
  if (tauriWarmup) {
    candidates.tauri = measureTauri;
    versions.tauri = tauriWarmup.version;
  }
  const entries = Object.entries(candidates);
  for (const [name] of entries) results[name] = [];

  for (let index = 0; index < samples; index++) {
    const ordered = index % 2 === 0 ? entries : [...entries].reverse();
    for (const [name, run] of ordered) {
      try {
        const result = await run();
        if (
          result.version !== versions[name] ||
          result.viewport.width !== viewport.width ||
          result.viewport.height !== viewport.height ||
          result.viewport.scale !== viewport.scale
        ) {
          throw new Error(
            `Expected ${versions[name]} at ${JSON.stringify(viewport)}, got ${result.version} at ${JSON.stringify(result.viewport)}`,
          );
        }
        results[name].push(result);
      } catch (error) {
        throw new Error(`${name}, sample ${index + 1} of ${samples}`, {
          cause: error,
        });
      }
    }
  }
} finally {
  if (server) {
    await new Promise((resolve, reject) =>
      server.httpServer.close((error) => (error ? reject(error) : resolve())),
    );
  }
}

console.log(
  JSON.stringify(
    {
      schema: 3,
      commit: process.env.GITHUB_SHA ?? null,
      system: {
        platform: process.platform,
        osRelease: release(),
        arch: arch(),
        cpu: cpus()[0]?.model,
        logicalCpus: cpus().length,
        totalMemory: totalmem(),
        node: process.version,
        runner: JSON.parse(process.env.SOLOQ_RANK_RUNNER ?? "null"),
      },
      results: Object.fromEntries(
        Object.entries(results).map(([name, runs]) => [name, report(runs)]),
      ),
    },
    null,
    2,
  ),
);
