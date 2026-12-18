import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, lstatSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

import baseline from "./quality-baseline.json" with { type: "json" };
const [mode, base, sha = "HEAD"] = process.argv.slice(2);
const git = (...args) =>
  execFileSync("git", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 32 * 1024 * 1024,
  });
const list = (...args) =>
  git(...args)
    .split("\0")
    .filter(Boolean);
const local = mode === "local";
if (
  !["local", "ci", "deps", "format"].includes(mode) ||
  !(/^[a-f0-9]{40}$/.test(sha) || sha === "HEAD")
)
  throw Error("Usa local|ci BASE [SHA]");
const head = git("rev-parse", "--verify", sha + "^{commit}").trim();
let known = /^[0-9a-f]{40}$/.test(base);
if (known)
  try {
    git("merge-base", "--is-ancestor", base, head);
  } catch {
    known = false;
  }
const diff = (...args) =>
  list("diff", "--name-only", "--no-renames", "-z", ...args, "--");
const files = new Set(known ? diff(base, head) : list("ls-files", "-z"));
if (local && sha === "HEAD") {
  for (const path of [
    ...diff("--cached", head),
    ...diff(),
    ...list("ls-files", "--others", "--exclude-standard", "-z"),
  ])
    files.add(path);
}
if (local) {
  const selector = fileURLToPath(
    new URL("./ci-product-changed.sh", import.meta.url),
  );
  const plan = execFileSync(
    "bash",
    [selector, known ? base : "", local && sha === "HEAD" ? "worktree" : head],
    { encoding: "utf8" },
  );
  console.log(
    "Base",
    known ? base : "desconocida",
    "· candidato",
    head,
    local && sha === "HEAD" ? "más índice y árbol" : "",
  );
  console.log(
    "Siempre · specs, soloq-ci ·",
    files.size,
    "entradas",
    JSON.stringify([...files].slice(0, 12)),
  );
  for (const line of plan.trim().split("\n")) {
    const [name, value] = line.split("=");
    console.log(
      name,
      value === "true" ? "requerido" : "omitido sin entradas aplicables",
    );
  }
  if (local)
    console.log(
      "Plan local · checks remotos e integración pendientes",
      process.platform === "win32" ? "" : "· Windows requiere otro entorno",
    );
}
const format = [...files].filter((p) =>
  /^web\/(app|components\/soloq|lib\/(domain|server|client)|db|tests)\/.*\.(tsx?|jsx?|mjs|css|json|md)$/s.test(
    p,
  ),
);
const deps = [...files].filter((p) =>
  /(^|\/)(package(-lock)?\.json|Cargo\.(toml|lock)|pyproject\.toml|requirements[^/]*\.txt)$/.test(
    p,
  ),
);
console.log(
  "Formato",
  format.length,
  "· dependencias y licencias",
  deps.length,
);
if (local && sha !== "HEAD") process.exit(0);
const hash = (input) =>
  createHash("sha256").update(readFileSync(input)).digest("hex");
function legacy(path) {
  if (
    !known &&
    baseline.some(([digest, name]) => path === name && hash(path) === digest)
  ) {
    console.log("Huella histórica sin cambios", path);
    return true;
  }
  return false;
}
if (head !== git("rev-parse", "HEAD").trim())
  throw Error("Comprueba la revisión en su propio checkout");
if (!local && mode !== "deps" && format.length) {
  const paths = format.filter(
    (p) => existsSync(p) && lstatSync(p).isFile() && !legacy(p),
  );
  if (paths.length)
    execFileSync(
      process.execPath,
      ["web/node_modules/prettier/bin/prettier.cjs", "--check", "--", ...paths],
      { stdio: "inherit" },
    );
}
function previous(path) {
  if (!known || !git("ls-tree", base, "--", path)) return {};
  return JSON.parse(git("show", base + ":" + path));
}
function exception(input, reason) {
  const digest = hash(input);
  const path = "docs/dependency-reviews/" + digest + ".md";
  if (!existsSync(path) || !readFileSync(path, "utf8").includes(input)) {
    const msg = input + " · " + reason + " · falta revisión " + path;
    if (local) console.log(msg);
    else throw Error(msg);
  }
}
if (mode === "format") process.exit(0);
const reviewed = new Set();
for (const path of deps) {
  if (!existsSync(path)) {
    if (path.endsWith("lock.json") || path.endsWith("Cargo.lock")) {
      const manifest = path
        .replace("package-lock.json", "package.json")
        .replace("Cargo.lock", "Cargo.toml");
      if (existsSync(manifest)) throw Error("Falta " + path);
    }
    continue;
  }
  if (!path.endsWith(".json")) {
    if (!legacy(path))
      exception(path, "verificar dependencias y licencias del ecosistema");
    continue;
  }
  const lockPath = path.replace(/package\.json$/, "package-lock.json");
  if (!existsSync(lockPath)) {
    exception(path, "sin lockfile");
    continue;
  }
  if (reviewed.has(lockPath)) continue;
  reviewed.add(lockPath);
  const packages = JSON.parse(readFileSync(lockPath)).packages;
  const manifest = JSON.parse(
    readFileSync(lockPath.replace("-lock.json", ".json")),
  );
  for (const field of [
    "dependencies",
    "devDependencies",
    "optionalDependencies",
    "peerDependencies",
  ]) {
    if (!isDeepStrictEqual(packages[""][field], manifest[field]))
      throw Error("Actualizar " + lockPath + " · " + field);
  }
  const old = previous(lockPath).packages ?? {};
  for (const [name, pkg] of Object.entries(packages)) {
    if (!name || isDeepStrictEqual(pkg, old[name])) continue;
    console.log(name, pkg.version, pkg.license);
    if (
      !pkg.license?.trim() ||
      /^(UNKNOWN|UNLICENSED|SEE LICENSE|NOASSERTION)/i.test(pkg.license)
    )
      exception(lockPath, "licencia pendiente " + name);
  }
}
