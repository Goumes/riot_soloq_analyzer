import { _electron, chromium } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { arch, cpus, release, tmpdir, totalmem } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { preview } from "vite";
import { withNativeRankPreview } from "../desktop-preview/native-rank-preview.ts";
import { measureWindowsIdle } from "./windows-runtime-resources.mjs";

const browserURL = "http://127.0.0.1:5176/";
const nativeExecutable = process.env.SOLOQ_RANK_PREVIEW_EXE;
const electronExecutable = process.env.SOLOQ_RANK_ELECTRON_EXE;
const headed = Boolean(nativeExecutable || electronExecutable);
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

async function withChromium({ width, height, scale }, visit) {
  const launchedAt = Date.now();
  const browser = await chromium.launch({ headless: !headed });
  try {
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor: scale,
    });
    await page.goto(browserURL, { waitUntil: "domcontentloaded" });
    return await visit(page, launchedAt, browser.version(), browser);
  } finally {
    await browser.close();
  }
}

async function withElectron({ width, height, scale }, visit) {
  const profile = await mkdtemp(join(tmpdir(), "soloq-electron-rank-"));
  try {
    const launchedAt = Date.now();
    const electron = await _electron.launch({
      executablePath: electronExecutable,
      args: [
        `--force-device-scale-factor=${scale}`,
        fileURLToPath(
          new URL(
            "../../desktop-preview/electron-rank-preview.cjs",
            import.meta.url,
          ),
        ),
      ],
      env: {
        ...process.env,
        SOLOQ_RANK_ELECTRON_WIDTH: String(width),
        SOLOQ_RANK_ELECTRON_HEIGHT: String(height),
        SOLOQ_RANK_ELECTRON_PROFILE: profile,
      },
      timeout: 35_000,
    });
    try {
      const page = await electron.firstWindow({ timeout: 15_000 });
      const { pid, version } = await electron.evaluate(() => ({
        pid: process.pid,
        version: `${process.versions.electron} (Chromium ${process.versions.chrome})`,
      }));
      return await visit(page, launchedAt, version, undefined, pid);
    } finally {
      await electron.close();
    }
  } finally {
    await rm(profile, {
      recursive: true,
      force: true,
      maxRetries: 8,
      retryDelay: 250,
    });
  }
}

function percentiles(values) {
  const ordered = [...values].sort((a, b) => a - b);
  const percentile = (fraction) =>
    Math.round(ordered[Math.ceil(ordered.length * fraction) - 1]);
  return { p50: percentile(0.5), p95: percentile(0.95), p99: percentile(0.99) };
}

function report(runs) {
  const [{ version, viewport, sample }] = runs;
  const summary = Object.fromEntries(
    Object.keys(sample).map((metric) => [
      metric,
      percentiles(runs.map((run) => run.sample[metric])),
    ]),
  );
  return { version, viewport, summary, samples: runs.map((run) => run.sample) };
}

async function browserPid(browser) {
  const session = await browser.newBrowserCDPSession();
  try {
    const { processInfo } = await session.send("SystemInfo.getProcessInfo");
    const root = processInfo.find(({ type }) => type === "browser");
    if (!root) throw new Error("Missing browser process in CDP");
    return root.id;
  } finally {
    await session.detach();
  }
}

async function measureResources(page, _launchedAt, _version, browser, hostPid) {
  page.setDefaultTimeout(10_000);
  await rankReadyAt(page);
  const roots = [];
  if (hostPid) roots.push(hostPid);
  if (browser) roots.push(await browserPid(browser));
  await delay(3_000);
  const idle = await measureWindowsIdle(roots);
  const frameIntervalsMs = await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const intervals = [];
        const buttons = Array.from(
          document.querySelectorAll(
            '[aria-label="Medida de la trayectoria"] button',
          ),
        );
        if (buttons.length !== 2) throw new Error("Missing rank controls");
        let frameRequest;
        const timer = setTimeout(() => {
          cancelAnimationFrame(frameRequest);
          reject(new Error("Unable to collect 120 rank frame intervals"));
        }, 12_000);
        const scrollLimit = Math.max(
          0,
          document.documentElement.scrollHeight - innerHeight,
        );
        let previous;
        function frame(timestamp) {
          if (previous !== undefined) intervals.push(timestamp - previous);
          previous = timestamp;
          const step = intervals.length;
          if (step === 120) {
            clearTimeout(timer);
            resolve(intervals);
            return;
          }
          window.scrollTo(0, scrollLimit * (1 - Math.abs(1 - step / 60)));
          if (step % 30 === 0) {
            buttons
              .find((button) => button.getAttribute("aria-pressed") === "false")
              ?.click();
          }
          frameRequest = requestAnimationFrame(frame);
        }
        frameRequest = requestAnimationFrame(frame);
      }),
  );
  if (
    frameIntervalsMs.some(
      (interval) => !Number.isFinite(interval) || interval <= 0,
    )
  ) {
    throw new Error("Invalid rank frame intervals");
  }
  return {
    idle,
    frames: {
      fps:
        (1000 * frameIntervalsMs.length) /
        frameIntervalsMs.reduce((sum, value) => sum + value, 0),
      summary: percentiles(frameIntervalsMs),
      frameIntervalsMs,
    },
  };
}

const results = {};
const resources = {};
const server = headed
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
  const candidates = { chromium: (visit) => withChromium(viewport, visit) };
  const chromiumWarmup = await candidates.chromium(measure);
  const versions = { chromium: chromiumWarmup.version };
  if (tauriWarmup) {
    candidates.tauri = (visit) =>
      withNativeRankPreview(nativeExecutable, visit);
    versions.tauri = tauriWarmup.version;
  }
  if (electronExecutable) {
    candidates.electron = (visit) => withElectron(viewport, visit);
    versions.electron = (await candidates.electron(measure)).version;
  }
  const entries = Object.entries(candidates);
  for (const [name] of entries) results[name] = [];

  for (let index = 0; index < samples; index++) {
    const offset = index % entries.length;
    const ordered = [...entries.slice(offset), ...entries.slice(0, offset)];
    for (const [name, run] of ordered) {
      try {
        const result = await run(measure);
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
  if (process.platform === "win32" && headed) {
    for (const [name, run] of entries)
      resources[name] = await run(measureResources);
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
      schema: 4,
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
      resources,
    },
    null,
    2,
  ),
);
