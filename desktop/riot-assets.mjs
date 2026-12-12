import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

export const riotAssetPrefix = "/riot-assets";

const host = "https://ddragon.leagueoflegends.com";
const versions = "/api/versions.json";
const catalogRoute = /^\/cdn\/\d{1,3}\.\d{1,3}\.\d{1,3}\/data\/es_ES\/(?:item|summoner|runesReforged)\.json$/;
const pngRoute = /^\/cdn\/(?:\d{1,3}\.\d{1,3}\.\d{1,3}\/img\/(?:item|spell|profileicon|champion)\/[\w-]{1,100}|img\/perk-images\/(?:[\w-]{1,64}\/){0,4}[\w-]{1,100})\.png$/;
const splashRoute = /^\/cdn\/img\/champion\/splash\/[A-Za-z0-9]+_0\.jpg$/;
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const maxBody = 2 * 1024 * 1024;
const maxCache = 96 * 1024 * 1024;
const day = 86_400_000;

function resourceType(path) {
  if (path === versions || catalogRoute.test(path)) return "application/json";
  if (pngRoute.test(path)) return "image/png";
  if (splashRoute.test(path)) return "image/jpeg";
}

async function download(path, type, fetchAsset, signal) {
  const maxBytes = path === versions ? 64 * 1024 : maxBody;
  const response = await fetchAsset(new URL(path, host), {
    headers: { Accept: type },
    redirect: "error",
    signal: AbortSignal.any([signal, AbortSignal.timeout(4500)]),
  });
  const received = response.headers.get("Content-Type")?.split(";", 1)[0].toLowerCase();
  if (response.status !== 200 || received !== type || Number(response.headers.get("Content-Length")) > maxBytes) {
    await response.body?.cancel();
    return null;
  }
  if (!response.body) return null;
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = Buffer.concat(chunks, size);
  if (type === "image/png" && !bytes.subarray(0, pngSignature.length).equals(pngSignature)) return null;
  if (type === "image/jpeg" && (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255)) return null;
  if (type === "application/json") {
    const data = JSON.parse(bytes.toString("utf8"));
    if (!data || typeof data !== "object") return null;
    if (path === versions && (!Array.isArray(data) ||
        !data.some((version) => typeof version === "string" && /^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(version)))) return null;
    if (path.endsWith("/runesReforged.json") && !Array.isArray(data)) return null;
    if (path !== versions && !path.endsWith("/runesReforged.json") &&
        (!data.data || typeof data.data !== "object" || Array.isArray(data.data))) return null;
  }
  return bytes;
}

function openCache(directory) {
  const db = new DatabaseSync(join(directory, "riot-assets.sqlite"));
  try {
    db.exec(`
      PRAGMA auto_vacuum = FULL;
      CREATE TABLE IF NOT EXISTS assets (
        path TEXT PRIMARY KEY,
        bytes BLOB NOT NULL,
        size INTEGER NOT NULL,
        saved_at INTEGER NOT NULL
      ) STRICT;
    `);
    const get = db.prepare("SELECT bytes, saved_at FROM assets WHERE path = ?");
    const put = db.prepare(`
      INSERT INTO assets (path, bytes, size, saved_at) VALUES (?, ?, ?, ?)
      ON CONFLICT(path) DO UPDATE SET bytes = excluded.bytes, size = excluded.size, saved_at = excluded.saved_at
    `);
    const prune = db.prepare(`
      DELETE FROM assets WHERE path IN (
        SELECT path FROM (
          SELECT path, SUM(size) OVER retention AS bytes,
                 ROW_NUMBER() OVER retention AS entries
          FROM assets
          WINDOW retention AS (ORDER BY
            (path = '/api/versions.json') DESC,
            (path LIKE '%/data/es_ES/%') DESC,
            saved_at DESC, rowid DESC
          )
        ) WHERE bytes > ? OR entries > 4096
      )
    `);
    return {
      get: (path) => get.get(path),
      store(path, bytes) {
        db.exec("BEGIN");
        try {
          put.run(path, bytes, bytes.length, Date.now());
          prune.run(maxCache);
          db.exec("COMMIT");
        } catch (error) {
          db.exec("ROLLBACK");
          throw error;
        }
      },
      close: () => db.close(),
    };
  } catch (error) {
    db.close();
    throw error;
  }
}

export function prepareRiotAssets(directory, fetchAsset) {
  const waiting = new Map();
  const shutdown = new AbortController();
  let cache;
  try {
    cache = openCache(directory);
  } catch {
    console.warn("La caché de recursos de Riot no está disponible.");
  }
  return {
    async fetch(request) {
      const url = new URL(request.url);
      const path = url.pathname.slice(riotAssetPrefix.length);
      const type = !url.search && resourceType(path);
      if (!type) return new Response(null, { status: 404 });
      if (request.method !== "GET") return new Response(null, { status: 405 });
      let cached;
      try {
        cached = cache?.get(path);
      } catch {
        // La descarga y los datos del perfil siguen disponibles si falla la caché.
      }
      let bytes = cached?.bytes;
      if (!bytes || (path === versions && Date.now() >= cached.saved_at + day)) {
        let pending = waiting.get(path);
        if (!pending && waiting.size < 24) {
          pending = download(path, type, fetchAsset, shutdown.signal)
            .then((fresh) => {
              if (fresh) {
                try {
                  cache?.store(path, fresh);
                } catch {
                  // El recurso válido se puede mostrar aunque no se pueda guardar.
                }
              }
              return fresh;
            })
            .catch(() => null)
            .finally(() => waiting.delete(path));
          waiting.set(path, pending);
        }
        bytes = (await pending) ?? bytes;
      }
      if (!bytes) return new Response(null, { status: 503 });
      return new Response(bytes, {
        headers: {
          "Content-Type": type,
          "Cache-Control": path === versions ? "private, max-age=300" : "private, max-age=86400",
          "X-Content-Type-Options": "nosniff",
        },
      });
    },
    close() {
      shutdown.abort();
      cache?.close();
      cache = undefined;
    },
  };
}
