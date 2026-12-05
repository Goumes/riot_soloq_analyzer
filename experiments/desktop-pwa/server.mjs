import { createHash } from "node:crypto";
import { once } from "node:events";
import { readFile, readdir } from "node:fs/promises";
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";

const dist = new URL("../../web/dist/rank-preview/", import.meta.url);

const contentTypes = {
  css: "text/css",
  html: "text/html",
  js: "text/javascript",
  svg: "image/svg+xml",
  webmanifest: "application/manifest+json",
  webp: "image/webp",
};

async function productionAssets() {
  const bundle = (await readdir(new URL("assets/", dist))).filter((name) =>
    /\.(css|js)$/.test(name),
  );
  const emblems = (await readdir(new URL("riot/ranks/", dist))).filter((name) =>
    /^[a-z]+\.webp$/.test(name),
  );
  const paths = [
    "favicon.svg",
    ...bundle.map((name) => `assets/${name}`),
    ...emblems.map((name) => `riot/ranks/${name}`),
  ].sort();
  const assets = new Map(
    await Promise.all(
      paths.map(async (path) => [
        `/${path}`,
        await readFile(new URL(path, dist)),
      ]),
    ),
  );
  const html = await readFile(new URL("index.html", dist), "utf8");
  assets.set(
    "/",
    html.replace(
      "</head>",
      '<link rel="manifest" href="/manifest.webmanifest" />\n' +
        '<script src="/register-sw.js" defer></script>\n</head>',
    ),
  );

  const icons = [192, 512].map((size) => {
    const src = `/icon-${size}.svg`;
    const svg = assets
      .get("/favicon.svg")
      .toString("utf8")
      .replace('width="24" height="24"', `width="${size}" height="${size}"`);
    assets.set(src, svg);
    return { src, sizes: `${size}x${size}`, type: "image/svg+xml" };
  });
  assets.set(
    "/manifest.webmanifest",
    JSON.stringify({
      id: "/",
      name: "SoloQ Lab · Piloto PWA",
      short_name: "SoloQ Lab",
      start_url: "/",
      scope: "/",
      display: "standalone",
      icons,
    }),
  );
  assets.set("/register-sw.js", 'navigator.serviceWorker.register("/sw.js");');
  return assets;
}

export async function serveRankPwa(
  port = 0,
  { fixtureRelease, missingAsset } = {},
) {
  const assets = await productionAssets();
  if (fixtureRelease !== undefined) {
    if (!Number.isSafeInteger(fixtureRelease))
      throw new TypeError("Invalid fixture release");
    assets.set(
      "/",
      assets
        .get("/")
        .replace(
          "</head>",
          `<meta name="rank-fixture-release" content="${fixtureRelease}" />\n</head>`,
        ),
    );
  }
  const fingerprint = createHash("sha256");
  for (const [path, content] of assets)
    fingerprint.update(path).update(content);
  const cachePayloadSha256 = fingerprint.digest("hex");
  const scope = `soloq-rank-preview-${cachePayloadSha256.slice(0, 12)}`;
  const precache = [...assets.keys()];
  const worker = await readFile(new URL("sw.js", import.meta.url), "utf8");
  assets.set(
    "/sw.js",
    `const cacheName = ${JSON.stringify(scope)};\nconst paths = new Set(${JSON.stringify(precache)});\n${worker}`,
  );

  const server = createServer((request, response) => {
    const body =
      request.method === "GET" &&
      request.url !== missingAsset &&
      assets.get(request.url);
    if (!body) {
      response.writeHead(404).end();
      return;
    }
    const extension =
      request.url === "/" ? "html" : request.url.split(".").at(-1);
    response
      .writeHead(200, {
        "Content-Type": contentTypes[extension],
        "Cache-Control": "no-store",
        "Content-Security-Policy":
          "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
        "X-Content-Type-Options": "nosniff",
      })
      .end(body);
  });
  await once(server.listen(port, "127.0.0.1"), "listening");
  return {
    url: `http://127.0.0.1:${server.address().port}/`,
    precache,
    cachePayloadSha256,
    close: () =>
      new Promise((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      ),
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const server = await serveRankPwa(5177);
  console.log(server.url);
}
