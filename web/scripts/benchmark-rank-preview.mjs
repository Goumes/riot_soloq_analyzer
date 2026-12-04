import { chromium } from "@playwright/test";
import { performance } from "node:perf_hooks";

const url = "http://127.0.0.1:5176/";
const samples = 30;
const durations = { newBrowserMs: [], reloadMs: [], changeViewMs: [] };

async function rankIsReady(page) {
  await page.waitForFunction(() => {
    const points = document.querySelectorAll(".rank-point-demo");
    const gap = document.querySelector(
      ".rank-coverage-band .recharts-reference-area-rect",
    );
    return points.length === 4 && gap?.getBoundingClientRect().width > 0;
  });
}

for (let index = 0; index < samples; index++) {
  const started = performance.now();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 1080, height: 850 },
    });
    page.setDefaultTimeout(10_000);
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await rankIsReady(page);
    durations.newBrowserMs.push(performance.now() - started);

    const reloadStarted = performance.now();
    await page.reload({ waitUntil: "domcontentloaded" });
    await rankIsReady(page);
    durations.reloadMs.push(performance.now() - reloadStarted);

    const visibleRank = page.getByRole("button", { name: "Rango visible" });
    await visibleRank.waitFor();
    const interactionStarted = performance.now();
    await visibleRank.click();
    await page
      .getByRole("button", { name: "Rango visible", pressed: true })
      .waitFor();
    await page.evaluate(
      () =>
        new Promise((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(resolve));
        }),
    );
    durations.changeViewMs.push(performance.now() - interactionStarted);
  } finally {
    await browser.close();
  }
}

const summary = Object.fromEntries(
  Object.entries(durations).map(([name, values]) => {
    const ordered = [...values].sort((a, b) => a - b);
    const percentile = (fraction) =>
      Math.round(ordered[Math.ceil(samples * fraction) - 1]);
    return [
      name,
      { p50: percentile(0.5), p95: percentile(0.95), p99: percentile(0.99) },
    ];
  }),
);
console.log(JSON.stringify({ samples, summary, durations }, null, 2));
