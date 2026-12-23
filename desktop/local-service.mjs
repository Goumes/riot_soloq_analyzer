import { once } from "node:events";
import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { registerHooks } from "node:module";
import { extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { env } from "./local-bindings.mjs";
import { prepareSchema } from "./persistent-schema.mjs";
import { prepareRiotAssets, riotAssetPrefix } from "./riot-assets.mjs";
import { isRiotCredential } from "./riot-credential.mjs";
import { openSQLite } from "./sqlite.mjs";
import { prepareBackupStaging } from "./backup-staging.mjs";

const bindings = new URL("./local-bindings.mjs", import.meta.url).href;
const assets = fileURLToPath(new URL("../web/dist/client/", import.meta.url));
const types = {
  ".css": "text/css",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};

async function asset(request) {
  const route = decodeURIComponent(new URL(request.url).pathname);
  if (!["GET", "HEAD"].includes(request.method)) return new Response(null, { status: 405 });
  const root = resolve(assets);
  const file = resolve(root, "." + (route === "/" ? "/index.html" : route));
  const name = relative(root, file);
  if (name.startsWith(".." + sep) || name === ".." || !name || resolve(root, name) !== file)
    return new Response(null, { status: 404 });
  const metadata = await stat(file).catch(() => undefined);
  if (!metadata?.isFile()) return new Response(null, { status: 404 });
  if (request.method === "GET" && extname(file) === ".html") {
    const document = (await readFile(file, "utf8")).replace(
      "</head>",
      `<meta name="soloq-riot-assets" content="${riotAssetPrefix}"></head>`,
    );
    return new Response(document, { headers: { "Content-Type": types[".html"] } });
  }
  return new Response(request.method === "HEAD" ? null : Readable.toWeb(createReadStream(file)), {
    headers: {
      "Content-Type": types[extname(file)] ?? "application/octet-stream",
      "Content-Length": String(metadata.size),
    },
  });
}

function requestBody(incoming) {
  const stream = incoming.iterator({ destroyOnReturn: false });
  return new ReadableStream({
    async pull(controller) {
      const { done, value } = await stream.next();
      if (done) controller.close();
      else controller.enqueue(value);
    },
    cancel() {
      // Allow the API to send its 413 before the HTTP connection closes.
      void stream.return().catch(() => undefined);
    },
  });
}

const platformHost = /^(?:euw1|eun1|tr1|ru|na1|br1|la1|la2|kr|jp1|oc1|ph2|sg2|th2|tw2|vn2)\.api\.riotgames\.com$/;
const regionalHost = /^(?:americas|asia|europe|sea)\.api\.riotgames\.com$/;

function riotRoute(url) {
  const { hostname, pathname, search, searchParams } = url;
  if (platformHost.test(hostname))
    return !search && /^\/lol\/league\/v4\/entries\/by-puuid\/[\w-]+$/.test(pathname);
  if (!regionalHost.test(hostname)) return false;
  if (/^\/lol\/match\/v5\/matches\/by-puuid\/[\w-]+\/ids$/.test(pathname)) {
    return searchParams.size === 3 && searchParams.get("queue") === "420" &&
      /^\d{1,3}$/.test(searchParams.get("start") ?? "") &&
      /^(?:[1-9]\d?|100)$/.test(searchParams.get("count") ?? "");
  }
  return !search && (
    /^\/riot\/account\/v1\/accounts\/by-riot-id\/[^/]+\/[^/]+$/.test(pathname) ||
    /^\/lol\/match\/v5\/matches\/[A-Z0-9]+_\d+(?:\/timeline)?$/.test(pathname)
  );
}

function riotTransport(riotKey, upstream) {
  return async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const isRiot =
      riotKey &&
      request.method === "GET" &&
      url.protocol === "https:" &&
      !url.port &&
      !url.hash &&
      riotRoute(url) &&
      request.headers.get("X-Riot-Token") === riotKey;
    if (!isRiot) return new Response(null, { status: 503 });
    return upstream(new Request(url, {
      headers: { "X-Riot-Token": riotKey, Accept: "application/json" },
      signal: request.signal,
    }), { redirect: "error" });
  };
}

