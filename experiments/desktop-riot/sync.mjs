import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { withLocalService } from "../../desktop/local-service.mjs";
import { verifyCoachConsultation } from "../desktop-coach/consult.mjs";
import { syntheticDocument } from "../desktop-dashboard/worker.mjs";

const fixture = JSON.parse(await readFile(new URL("../../web/tests/fixtures/riot-parity.json", import.meta.url), "utf8"));
const mine = "EUW1_9000001";
const additional = "EUW1_9000042";
const key = ["RGAPI", "SYNTHETIC", "DESKTOP", "TEST"].join("-");
const session = "1".repeat(64);
const fixtureBody = await syntheticDocument([mine]);
const browserFetch = globalThis.fetch;
let mode = "expired";
const upstreamCalls = [];

async function upstream(request, init) {
  const { pathname, searchParams, hostname } = new URL(request.url);
  assert(hostname.endsWith(".api.riotgames.com"));
  assert.equal(request.headers.get("X-Riot-Token"), key);
  assert.equal(init.redirect, "error");
  assert.deepEqual([...request.headers.keys()].sort(), ["accept", "x-riot-token"]);
  upstreamCalls.push(pathname);
  if (mode === "expired") return Response.json({ status: {} }, { status: 403 });
  if (pathname.startsWith("/riot/account/v1/")) {
    return Response.json({ puuid: fixture.puuid, gameName: "Synthetic", tagLine: "TEST" });
  }
  if (pathname.endsWith("/ids")) {
    return Response.json(searchParams.get("start") === "0" ? [additional, mine] : []);
  }
  if (pathname.startsWith("/lol/league/v4/")) {
    return Response.json([{ queueType: "RANKED_SOLO_5x5", tier: "DIAMOND", rank: "II",
      leaguePoints: 0, wins: 9, losses: 4, puuid: fixture.puuid }]);
  }
  if (pathname.endsWith("/" + additional)) {
    if (mode === "limited")
      return Response.json({}, { status: 429, headers: { "Retry-After": "2" } });
    if (mode === "offline") throw new Error("Conexión sintética interrumpida");
    const detail = structuredClone(fixture.raw_match);
    detail.metadata.matchId = additional;
    return Response.json(detail);
  }
  if (pathname.endsWith("/" + additional + "/timeline")) {
    const timeline = structuredClone(fixture.raw_timeline);
    timeline.metadata.matchId = additional;
    return Response.json(timeline);
  }
  throw new Error("Recurso de Riot inesperado en el fixture");
}

const directory = await mkdtemp(join(tmpdir(), "soloq-desktop-riot-"));

async function local(visit, config) {
  return withLocalService(directory, session, (entry) => visit(async (path, body, status = 200) => {
    const response = await browserFetch(new URL("api/" + path, entry), {
      headers: {
        "X-SoloQ-Desktop-Session": session,
        ...(body && { Origin: entry.origin, "Content-Type": "application/json" }),
      },
      ...(body && { method: "POST", body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(10_000),
    });
    const text = await response.text();
    assert(!text.includes(key), "Una respuesta local contiene la credencial.");
    assert(!JSON.stringify([...response.headers]).includes(key));
    assert.equal(response.status, status, text.slice(0, 1000));
    return JSON.parse(text);
  }), config);
}

let id;
try {
  await local(async (api) => {
    await api("import", fixtureBody);
    assert.equal((await api("bootstrap")).settings.riot_key_configured, false);
    await api("settings/riot-check", {}, 503);
    assert.equal((await globalThis.fetch("https://euw1.api.riotgames.com/lol/league/v4/entries/by-puuid/test", {
      headers: { "X-Riot-Token": key },
    })).status, 503);
  }, { upstream });
  assert.equal(upstreamCalls.length, 0);
  await local(async (api) => {
    assert.equal((await api("bootstrap")).settings.riot_key_configured, true);
    await api("settings/riot-check", {}, 403);
    mode = "ready";
    await api("settings/riot-check", {});
    const started = await api("refresh", {});
    assert.equal(started.status, "pending");
    id = started.id;
    mode = "limited";
    const limited = await api(`refresh/${id}/step`, {});
    assert.equal(limited.status, "pending");
    assert.equal(limited.processed, 0);
    assert.equal(limited.retry_after_seconds, 2);
    const calls = upstreamCalls.length;
    await api(`refresh/${id}/step`, {});
    assert.equal(upstreamCalls.length, calls);
    await delay(2100);
    mode = "offline";
    const interrupted = await api(`refresh/${id}/step`, {});
    assert.equal(interrupted.status, "pending");
    assert.equal(interrupted.processed, 0);
    assert.deepEqual((await api("export")).matches.map(({ match_id }) => match_id), [mine]);
  }, { riotKey: key, upstream });
  await local(async (api) => {
    mode = "ready";
    assert.equal((await api(`refresh/${id}`)).processed, 0);
    const done = await api(`refresh/${id}/step`, {});
    assert.equal(done.status, "completed");
    assert.equal(done.added, 1);
    const exported = await api("export");
    assert.deepEqual(exported.matches.map(({ match_id }) => match_id).sort(), [mine, additional]);
    assert(exported.rank_history.length > 0);
    assert(upstreamCalls.some((path) => path.endsWith("/timeline")));
    assert.equal((await api(`refresh/${id}/step`, {})).added, 1);
    const rank = "https://euw1.api.riotgames.com/lol/league/v4/entries/by-puuid/test";
    const calls = upstreamCalls.length;
    for (const [url, method, token] of [
      ["https://example.invalid/", "GET", key],
      [rank.replace("https:", "http:"), "GET", key],
      [rank.replace(".com", ".com:8443"), "GET", key],
      [rank.replace("euw1", "unknown"), "GET", key],
      [rank.replace("/by-puuid", "/by-summoner"), "GET", key],
      [rank + "?extra=true", "GET", key],
      [rank, "POST", key],
      [rank, "GET", "forged"],
    ]) {
      assert.equal((await globalThis.fetch(url, {
        method, headers: { "X-Riot-Token": token },
      })).status, 503);
    }
    assert.equal(upstreamCalls.length, calls);
    const allowed = await globalThis.fetch(rank, {
      headers: { "X-Riot-Token": key, "X-Unrelated-Secret": "synthetic" },
    });
    assert.equal(allowed.status, 200);
    await allowed.body?.cancel();
  }, { riotKey: key, upstream });
  await verifyCoachConsultation(directory, session, additional, { riotKey: key, upstream });
  assert(!(await readFile(join(directory, "profile.sqlite"))).includes(Buffer.from(key)));
  console.log("Riot sintético: clave rechazada, 429, corte, reapertura, progreso confirmado, rango y exportación sin credenciales.");
} finally {
  await rm(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
