const { existsSync } = require("node:fs");
const { join } = require("node:path");
const { createRequire } = require("node:module");
const { listPackage } = require("@electron/asar");

module.exports = async ({ appOutDir }) => {
  const resources = join(appOutDir, "resources");
  const required = [
    "native/node/node.exe",
    "native/codex/codex.exe",
    "native/soloq-runtime/soloq-runtime.exe",
    "native/soloq-runtime/_internal/python312.dll",
    "web/dist/server/index.js",
    "web/scripts/migrate.mjs",
    "web/node_modules/wrangler/bin/wrangler.js",
    "web/node_modules/wrangler/wrangler-dist/cli.js",
    "web/node_modules/@cloudflare/workerd-windows-64/bin/workerd.exe",
    "web/node_modules/@cloudflare/workerd-windows-64/bin/vcruntime140.dll",
    "web/node_modules/@esbuild/win32-x64/esbuild.exe",
  ];
  for (const name of required) {
    if (!existsSync(join(resources, name)))
      throw new Error(
        `El instalador no contiene un componente necesario: ${name}`,
      );
  }
  const resolve = createRequire(join(resources, "web/package.json")).resolve;
  for (const name of ["miniflare", "workerd", "esbuild"]) resolve(name);
  const files = listPackage(join(resources, "app.asar")).map((name) =>
    name.replace(/\\/g, "/"),
  );
  for (const name of [
    "/bootstrap.cjs",
    "/main.mjs",
    "/preload.cjs",
    "/services.mjs",
  ])
    if (!files.includes(name))
      throw new Error(`Falta la entrada de escritorio: ${name}`);
  console.log(
    "Contenido del instalador verificado: escritorio, Node, Python, Codex y servidor completos.",
  );
};
