import { _electron } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export async function withElectronPreview(
  executablePath,
  { width, height, scale },
  visit,
  dashboardUrl,
) {
  const profile = await mkdtemp(join(tmpdir(), "soloq-electron-rank-"));
  try {
    const launchedAt = Date.now();
    const electron = await _electron.launch({
      executablePath,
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
        SOLOQ_DASHBOARD_BENCHMARK_URL: dashboardUrl ?? "",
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
