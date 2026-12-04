import { defineConfig } from "@playwright/test";

const native = Boolean(process.env.SOLOQ_RANK_PREVIEW_EXE);

export default defineConfig({
  testDir: "./desktop-preview",
  testMatch: "rank-preview.spec.ts",
  timeout: 90_000,
  use: {
    baseURL: "http://127.0.0.1:5176",
    viewport: { width: 1080, height: 850 },
  },
  webServer: native
    ? undefined
    : {
        command: "npm run preview:rank-preview",
        url: "http://127.0.0.1:5176",
        reuseExistingServer: false,
      },
});
