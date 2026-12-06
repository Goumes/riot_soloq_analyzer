import { once } from "node:events";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { registerHooks } from "node:module";
import { extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { env } from "./local-bindings.mjs";
import { prepareSchema } from "./persistent-schema.mjs";
import { openSQLite } from "./sqlite.mjs";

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

export async function withLocalService(directory, session, visit, { startCoach } = {}) {
  if (!/^[0-9a-f]{64}$/.test(session ?? "")) {
    throw new Error("Falta la credencial efímera del servicio local.");
  }
  const db = openSQLite(join(directory, "profile.sqlite"));
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "cloudflare:workers") return { url: bindings, shortCircuit: true };
      return next(specifier, context);
    },
  });
  const originalFetch = globalThis.fetch;
  let coach;
  globalThis.fetch = async (input, init) => {
    const request = new Request(input, init);
    if (
      coach &&
      new URL(request.url).origin === new URL(coach.url).origin &&
      request.headers.get("Authorization") === `Bearer ${coach.token}`
    ) return originalFetch(request, { redirect: "error" });
    return new Response(null, { status: 503 });
  };
  let server;
  try {
    env.DB = db;
    env.SOLOQ_DESKTOP_SESSION = session;
    env.SOLOQ_DESKTOP_PERSISTENT = "1";
    env.ASSETS = { fetch: asset };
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
        const request = new Request(new URL(incoming.url, origin), {
          method,
          headers,
          ...(!["GET", "HEAD"].includes(method) && { body: requestBody(incoming), duplex: "half" }),
        });
        const response = await worker.fetch(request, env);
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
    coach = await startCoach?.(app);
    if (coach) {
      env.SOLOQ_COACH_APP_URL = app.href;
      env.SOLOQ_COACH_BRIDGE_URL = coach.url;
      env.SOLOQ_COACH_BRIDGE_TOKEN = coach.token;
    }
    return await visit(app, db);
  } finally {
    try {
      await coach?.close();
    } finally {
      if (server?.listening) await new Promise((done) => {
        server.close(done);
        server.closeAllConnections();
      });
      delete env.SOLOQ_COACH_APP_URL;
      delete env.SOLOQ_COACH_BRIDGE_URL;
      delete env.SOLOQ_COACH_BRIDGE_TOKEN;
      delete env.DB;
      delete env.SOLOQ_DESKTOP_SESSION;
      delete env.SOLOQ_DESKTOP_PERSISTENT;
      delete env.ASSETS;
      hooks.deregister();
      globalThis.fetch = originalFetch;
      db.close();
    }
  }
}
