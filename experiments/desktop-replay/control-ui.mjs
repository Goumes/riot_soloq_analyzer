// Linux integration test. Chromium and the compiled service run against an
// isolated SQLite profile and an ephemeral HTTPS player. Never contact League.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer, request } from "node:https";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { withLocalService } from "../../desktop/local-service.mjs";
import { replayRuntime, replayTransport } from "../../desktop/replay.mjs";
import { syntheticDocument } from "../desktop-dashboard/worker.mjs";

const { chromium, expect } = createRequire(
  new URL("../../web/package.json", import.meta.url),
)("@playwright/test");
const directory = await mkdtemp(join(tmpdir(), "soloq-control-"));
const session = randomBytes(32).toString("hex");
const headers = { "X-SoloQ-Desktop-Session": session };
const match = "EUW1_9000001";
const client = fetch;
const leadIn = process.argv.includes("--lead-in");
const proof = {
  instance: "synthetic",
  match,
  downloadedReplay: true,
  liveSpectator: false,
  liveGame: false,
  compatible: true,
};
let clock = { time: 754.5, speed: 1, paused: false };
const posts = [];
let requests = 0;
let player;
try {
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "ec",
      "-pkeyopt",
      "ec_paramgen_curve:prime256v1",
      "-nodes",
      "-days",
      "1",
      "-subj",
      "/CN=synthetic",
      "-addext",
      "subjectAltName=IP:127.0.0.1",
      "-keyout",
      "key.pem",
      "-out",
      "cert.pem",
    ],
    { cwd: directory, stdio: "ignore" },
  );
  const cert = await readFile(join(directory, "cert.pem"));
  player = createServer(
    { key: await readFile(join(directory, "key.pem")), cert },
    async (req, res) => {
      requests++;
      assert.equal(req.url, "/replay/playback");
      assert.equal(req.headers.authorization, undefined);
      assert.equal(req.headers["x-soloq-desktop-session"], undefined);
      if (req.method === "POST") {
        let body = "";
        for await (const chunk of req) body += chunk;
        const change = JSON.parse(body);
        posts.push(change);
        clock = { ...clock, ...change };
      } else assert.equal(req.method, "GET");
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ...clock, length: 1500, seeking: false }));
    },
  );
  player.listen(0, "127.0.0.1");
  await once(player, "listening");
  const port = player.address().port;
  let switched = false;
  const exchange = replayTransport(
    cert,
    (instance, socket) => {
      if (switched) proof.liveSpectator = true;
      return instance === "synthetic" && socket.remotePort === port;
    },
    (options, cb) => {
      assert.equal(options.hostname, "127.0.0.1");
      assert.equal(options.port, 2999);
      return request({ ...options, port }, cb);
    },
  );
  let inspections = 0;
  let captures = 0;
  let hold;
  let invalid = false;
  const replay = replayRuntime(
    () => proof,
    exchange,
    undefined,
    async (_instance, signal, preview) => {
      if (!preview) return ++inspections === 1 ? "unique" : "missing";
      captures++;
      if (hold) {
        const gate = hold;
        signal.addEventListener("abort", () => gate.resolve(), { once: true });
        await gate.promise;
        // A late successful native reply must still be discarded.
      }
      return invalid
        ? Buffer.from([49])
        : Buffer.from([2, 0, 1, 0, 70, 100, 150, 255, 1, 2, 3, 255]);
    },
  );
  // Switch modes after real TLS but before the runtime may send a request.
  switched = true;
  await assert.rejects(
    replay.execute(
      { profile: "default", match, duration: 1500 },
      { action: "link" },
      new AbortController().signal,
    ),
  );
  assert.equal(proof.liveSpectator, true);
  assert.equal(requests, 0);
  switched = proof.liveSpectator = false;
  const doc = await syntheticDocument([match]);
  const external = [];
  await withLocalService(
    directory,
    session,
    async (entry) => {
      const imported = await client(new URL("api/import", entry), {
        method: "POST",
        headers: {
          ...headers,
          Origin: entry.origin,
          "X-SoloQ-Profile": "default",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(doc),
      });
      assert.equal(imported.status, 200);
      await imported.body.cancel();
      const browser = await chromium.launch();
      try {
        const page = await browser.newPage({ serviceWorkers: "block" });
        page.setDefaultTimeout(10000);
        const refresh = [];
        // Mark refreshes at the point of dispatch, even if routing is delayed.
        await page.addInitScript(() => {
          const fetch = window.fetch;
          window.returnPhase = "startup";
          window.fetch = (input, init) => {
            const url = new URL(
              input instanceof Request ? input.url : input,
              location.href,
            );
            if (
              url.origin === location.origin &&
              url.pathname === "/api/refresh"
            ) {
              const headers = new Headers(
                init?.headers ??
                  (input instanceof Request ? input.headers : undefined),
              );
              headers.set("X-Test-Phase", window.returnPhase);
              return fetch(input, { ...init, headers });
            }
            return fetch(input, init);
          };
        });
        let turns = 0;
        await page.clock.install();
        await page.route("**/*", async (route) => {
          const req = route.request();
          const url = new URL(req.url());
          if (url.origin !== entry.origin) return route.abort();
          const local = { ...req.headers(), ...headers };
          if (url.pathname === "/api/bootstrap") {
            const r = await route.fetch({ headers: local, maxRedirects: 0 });
            const data = await r.json();
            data.settings.riot_key_configured = true;
            data.workspace = { ...data.workspace, "matches.onReturn": true };
            return route.fulfill({ response: r, json: data });
          }
          if (url.pathname.startsWith("/api/refresh")) {
            const { action } = req.postDataJSON();
            refresh.push([action, req.headers()["x-test-phase"]]);
            return route.fulfill({
              json: {
                id: "synthetic",
                profile_id: "default",
                status: "completed",
                added: 0,
                total: 0,
                errors: [],
                action,
              },
            });
          }
          if (req.method() === "POST" && url.pathname.endsWith("/messages"))
            turns++;
          return route.continue({ headers: local });
        });
        await page.goto(entry.href + "#matches?match=" + match + "&tab=replay");
        const detail = page.getByRole("dialog", { name: "Detalle de partida" });
        const click = (name) =>
          detail.getByRole("button", { name, exact: true }).click();
        const away = () =>
          page.evaluate(() => window.dispatchEvent(new Event("blur")));
        const back = () =>
          page.evaluate(() => window.dispatchEvent(new Event("focus")));
        await expect.poll(() => refresh).toEqual([["open", "startup"]]);
        assert.equal(requests, 0);
        await click("Vincular repetición oficial");
        await expect(
          detail.getByText("Partida verificada · 12:34"),
        ).toBeVisible();
        assert.equal(inspections, 0);
        await click("Comprobar ventana");
        await expect(
          detail.getByText(/una única ventana estable/),
        ).toBeVisible();
        await click("Comprobar ventana");
        await expect(
          detail.getByText(/No se encontró una ventana/),
        ).toBeVisible();
        assert.equal(inspections, 2);
        assert.deepEqual(posts, []);
        const add = detail.getByRole("button", { name: "Añadir captura" });
        await expect(add).toBeVisible();
        await expect(add).toBeDisabled();
        assert.equal(captures, 0);
        await click("Pausar");
        await expect.poll(() => clock.paused).toBe(true);
        const image = detail.getByRole("img", {
          name: "Vista previa de la repetición",
        });
        await add.click();
        await expect(image).toBeVisible();
        await expect
          .poll(() =>
            image.evaluate((canvas) =>
              Array.from(canvas.getContext("2d").getImageData(0, 0, 1, 1).data),
            ),
          )
          .toEqual([70, 100, 150, 255]);
        await expect(add).toBeDisabled();
        await expect(detail.getByText(/Ya tienes este instante/)).toBeVisible();
        const at = async (time, label) => {
          clock.time = time;
          await expect(
            detail.getByText("Partida verificada · " + label),
          ).toBeVisible();
        };
        await at(760, "12:40");
        await add.click();
        await expect(image).toHaveCount(2);
        await at(750, "12:30");
        await add.click();
        await expect(image).toHaveCount(3);
        await expect(
          detail.getByRole("button", { name: /^Quitar \d/ }),
        ).toHaveText(["Quitar 12:30", "Quitar 12:34", "Quitar 12:40"]);
        await at(770, "12:50");
        await expect(add).toBeDisabled();
        const zoom = detail.getByRole("button", {
          name: "Ampliar captura 12:34",
        });
        await zoom.focus();
        await page.keyboard.press("Enter");
        const viewer = page.getByRole("dialog", { name: "Captura 12:34" });
        const close = viewer.getByRole("button", { name: "Cerrar" });
        await expect(close).toBeFocused();
        const originalSize = page.viewportSize();
        for (const [width, height] of [
          [1366, 768],
          [1920, 1080],
          [900, 1000],
        ]) {
          await page.setViewportSize({ width, height });
          const canvas = viewer.getByRole("img");
          await expect(canvas).toHaveCSS("object-fit", "contain");
          const bounds = await canvas.boundingBox();
          assert.ok(bounds.width >= width - 33 && bounds.height >= height - 89);
          assert.ok(
            bounds.x >= 0 &&
              bounds.y >= 56 &&
              bounds.x + bounds.width <= width &&
              bounds.y + bounds.height <= height,
          );
          assert.deepEqual(
            await canvas.evaluate((el) =>
              Array.from(el.getContext("2d").getImageData(0, 0, 1, 1).data),
            ),
            [70, 100, 150, 255],
          );
        }
        await page.setViewportSize(originalSize);
        await page.keyboard.press("Escape");
        await expect(viewer).toHaveCount(0);
        await expect(zoom).toBeFocused();
        await zoom.click();
        await close.click();
        await expect(zoom).toBeFocused();
        await expect(image).toHaveCount(3);
        assert.equal(captures, 3);
        await click("Quitar 12:34");
        await expect(image).toHaveCount(2);
        await add.click();
        await expect(image).toHaveCount(3);
        await click("Descartar todas");
        await expect(image).toHaveCount(0);
        hold = Promise.withResolvers();
        await add.click();
        await expect.poll(() => captures).toBe(5);
        await click("Cancelar selección");
        await Promise.race([
          hold.promise,
          new Promise((_, reject) =>
            setTimeout(() => reject(Error("Captura sin cancelar")), 3000),
          ),
        ]);
        hold = undefined;
        await expect(add).toBeEnabled();
        await expect(image).toHaveCount(0);
        await add.click();
        await expect(image).toHaveCount(1);
        await at(754.5, "12:34");
        invalid = true;
        await add.click();
        await expect(detail.getByText(/paso 49/)).toBeVisible();
        await expect(image).toHaveCount(0);
        invalid = false;
        await add.click();
        await expect(image).toHaveCount(1);
        assert.deepEqual(posts, [{ paused: true }]);
        await click("Marcar desde la repetición");
        await expect(detail.getByText("Jugada fijada · 12:34")).toBeVisible();
        await expect(image).toHaveCount(0);
        await add.click();
        await expect(image).toHaveCount(1);
        await click("Reanudar");
        await expect(image).toHaveCount(1);
        await expect.poll(() => clock.paused).toBe(false);
        clock.time = 810;
        await expect(
          detail.getByText("Partida verificada · 13:30"),
        ).toBeVisible();
        if (leadIn) {
          await click("Ver desde 12:24");
          await expect.poll(() => clock.time).toBe(744);
        }
        await click("Saltar a 12:34");
        await expect.poll(() => clock.time).toBe(754);
        assert.deepEqual(posts, [
          { paused: true },
          { paused: false },
          ...(leadIn ? [{ time: 744 }] : []),
          { time: 754 },
        ]);
        await expect(detail.getByText("Jugada fijada · 12:34")).toBeVisible();
        await page.evaluate(() => {
          window.returnPhase = "review";
        });
        await zoom.click();
        await expect(viewer).toBeVisible();
        await away();
        let switchedProfile;
        if (process.argv.includes("--switch-profile")) {
          // A second local session changes the active profile while the
          // original review still has a thumbnail for the same match.
          await expect(viewer).toBeVisible();
          const post = (path, body) =>
            client(new URL("api/" + path, entry), {
              method: "POST",
              headers: {
                ...headers,
                Origin: entry.origin,
                "X-SoloQ-Profile": "default",
                "Content-Type": "application/json",
              },
              body: JSON.stringify(body),
            });
          const created = await post("profiles", {
            label: "Otro",
            role: "MIDDLE",
            document: JSON.parse(
              JSON.stringify(doc)
                .replaceAll(doc.player.puuid, "synthetic-second-account")
                .replaceAll(doc.player.riot_id, "Other#TEST"),
            ),
          });
          assert.equal(created.status, 201);
          const { id } = await created.json();
          const selected = await post("profiles/selection", { id });
          assert.equal(selected.status, 200);
          await selected.body?.cancel();
          switchedProfile = id;
        } else {
          proof.downloadedReplay = false;
        }
        await expect(detail.getByText(/Se perdió el vínculo/)).toBeVisible();
        await expect(image).toHaveCount(0);
        await expect(viewer).toHaveCount(0);
        const closed = requests;
        await page.clock.fastForward(61000);
        await back();
        await page.clock.fastForward(65000);
        const activeProfile = await page.evaluate(async () => {
          const response = await fetch("/api/bootstrap");
          if (!response.ok)
            throw new Error("No se pudo completar la comprobación local");
          return (await response.json()).active_profile_id;
        });
        assert.equal(activeProfile, switchedProfile ?? "default");
        await expect(image).toHaveCount(0);
        assert.deepEqual(refresh, [["open", "startup"]]);
        assert.equal(requests, closed);
        assert.equal(turns, 0);
        // Positive control: an unrelated absence really does trigger a check.
        await away();
        await page.clock.fastForward(61000);
        await page.evaluate(() => {
          window.returnPhase = "normal";
        });
        await back();
        await expect
          .poll(() => refresh)
          .toEqual([
            ["open", "startup"],
            ["signal", "normal"],
          ]);
        await page.unrouteAll({ behavior: "wait" });
        assert.deepEqual(external, []);
        if (switchedProfile)
          console.log(
            "OK · cambio de perfil sin miniaturas de la misma partida",
          );
        console.log(
          "OK · Chromium, SQLite y reproductor HTTPS simulado",
          JSON.stringify(posts),
        );
        console.log(
          "OK · regreso tras desconexión a 61 s sin consulta ni inferencia y control positivo posterior",
        );
      } finally {
        await browser.close();
      }
    },
    {
      replay,
      fetchRiotAsset: async () => new Response(null, { status: 404 }),
      upstream: async () => {
        external.push("unexpected");
        throw new Error();
      },
    },
  );
} finally {
  if (player?.listening) {
    player.close();
    player.closeAllConnections();
  }
  await rm(directory, { force: true, recursive: true });
}
