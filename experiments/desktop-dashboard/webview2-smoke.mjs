import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { withOptimizedWorker } from "../../desktop/worker.mjs";
import {
  terminate,
  waitForExit,
  waitForReady,
} from "../../scripts/processes.mjs";
import { checkOfflineVideo, makeSyntheticVideo } from "./video.mjs";
import { withDashboardFixture } from "./worker.mjs";
import {
  verifyHostBoundary,
  verifyProfileBoundary,
} from "./webview2-boundary.mjs";

const require = createRequire(
  new URL("../../web/package.json", import.meta.url),
);
const { chromium, expect } = require("@playwright/test");

export async function verifyReview(page, entry, matchIds) {
  const origin = new URL(entry).origin;
  page.setDefaultTimeout(15_000);
  await page.route("**/*", (route) => {
    const target = new URL(route.request().url());
    return target.origin === origin || target.protocol === "data:"
      ? route.continue()
      : route.abort();
  });
  await page.goto(entry, { waitUntil: "domcontentloaded", timeout: 15_000 });
  const video = await makeSyntheticVideo(page);
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Mis partidas", exact: true })
    .click();
  await expect(page.locator(".history-panel .match-row")).toHaveCount(
    matchIds.length,
  );
  await page.locator(".history-panel .match-row").first().click();

  const detail = page.getByRole("dialog", { name: "Detalle de partida" });
  await detail.getByRole("tab", { name: "Revisión", exact: true }).click();
  await detail.getByRole("button", { name: "Cronología", exact: true }).click();
  await expect(
    detail.getByRole("heading", { name: "Eventos de la partida", exact: true }),
  ).toBeVisible();
  const button = (name) => detail.getByRole("button", { name, exact: true });
  await button("Estoy viendo la repetición").click();
  await expect(detail.getByText(/Control manual/)).toBeVisible();
  await button(/^Notas/).click();
  const text = "Nota temporal de revisión en WebView2";
  await detail.getByLabel("Nota rápida").fill(text);
  await button("Guardar nota").click();
  const note = detail.locator(".saved-note").filter({ hasText: text });
  await note.getByRole("button", { name: "Eliminar nota" }).click();
  await note.getByRole("button", { name: "Sí, eliminar" }).click();
  await expect(note).toHaveCount(0);
  await expect(detail.getByLabel("Nota rápida")).toBeVisible();
  await button("Terminar revisión manual").click();
  await detail.getByText("Opciones de revisión", { exact: true }).click();
  await detail.getByText("Grabación propia", { exact: true }).click();
  const playback = await checkOfflineVideo(page, detail, video);
  await detail.getByRole("button", { name: "Cerrar detalle" }).click();

  await page
    .getByRole("button", { name: "Datos y conexiones", exact: true })
    .click();
  const [backup] = await Promise.all([
    page.waitForEvent("download", { timeout: 15_000 }),
    page
      .getByRole("button", { name: "Respaldo completo", exact: true })
      .click(),
  ]);
  assert.equal(backup.suggestedFilename(), "soloq-lab-respaldo-completo.json");
  const document = JSON.parse(await readFile(await backup.path(), "utf8"));
  assert.equal(document.schema_version, 3);
  assert.equal(JSON.stringify(document).includes(text), false);
  assert.equal(document.player.riot_id, "Synthetic#TEST");
  assert.deepEqual(
    document.matches.map(({ match_id }) => match_id).sort(),
    [...matchIds].sort(),
  );
  return { timeline: true, playback, exportedMatches: document.matches.length };
}

async function main() {
  assert.equal(process.platform, "win32", "La prueba nativa requiere Windows.");
  const executable = fileURLToPath(
    new URL(
      "../../desktop/target/x86_64-pc-windows-msvc/release/soloq-lab-desktop.exe",
      import.meta.url,
    ),
  );
  const port = Number(process.argv[2]);
  assert(
    Number.isInteger(port) && port > 0 && port <= 65535,
    "Puerto de prueba inválido.",
  );
  const debuggerUrl = `http://127.0.0.1:${port}/`;
  const profile = await mkdtemp(join(tmpdir(), "soloq-webview2-smoke-"));
  try {
    await withOptimizedWorker((url) =>
      withDashboardFixture(url, async (entry, matchIds) => {
        const environment = Object.fromEntries(
          Object.entries(process.env).filter(
            ([key]) => !/^WEBVIEW2_/i.test(key),
          ),
        );
        const host = spawn(executable, {
          stdio: "inherit",
          env: {
            ...environment,
            SOLOQ_DESKTOP_LOCAL_URL: entry,
            SOLOQ_DESKTOP_WEBVIEW_DATA_DIR: profile,
          },
        });
        const exit = waitForExit(host);
        exit.catch(() => undefined);
        try {
          await waitForReady(new URL("json/version", debuggerUrl), {
            child: host,
            timeoutMs: 30_000,
          });
          const browser = await chromium.connectOverCDP(debuggerUrl, {
            isLocal: true,
            timeout: 15_000,
          });
          const [context] = browser.contexts();
          assert(context, "WebView2 no tiene contexto de navegador.");
          const page =
            context.pages()[0] ??
            (await context.waitForEvent("page", { timeout: 15_000 }));
          await page.waitForURL(entry, {
            waitUntil: "domcontentloaded",
            timeout: 15_000,
          });
          await expect(
            page.getByRole("navigation").getByRole("button", {
              name: "Mis partidas",
              exact: true,
            }),
          ).toBeVisible();
          const webview2 = browser.version();
          const hostBoundary = await verifyHostBoundary(page, entry);
          const profiles = await verifyProfileBoundary(entry, matchIds[0]);
          const review = await verifyReview(page, entry, matchIds);
          const closed = spawnSync(
            "pwsh",
            [
              "-NoProfile",
              "-NonInteractive",
              "-Command",
              `$window = Get-Process -Id ${host.pid}; if (-not $window.CloseMainWindow() -or -not $window.WaitForExit(15000)) { exit 1 }`,
            ],
            { stdio: "inherit", timeout: 20_000 },
          );
          assert.equal(
            closed.status,
            0,
            "La ventana WebView2 no se cerró limpiamente.",
          );
          assert.deepEqual(await exit, { code: 0, signal: null });
          console.log(
            JSON.stringify({
              commit: process.env.GITHUB_SHA,
              webview2,
              hostBoundary,
              profiles,
              ...review,
            }),
          );
        } finally {
          await terminate(host);
        }
      }),
    );
  } finally {
    await rm(profile, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 100,
    });
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  await main();
}
