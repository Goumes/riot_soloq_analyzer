export function rankBenchmarkViewport(fallback) {
  const override = process.env.SOLOQ_RANK_BENCHMARK_SIZE;
  if (!override) return fallback;
  const [width, height] = override.split("x").map(Number);
  if (
    !/^\d+x\d+$/.test(override) ||
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 420 ||
    height < 540
  ) {
    throw new Error("Expected a rank benchmark width and height in CSS pixels");
  }
  return { width, height };
}

export async function rankReadyAt(page) {
  const marker = await page.waitForFunction(() => {
    const [ready] = performance.getEntriesByName("rank-preview-ready", "mark");
    return ready && performance.timeOrigin + ready.startTime;
  });
  try {
    return await marker.jsonValue();
  } finally {
    await marker.dispose();
  }
}

export function timeRankMeasureChange(page) {
  return page
    .getByRole("button", { name: "Rango visible" })
    .evaluate((button) => {
      const readCurve = () =>
        document
          .querySelector(".rank-chart .recharts-area-curve")
          ?.getAttribute("d");
      const originalCurve = readCurve();
      if (!originalCurve || button.getAttribute("aria-pressed") !== "false") {
        throw new Error("Missing initial LP chart state");
      }

      const started = performance.now();
      button.click();
      return new Promise((resolve, reject) => {
        let frameRequest;
        const timer = setTimeout(() => {
          cancelAnimationFrame(frameRequest);
          reject(new Error("Rank view did not draw a new trajectory"));
        }, 5_000);
        function checkChart() {
          const curve = readCurve();
          if (
            curve &&
            curve !== originalCurve &&
            button.getAttribute("aria-pressed") === "true"
          ) {
            frameRequest = requestAnimationFrame(() => {
              clearTimeout(timer);
              resolve(performance.now() - started);
            });
          } else {
            frameRequest = requestAnimationFrame(checkChart);
          }
        }
        frameRequest = requestAnimationFrame(checkChart);
      });
    });
}

export function percentiles(values) {
  const ordered = [...values].sort((a, b) => a - b);
  const percentile = (fraction) =>
    Math.round(ordered[Math.ceil(ordered.length * fraction) - 1]);
  return { p50: percentile(0.5), p95: percentile(0.95), p99: percentile(0.99) };
}
