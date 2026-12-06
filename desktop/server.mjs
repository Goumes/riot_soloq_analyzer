import assert from "node:assert/strict";
import { once } from "node:events";
import { desktopDevConfig, web, withOptimizedWorker } from "./worker.mjs";

const disconnected = once(process, "disconnect");

async function serveUntilDisconnected(url) {
  if (!process.connected) return;
  process.send(url.href);
  await disconnected;
}

async function runDevServer(envDir, cacheDir) {
  process.env.SOLOQ_DESKTOP_DEV_CONFIG = await desktopDevConfig(envDir);
  const { createServer } =
    await import("../web/node_modules/vite/dist/node/index.js");
  const server = await createServer({
    root: web,
    envDir,
    cacheDir,
    server: {
      host: "127.0.0.1",
      port: 5181,
      strictPort: true,
      cors: false,
      fs: {
        deny: [
          ".env",
          ".env.*",
          ".dev.vars",
          ".dev.vars.*",
          "*.{crt,pem,key,p12,pfx,db,db-*,sqlite,sqlite-*,sqlite3,sqlite3-*,dump}",
          "{auth,auth.*,credentials,credentials.*,service-account*}.json",
          "**/.git/**",
          "**/{.wrangler,.runtime,.data,private,secrets,backups,exports,replays,recordings}/**",
        ],
      },
    },
  });
  try {
    await server.listen();
    const { address, port } = server.httpServer.address();
    assert.equal(address, "127.0.0.1");
    await serveUntilDisconnected(new URL(`http://${address}:${port}/`));
  } finally {
    await server.close();
  }
}

const [command, envDir, cacheDir] = process.argv.slice(2);
if (command === "dev") {
  await runDevServer(envDir, cacheDir);
} else if (command === "preview") {
  await withOptimizedWorker(serveUntilDisconnected);
} else if (command === "candidate") {
  const { withLocalService } = await import("./local-service.mjs");
  const session = process.env.SOLOQ_DESKTOP_SESSION;
  await withLocalService(envDir, session, serveUntilDisconnected);
} else {
  throw new Error(`Modo del Worker de escritorio desconocido: ${command}.`);
}
