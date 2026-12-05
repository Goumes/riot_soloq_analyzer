import { strict as assert } from "node:assert";
import { arch, cpus, release, totalmem } from "node:os";

import {
  rankBenchmarkViewport,
  rankReadyAt,
  timeRankMeasureChange,
  percentiles,
} from "../../web/desktop-preview/benchmark-rank-page.mjs";

export const offlineRankViewport = rankBenchmarkViewport({
  width: 1028,
  height: 749,
});

export async function measureOfflineRank(
  page,
  { processStarted, launchRequested },
) {
  page.setDefaultTimeout(10_000);
  const initialReadyAt = await rankReadyAt(page);
  const viewport = await page.evaluate(() => ({
    width: innerWidth,
    height: innerHeight,
    scale: devicePixelRatio,
    standalone: matchMedia("(display-mode: standalone)").matches,
    controlled: Boolean(navigator.serviceWorker.controller),
  }));
  assert.deepEqual(viewport, {
    ...offlineRankViewport,
    scale: 1,
    standalone: true,
    controlled: true,
  });

  const reloadStarted = Date.now();
  const response = await page.reload({ waitUntil: "domcontentloaded" });
  assert.equal(response?.fromServiceWorker(), true);
  const reloadedReadyAt = await rankReadyAt(page);
  const changeViewMs = await timeRankMeasureChange(page);

  const sample = {
    processAndLaunchMs: initialReadyAt - processStarted,
    launchCommandMs: initialReadyAt - launchRequested,
    reloadMs: reloadedReadyAt - reloadStarted,
    changeViewMs,
  };
  if (
    Object.values(sample).some((value) => !Number.isFinite(value) || value <= 0)
  ) {
    throw new Error("Invalid offline PWA timing");
  }
  return sample;
}

export function reportOfflineTimings(samples) {
  const summary = Object.fromEntries(
    Object.keys(samples[0]).map((metric) => {
      const durations = samples.map((sample) => sample[metric]);
      return [metric, percentiles(durations)];
    }),
  );
  return {
    schema: 1,
    commit: process.env.GITHUB_SHA ?? null,
    scenario:
      "installed PWA, same persistent profile, new Chromium process, offline loopback origin",
    viewport: { ...offlineRankViewport, scale: 1 },
    system: {
      platform: process.platform,
      osRelease: release(),
      arch: arch(),
      cpu: cpus()[0]?.model,
      logicalCpus: cpus().length,
      totalMemory: totalmem(),
      node: process.version,
    },
    summary,
    samples,
  };
}
