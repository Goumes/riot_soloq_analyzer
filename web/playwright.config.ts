import { defineConfig } from "@playwright/test";

const externalURL = process.env.SOLOQ_TEST_URL;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  use: {
    baseURL: externalURL || "http://127.0.0.1:5174",
    viewport: { width: 1440, height: 1000 },
    trace: "retain-on-failure",
  },
  webServer: externalURL
    ? undefined
    : {
        command: "node --experimental-transform-types scripts/e2e-server.mjs",
        url: "http://127.0.0.1:5174/api/matches/EUW1_9000001",
        reuseExistingServer: false,
        timeout: 180_000,
        gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 },
      },
});
