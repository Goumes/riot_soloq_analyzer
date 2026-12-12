import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { withLocalService } from "../../desktop/local-service.mjs";
import { syntheticDocument } from "../desktop-dashboard/worker.mjs";

const { chromium, expect } = createRequire(new URL("../../web/package.json", import.meta.url))("@playwright/test");
const clientFetch = globalThis.fetch;
const prefix = "/riot-assets";
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a+yQAAAAASUVORK5CYII=",
  "base64",
);
const directory = await mkdtemp(join(tmpdir(), "soloq-desktop-riot-assets-"));
const fixture = await syntheticDocument(["EUW1_9000001"]);
const match = fixture.matches[0];
match.items = [1001, 1002];
match.summoner_spells = { spell1: 4, spell2: 14 };
match.keystone_id = 8005;
const version = `${match.patch.split(".").slice(0, 2).join(".")}.1`;
const calls = [];
let offline = false;
let browser;

async function upstream(url, options) {
  assert.equal(url.origin, "https://ddragon.leagueoflegends.com");
  assert.equal(url.search, "");
  assert.equal(options.redirect, "error");
  assert.deepEqual([...new Headers(options.headers).keys()], ["accept"]);
  calls.push(url.pathname);
  if (offline) throw new Error("Red de Riot ausente en el ensayo.");
  if (url.pathname === "/api/versions.json") return Response.json([version]);
  if (url.pathname.endsWith("/item.json")) {
    return Response.json({ data: { 1001: { name: "Botas sintéticas", image: { full: "1001.png" } } } });
  }
  if (url.pathname.endsWith("/summoner.json")) {
    return Response.json({ data: { Flash: { key: "4", name: "Destello sintético", image: { full: "SummonerFlash.png" } } } });
  }
  if (url.pathname.endsWith("/runesReforged.json")) {
    return Response.json([{ slots: [{ runes: [{ id: 8005, name: "Runa sintética", icon: "perk-images/Styles/Synthetic.png" }] }] }]);
  }
  if (url.pathname.endsWith("/1002.png")) return new Response(null, { status: 404 });
  if (url.pathname.endsWith("/1003.png")) return Response.redirect("https://example.invalid/");
  if (url.pathname.endsWith("/1004.png")) return new Response("<html>", { headers: { "Content-Type": "image/png" } });
  if (url.pathname.endsWith("/1005.png")) return new Response(png, {
    headers: { "Content-Type": "image/png", "Content-Length": "2097153" },
  });
  return new Response(png, { headers: { "Content-Type": "image/png" } });
}

async function review(url, session) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
  const external = [];
  try {
    await page.route("**/*", (route) => {
      const request = route.request();
      if (new URL(request.url()).origin === url.origin)
        return route.continue({ headers: { ...request.headers(), "X-SoloQ-Desktop-Session": session } });
      external.push(request.url());
      return route.abort();
    });
    await page.goto(url.href);
    await expect(page.locator("#main-content")).toHaveAttribute("aria-busy", "false");
    await page.getByRole("navigation").getByRole("button", { name: "Mis partidas", exact: true }).click();
    await expect(page.locator(".history-panel .match-row")).toHaveCount(1);
    await page.locator(".history-panel .match-row").first().click();
    const loadout = page.locator(".match-loadout");
    for (const name of ["Botas sintéticas", "Destello sintético", "Runa sintética"]) {
      const icon = loadout.locator(`img[alt="${name}"]`);
      await icon.scrollIntoViewIfNeeded();
      await expect.poll(() => icon.evaluate((image) => image.naturalWidth)).toBeGreaterThan(0);
    }
    await expect(loadout.locator("span.item-fallback[aria-label='Objeto 1002']")).toBeVisible();
    assert.deepEqual(external, []);
  } finally {
    await page.close();
  }
}

try {
  browser = await chromium.launch();
  const first = randomBytes(32).toString("hex");
  await withLocalService(directory, first, async (url) => {
    const headers = { "X-SoloQ-Desktop-Session": first };
    const request = (path, authorization = headers) => clientFetch(new URL(path, url), { headers: authorization });
    assert.equal((await request(`${prefix}/api/versions.json`, {})).status, 403);
    for (const path of ["/api/versions.json?x=1", "/realms/euw1.json", `/cdn/${version}/img/item/A.svg`]) {
      assert.equal((await request(prefix + path)).status, 404);
    }
    assert.equal(calls.length, 0);
    for (const id of [1003, 1004, 1005]) {
      assert.equal((await request(`${prefix}/cdn/${version}/img/item/${id}.png`, {
        ...headers,
        "X-Riot-Token": "synthetic",
      })).status, 503);
    }
    const imported = await clientFetch(new URL("api/import", url), {
      method: "POST",
      headers: { ...headers, Origin: url.origin, "Content-Type": "application/json" },
      body: JSON.stringify(fixture),
    });
    assert.equal(imported.status, 200);
    await imported.body?.cancel();
    await review(url, first);
  }, { fetchRiotAsset: upstream });

  const cache = new DatabaseSync(join(directory, "riot-assets.sqlite"));
  try {
    // Simula un índice caducado y expulsa recursos antiguos al insertar el último.
    cache.exec(`
      UPDATE assets SET saved_at = 0 WHERE path = '/api/versions.json';
      WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < 4096)
      INSERT INTO assets (path, bytes, size, saved_at)
      SELECT '/fixture/' || i, X'01', 1, 1 FROM n;
    `);
  } finally {
    cache.close();
  }
  const warm = randomBytes(32).toString("hex");
  await withLocalService(directory, warm, async (url) => {
    const response = await clientFetch(new URL(`${prefix}/cdn/${version}/img/item/1006.png`, url), {
      headers: { "X-SoloQ-Desktop-Session": warm },
    });
    assert.equal(response.status, 200);
    await response.body?.cancel();
  }, { fetchRiotAsset: upstream });

  offline = true;
  const reopened = randomBytes(32).toString("hex");
  await withLocalService(directory, reopened, (url) => review(url, reopened), { fetchRiotAsset: upstream });
  assert.equal(calls.filter((path) => path === `/cdn/${version}/img/item/1001.png`).length, 1);
  assert.equal(calls.filter((path) => path === "/api/versions.json").length, 2);
  console.log("Recursos de Riot: iconos en loopback, rutas y respuestas rechazadas, poda, reapertura sin red y alternativa de recurso ausente.");
} finally {
  await browser?.close();
  await rm(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
