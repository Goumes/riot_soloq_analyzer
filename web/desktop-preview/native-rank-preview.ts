import { chromium, expect, type Browser, type Page } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { terminate } from "../../scripts/processes.mjs";

async function reserveLoopbackPort() {
  const listener = createServer().listen(0, "127.0.0.1");
  await once(listener, "listening");
  const address = listener.address();
  if (!address || typeof address === "string")
    throw new Error("Missing CDP port");
  await new Promise<void>((resolve, reject) => {
    listener.close((error) => (error ? reject(error) : resolve()));
  });
  return address.port;
}

export async function withNativeRankPreview<T>(
  executable: string,
  visit: (
    page: Page,
    launchedAt: number,
    version: string,
    browser: Browser,
    hostPid: number | undefined,
  ) => Promise<T>,
  dashboardUrl?: string,
): Promise<T> {
  const configuredPort = process.env.SOLOQ_RANK_PREVIEW_CDP_PORT;
  const port = configuredPort
    ? Number(configuredPort)
    : await reserveLoopbackPort();
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error("Invalid WebView2 CDP port");
  const endpoint = `http://127.0.0.1:${port}`;
  const profile = await mkdtemp(join(tmpdir(), "soloq-preview-"));
  let app: ChildProcess | undefined;
  try {
    const launchedAt = Date.now();
    app = spawn(executable, [], {
      stdio: "ignore",
      env: {
        ...process.env,
        ...(!configuredPort && {
          WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}`,
        }),
        WEBVIEW2_USER_DATA_FOLDER: profile,
        ...(dashboardUrl && { SOLOQ_DASHBOARD_BENCHMARK_URL: dashboardUrl }),
      },
    });
    await once(app, "spawn");
    let lastProbe = "CDP was not probed";
    try {
      await expect
        .poll(
          async () => {
            if (app?.exitCode !== null || app.signalCode !== null)
              throw new Error(
                `The app exited with code ${app?.exitCode}, signal ${app?.signalCode}`,
              );
            try {
              const response = await fetch(`${endpoint}/json/version`, {
                signal: AbortSignal.timeout(1000),
              });
              lastProbe = `HTTP ${response.status}`;
              return response.ok;
            } catch (error) {
              lastProbe =
                error instanceof Error
                  ? String(error.cause ?? error)
                  : String(error);
              return false;
            }
          },
          { timeout: 35_000, intervals: [25, 50, 100, 250] },
        )
        .toBe(true);
    } catch (error) {
      throw new Error(
        `WebView2 CDP unavailable at ${endpoint} (app PID ${app.pid}, exit ${app.exitCode}, signal ${app.signalCode}, ${lastProbe})`,
        { cause: error },
      );
    }
    const nativeBrowser = await chromium.connectOverCDP(endpoint, {
      noDefaults: true,
    });
    try {
      const [context] = nativeBrowser.contexts();
      const appPage = () =>
        context
          .pages()
          .find((page) =>
            dashboardUrl
              ? page.url() === dashboardUrl
              : page.url().startsWith("http://tauri.localhost/"),
          );
      await expect
        .poll(appPage, {
          message: "the local page loaded by the Tauri window",
          timeout: 15_000,
          intervals: [25, 50, 100, 250],
        })
        .toBeDefined();
      const page = appPage()!;
      return await visit(
        page,
        launchedAt,
        nativeBrowser.version(),
        nativeBrowser,
        app.pid,
      );
    } finally {
      await nativeBrowser.close();
    }
  } finally {
    if (app) await terminate(app);
    await rm(profile, {
      recursive: true,
      force: true,
      maxRetries: 8,
      retryDelay: 250,
    });
  }
}
