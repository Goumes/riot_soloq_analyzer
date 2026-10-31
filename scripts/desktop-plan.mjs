import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pythonExecutable, codexExecutable } from "./node-runtime.mjs";

export function fingerprints(
  root,
  { platform = process.platform, arch = process.arch } = {},
) {
  const dependencies = createHash("sha256");
  dependencies.update(
    JSON.stringify({
      platform,
      arch,
      node: process.versions.node.split(".")[0],
    }),
  );
  for (const file of [
    "package-lock.json",
    "web/package-lock.json",
    "pyproject.toml",
  ])
    dependencies.update(file).update(readFileSync(join(root, file)));
  const source = createHash("sha256");
  source.update(dependencies.copy().digest("hex"));
  const visit = (directory) => {
    if (!existsSync(join(root, directory))) return;
    for (const entry of readdirSync(join(root, directory), {
      withFileTypes: true,
    }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (
        entry.name.startsWith(".") ||
        ["node_modules", "__pycache__", "downloads"].includes(entry.name) ||
        entry.isSymbolicLink()
      )
        continue;
      const file = join(directory, entry.name);
      if (entry.isDirectory()) visit(file);
      else if (
        /\.(?:[cm]?js|tsx?|py|css|jsonc?|sql|svg|woff2?|md)$/.test(entry.name)
      )
        source.update(file).update(readFileSync(join(root, file)));
    }
  };
  for (const directory of [
    "scripts",
    "coach_bridge",
    "league_client",
    "web/app",
    "web/components",
    "web/lib",
    "web/db",
    "web/drizzle",
    "web/worker",
    "web/scripts",
    "web/public",
  ])
    visit(directory);
  for (const file of [
    "package.json",
    "web/package.json",
    "web/vite.config.ts",
    "web/wrangler.jsonc",
    "web/tsconfig.json",
  ])
    if (existsSync(join(root, file)))
      source.update(file).update(readFileSync(join(root, file)));
  return {
    dependencies: dependencies.digest("hex"),
    source: source.digest("hex"),
  };
}
export function preparationPlan(
  root,
  saved,
  current,
  platform = process.platform,
) {
  let codex = false;
  try {
    codex = existsSync(
      codexExecutable(root, { platform, override: undefined }),
    );
  } catch {
    /* setup required */
  }
  if (
    saved?.dependencies !== current.dependencies ||
    !existsSync(pythonExecutable(root, platform)) ||
    !existsSync(join(root, "web/node_modules/wrangler/bin/wrangler.js")) ||
    !codex
  )
    return ["setup"];
  if (
    saved.source !== current.source ||
    !existsSync(join(root, "web/dist/server/wrangler.json"))
  )
    return ["build"];
  return [];
}