export async function withLocalService(directory, session, visit, {
  riotKey,
  riotSync,
  startCoach,
  checkReplay,
  settings,
  // Supplied only by the host. No configuration flag can enable playback.
  replay,
  fetchRiotAsset = globalThis.fetch,
  upstream = globalThis.fetch,
} = {}) {
  if (!/^[0-9a-f]{64}$/.test(session ?? "")) {
    throw new Error("Falta la credencial efímera del servicio local.");
  }
  if (riotKey !== undefined && !isRiotCredential(riotKey))
    throw new Error("La credencial de Riot no tiene el formato esperado.");
  const db = openSQLite(join(directory, "profile.sqlite"));
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "cloudflare:workers") return { url: bindings, shortCircuit: true };
      return next(specifier, context);
    },
  });
  const originalFetch = globalThis.fetch;
  const fetchRiot = riotTransport(riotKey, upstream);
  const coachStartup = new AbortController();
  let coach;
  globalThis.fetch = async (input, init) => {
    const request = new Request(input, init);
    if (
      coach &&
      new URL(request.url).origin === new URL(coach.url).origin &&
      request.headers.get("Authorization") === `Bearer ${coach.token}`
    ) {
      const headers = new Headers({ Authorization: `Bearer ${coach.token}` });
      const contentType = request.headers.get("Content-Type");
      if (contentType) headers.set("Content-Type", contentType);
      return originalFetch(new Request(request, { headers }), { redirect: "error" });
    }
    return fetchRiot(request);
  };
  let server;
  let riotAssets;
  try {
    env.DB = db;
    if (settings) {
      await settings.reset();
      env.SOLOQ_REPLAY_SETTINGS = settings;
    }
    if (checkReplay) env.SOLOQ_REPLAY_CHECK = (signal, target) =>
      checkReplay(AbortSignal.any([signal, coachStartup.signal]), target);
    if (replay) env.SOLOQ_REPLAY = replay;
    if (riotKey) env.RIOT_API_KEY = riotKey;
    if (riotSync) env.SOLOQ_RIOT_SYNC = riotSync;
    env.SOLOQ_DESKTOP_SESSION = session;
    env.SOLOQ_DESKTOP_PERSISTENT = "1";
    env.SOLOQ_LOCAL_BACKUP = {
      ...await prepareBackupStaging(directory),
      transaction: (...args) => db.transaction(...args),
    };
    riotAssets = prepareRiotAssets(directory, fetchRiotAsset);
    env.ASSETS = {
      fetch: (request) => new URL(request.url).pathname.startsWith(`${riotAssetPrefix}/`)
        ? riotAssets.fetch(request)
        : asset(request),
    };
    const { default: worker } = await import("../web/dist/server/index.js");
    await prepareSchema(db);
    server = createServer(async (incoming, outgoing) => {
      try {
        const { port } = server.address();
        const origin = `http://127.0.0.1:${port}`;
        if (!incoming.url?.startsWith("/") || new URL(incoming.url, origin).origin !== origin ||
            incoming.headers.host !== `127.0.0.1:${port}`) {
          outgoing.writeHead(400).end();
          return;
        }
        const headers = new Headers();
        for (const [name, value] of Object.entries(incoming.headers)) {
          for (const item of [value].flat()) if (item !== undefined) headers.append(name, item);
        }
        const method = incoming.method;
        const controller = new AbortController();
        outgoing.once("close", () => {
          if (!outgoing.writableFinished) controller.abort();
        });
        const request = new Request(new URL(incoming.url, origin), {
          signal: controller.signal,
          method,
          headers,
          ...(!["GET", "HEAD"].includes(method) && { body: requestBody(incoming), duplex: "half" }),
        });
        const response = await worker.fetch(request, env);
        // A reload can cancel the outgoing page's keepalive before it arrives.
        // Only a successful authenticated top-level navigation ends its lease.
        if (settings && response.ok && method === "GET" &&
            headers.get("sec-fetch-dest") === "document" &&
            ["/", "/index.html"].includes(new URL(request.url).pathname))
          await settings.reset();
        if (!incoming.complete) outgoing.setHeader("Connection", "close");
        outgoing.writeHead(response.status, Object.fromEntries(response.headers));
        if (response.body) await pipeline(Readable.fromWeb(response.body), outgoing);
        else outgoing.end();
      } catch (error) {
        if (outgoing.headersSent) outgoing.destroy(error);
        else outgoing.writeHead(500).end();
      }
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const app = new URL(`http://127.0.0.1:${server.address().port}/`);
    if (startCoach) {
      env.SOLOQ_COACH_READY = Promise.resolve()
        .then(() => startCoach(app, { signal: coachStartup.signal }))
        .then((provider) => {
          coach = provider;
          if (!coach || coachStartup.signal.aborted) return;
          env.SOLOQ_COACH_APP_URL = app.href;
          env.SOLOQ_COACH_BRIDGE_URL = coach.url;
          env.SOLOQ_COACH_BRIDGE_TOKEN = coach.token;
        })
        .catch(() => {
          if (!coachStartup.signal.aborted) console.warn("El Coach local todavía no está disponible.");
        });
    }
    return await visit(app, db);
  } finally {
    try {
      delete env.SOLOQ_REPLAY;
      replay?.reset();
      delete env.SOLOQ_REPLAY_SETTINGS;
      coachStartup.abort();
      await settings?.close();
      await env.SOLOQ_COACH_READY;
      await coach?.close();
    } finally {
      riotAssets?.close();
      if (server?.listening) await new Promise((done) => {
        server.close(done);
        server.closeAllConnections();
      });
      delete env.SOLOQ_COACH_APP_URL;
      delete env.SOLOQ_COACH_BRIDGE_URL;
      delete env.SOLOQ_COACH_BRIDGE_TOKEN;
      delete env.SOLOQ_COACH_READY;
      delete env.SOLOQ_REPLAY_CHECK;
      delete env.DB;
      delete env.RIOT_API_KEY;
      delete env.SOLOQ_RIOT_SYNC;
      delete env.SOLOQ_LOCAL_BACKUP;
      delete env.SOLOQ_DESKTOP_SESSION;
      delete env.SOLOQ_DESKTOP_PERSISTENT;
      delete env.ASSETS;
      hooks.deregister();
      globalThis.fetch = originalFetch;
      db.close();
    }
  }
}
