import { parseOwner } from "../../desktop/replay-windows.mjs";
import {
  mkdtemp,
  rm,
  mkdir,
  writeFile,
  readFile,
  realpath,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const { chromium } = createRequire(
  new URL("../../web/package.json", import.meta.url),
)("@playwright/test");
const { syntheticDocument } = await import("../desktop-dashboard/worker.mjs");
const { withLocalService } = await import("../../desktop/local-service.mjs");
const doc = await syntheticDocument(["EUW1_9000001"]);
const dir = await realpath(
  await mkdtemp(join(tmpdir(), "soloq-browser-replay-")),
);
const client = fetch;
const session = randomBytes(32).toString("hex");
let count = 0;
const passive = ["listenerPresent", "listenerUnknown", "noListener"];
const active = ["gameNoListener", "connection", "gameOnIpv6", "linkedTls"];
const { replaySettings } = await import("../../desktop/replay-settings.mjs");
await mkdir(dir + "/Config");
await mkdir(dir + "/Game");
await writeFile(dir + "/Game/League of Legends.exe", "synthetic");
const cfg = dir + "/Config/game.cfg";
const original = "[General]\r\nEnableReplayApi=0\r\nOther=abc";
await writeFile(cfg, original);
const baseSettings = replaySettings(
  dir,
  async () => dir,
  async () => "closed",
);
const { connectionCheck } = await import("../../desktop/replay-connection.mjs");
const { candidateReplay } = await import("../../desktop/replay-playback.mjs");
const { withReplayLaunch } = await import("../../desktop/replay-launch.mjs");
let available;
const operations = [];
const settings = withReplayLaunch(
  baseSettings,
  async (id) => ({
    identity: { pid: "1234", started: "100", port: 4567 },
    get watchSentAt() {
      return Date.now();
    },
    async call(name) {
      operations.push(name);
      if (name === "download") available = "watch";
      return (
        {
          region: { region: "EUW" },
          account: { gameName: "Synthetic", tagLine: "TEST" },
          phase: "None",
          config: {
            isPlayingGame: false,
            isPlayingReplay: operations.includes("watch"),
            gameVersion: "16.1.1.1",
            isPatching: false,
            isLoggedIn: true,
            isReplaysEnabled: true,
          },
          metadata: { gameId: Number(id), state: available },
        }[name] ?? true
      );
    },
  }),
  async () => {},
);
const connect = async () => ({
  root: dir,
  client: {
    async call(name) {
      return name === "phase"
        ? "None"
        : {
            isLoggedIn: true,
            isPatching: false,
            isReplaysEnabled: true,
            isPlayingGame: false,
            isPlayingReplay: true,
            gameVersion: "16.1.1.1",
          };
    },
    close() {},
  },
});
const playback = [];
const clock = { time: 754.5, paused: false, speed: 1 };
let closed = 0;
let simulateFailure = true;
let listenerResult = "!other";
const replay = candidateReplay(settings, {
  connect,
  listener: () => parseOwner(listenerResult, 0),
  owner: () => ({
    check() {
      if (simulateFailure) throw new Error("private-path-123");
      return "42-123";
    },
    close() {
      closed++;
    },
  }),
  transport: () => async (change, _signal, _instance, verify) => {
    await verify();
    playback.push(change);
    return Object.assign(clock, change);
  },
});
try {
  await withLocalService(
    dir,
    session,
    async (entry) => {
      const headers = { "X-SoloQ-Desktop-Session": session };
      const imported = await client(new URL("api/import", entry), {
        method: "POST",
        headers: {
          ...headers,
          Origin: entry.origin,
          "Content-Type": "application/json",
          "X-SoloQ-Profile": "default",
        },
        body: JSON.stringify(doc),
      });
      assert.equal(imported.status, 200);
      const prepare = async (
        payload,
        profile = "default",
        match = "EUW1_9000001",
      ) => {
        const result = await client(
          new URL("api/replay-settings/" + match, entry),
          {
            method: "POST",
            headers: {
              ...headers,
              Origin: entry.origin,
              "Content-Type": "application/json",
              "X-SoloQ-Profile": profile,
            },
            body: JSON.stringify(payload),
          },
        );
        await result.body.cancel();
        return result.status;
      };
      const command = { action: "start", token: randomUUID() };
      assert.equal(await prepare({ ...command, path: "unexpected" }), 400);
      assert.equal(await prepare(command, ""), 409);
      assert.equal(await prepare(command, "default", "EUW1_9000002"), 409);
      assert.equal(await readFile(cfg, "utf8"), original);
      const browser = await chromium.launch();
      try {
        const page = await browser.newPage();
        await page.route("**/*", (route) =>
          new URL(route.request().url()).origin === entry.origin
            ? route.continue({
                headers: { ...route.request().headers(), ...headers },
              })
            : route.abort(),
        );
        await page.goto(entry.href + "#matches?match=EUW1_9000001&tab=replay");
        const button = page.getByRole("button", {
          name: "Comprobar conexión con League",
        });
        await button.waitFor({ timeout: 15000 });
        assert.equal(count, 0);
        const launch = page.getByRole("button", {
          name: "Abrir repetición",
          exact: true,
        });
        const link = page.getByRole("button", {
          name: "Vincular repetición oficial",
        });
        assert.equal(await link.count(), 0);
        assert.deepEqual(operations, []);
        for (const message of [
          /otro proceso ya escucha en el puerto TCP 2999/,
          /no pudo confirmar quién escucha/,
          /Windows no detectó una escucha/,
        ]) {
          await button.click();
          await page.getByText(message).waitFor({ timeout: 5000 });
          assert.equal(await link.count(), 0);
          assert.deepEqual(operations, []);
          assert.deepEqual(playback, []);
          assert.equal(await readFile(cfg, "utf8"), original);
        }
        for (const [state, message] of [
          [
            "missingOrExpired",
            /League indica que la repetición no está disponible/,
          ],
          ["incompatible", /La repetición no es compatible con esta versión/],
          ["unknown", /League no pudo confirmar la disponibilidad/],
        ]) {
          available = state;
          await launch.click({ timeout: 5000 });
          await page.getByText(message).waitFor({ timeout: 6000 });
          assert.equal(await readFile(cfg, "utf8"), original);
          assert.ok(
            !operations.some((op) =>
              ["create", "download", "watch"].includes(op),
            ),
          );
          assert.ok(await launch.isEnabled());
        }
        available = "download";
        await launch.click();
        await page
          .getByText(/League indica que está reproduciendo/)
          .waitFor({ timeout: 20000 });
        assert.equal(operations.filter((x) => x === "download").length, 1);
        assert.equal(operations.filter((x) => x === "watch").length, 1);
        assert.equal(count, 3);
        assert.equal(
          await page.getByText(/Windows no detectó una escucha/).count(),
          0,
        );
        for (const message of [
          /Windows detectó el juego, pero no encontró una escucha/,
          /no se pudo abrir la conexión TCP/,
          /el mismo puerto de IPv6/,
        ]) {
          await button.click();
          await page.getByText(message).waitFor({ timeout: 5000 });
          assert.deepEqual(playback, []);
        }
        await button.click();
        const linked = page.getByText(
          /el proceso y la versión coinciden con la apertura/,
        );
        await linked.waitFor({ timeout: 8000 });
        assert.equal(count, 7);
        assert.deepEqual(playback, []);
        await link.click({ timeout: 5000 });
        await page
          .getByText(/No se pudo vincular. Windows indica que otro proceso/)
          .waitFor({ timeout: 5000 });
        assert.equal(closed, 0);
        assert.deepEqual(playback, []);
        assert.equal(await page.getByText(/!other/).count(), 0);
        listenerResult = "42-123";
        await link.click({ timeout: 5000 });
        await page
          .getByText(/No se pudo vincular. El verificador de Windows/)
          .waitFor({ timeout: 5000 });
        assert.equal(await page.getByText(/private-path-123/).count(), 0);
        assert.equal(closed, 1);
        assert.deepEqual(playback, []);
        simulateFailure = false;
        await link.click({ timeout: 5000 });
        const confirm = page.getByRole("button", {
          name: "Sí, corresponde a esta partida",
        });
        await confirm.waitFor({ timeout: 5000 });
        const pause = page.getByRole("button", { name: "Pausar", exact: true });
        assert.equal(await pause.count(), 0);
        await page.waitForTimeout(1200);
        assert.deepEqual(playback, [undefined]);
        await confirm.click();
        await page
          .getByText("Vínculo manual · 12:34")
          .waitFor({ timeout: 5000 });
        await pause.click();
        await page
          .getByRole("button", { name: "Reanudar", exact: true })
          .waitFor({ timeout: 5000 });
        assert.deepEqual(playback.filter(Boolean), [{ paused: true }]);
        assert.equal(
          await readFile(cfg, "utf8"),
          original.replace("Api=0", "Api=1"),
        );
        await page
          .getByRole("button", { name: "Terminar revisión oficial" })
          .click();
        await page
          .getByText(/Ajuste de League restaurado/)
          .waitFor({ timeout: 20000 });
        assert.equal(await linked.count(), 0);
        assert.equal(await link.count(), 0);
        assert.equal(closed, 2);
        console.log(
          "OK · apertura, diagnóstico sin lectura, confirmación manual, pausa y cierre",
        );

        assert.equal(await readFile(cfg, "utf8"), original);
        console.log(
          "OK · indisponibilidad, incompatibilidad, estado desconocido, descarga única, apertura y restauración en ficha",
        );
        const start = page.getByRole("button", {
          name: "Preparar para abrir manualmente",
        });
        await start.click({ timeout: 5000 });
        await page
          .getByText(/Replay API activada temporalmente/)
          .waitFor({ timeout: 20000 });
        assert.equal(
          await readFile(cfg, "utf8"),
          original.replace("Api=0", "Api=1"),
        );
        await button.click();
        await page
          .getByText(/El modo y la partida siguen sin verificar/)
          .waitFor({ timeout: 8000 });
        assert.equal(count, 8);
        assert.equal(
          await page
            .getByRole("button", { name: "Vincular repetición oficial" })
            .count(),
          0,
        );
        await page
          .getByLabel("Instante de juego", { exact: false })
          .fill("12:34", { timeout: 5000 });
        await page
          .getByRole("button", { name: "Terminar revisión oficial" })
          .click();
        await page
          .getByText(/Ajuste de League restaurado/)
          .waitFor({ timeout: 20000 });
        assert.equal(await readFile(cfg, "utf8"), original);
        await start.click();
        await page
          .getByText(/Replay API activada temporalmente/)
          .waitFor({ timeout: 20000 });
        await page.reload();

        assert.equal(await readFile(cfg, "utf8"), original);
        console.log("OK · activación y restauración en ficha y tras recargar");
        console.log(
          "OK · Chromium → servicio compilado → comprobación simulada, marcado manual",
        );
      } finally {
        await browser.close();
      }
    },
    {
      settings,
      checkReplay: connectionCheck(
        async (_shell, args) => {
          count++;
          return {
            stdout: args.includes("-Linked")
              ? active.shift()
              : (passive.shift() ?? "tls"),
          };
        },
        settings,
        connect,
      ),
      replay,
      fetchRiotAsset: async () => new Response(null, { status: 404 }),
    },
  );
} finally {
  await rm(dir, { recursive: true, force: true });
}
