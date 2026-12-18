import { isDeepStrictEqual } from "node:util";
import { spawnSync } from "node:child_process";
import {
  accessSync,
  constants,
  existsSync,
  readFileSync,
  readdirSync,
} from "node:fs";
import { pythonExecutable } from "./node-runtime.mjs";

const [surface = "plan", flag, ...extra] = process.argv.slice(2);
if (
  !["plan", "web", "bridge", "windows"].includes(surface) ||
  (flag && flag !== "--apply") ||
  extra.length
)
  throw Error(
    "Uso: node scripts/prepare.mjs plan|web|bridge|windows [--apply]",
  );
const apply = flag === "--apply";
const windows = process.platform === "win32";
function probe(file, ...args) {
  const result = spawnSync(file, args, { encoding: "utf8", timeout: 30000 });
  return result.status === 0 ? result.stdout.trim() : null;
}
function npm(...args) {
  const result = spawnSync(
    process.execPath,
    [process.env.npm_execpath, ...args],
    { stdio: "inherit" },
  );
  if (result.status !== 0) process.exit(1);
}
function need(label, check, fix) {
  let ready = check();
  if (!ready && apply && fix) {
    fix();
    ready = check();
  }
  console.log(ready ? "OK" : "Pendiente", label);
  if (!ready) process.exitCode = 1;
}
const json = (path) => JSON.parse(readFileSync(path, "utf8"));
function installed(dir) {
  if (!existsSync(dir + "node_modules/.package-lock.json")) return false;
  const manifest = json(dir + "package.json");
  const lock = json(dir + "package-lock.json").packages;
  const local = json(dir + "node_modules/.package-lock.json").packages;
  for (const group of ["dependencies", "devDependencies"]) {
    if (!isDeepStrictEqual(manifest[group], lock[""][group])) return false;
    for (const name of Object.keys(manifest[group] ?? {})) {
      const path = "node_modules/" + name;
      if (
        !existsSync(dir + path + "/package.json") ||
        json(dir + path + "/package.json").version !== lock[path]?.version
      )
        return false;
    }
  }
  return Object.entries(lock).every(
    ([key, p]) =>
      !key ||
      (p.optional && !local[key]) ||
      (local[key]?.version === p.version &&
        local[key]?.integrity === p.integrity),
  );
}
const [major, minor] = process.versions.node.split(".").map(Number);
need("Node >=22.20", () => major > 22 || (major === 22 && minor >= 20));
need(
  "npm ci (raíz)",
  () => installed("") && existsSync("node_modules/.bin/openspec"),
  () => npm("ci", "--include=dev"),
);
const skills = [
  "openspec",
  "openspec-apply-change",
  "openspec-archive-change",
  "openspec-propose",
  "openspec-explore",
  "openspec-sync-specs",
  "openspec-update-change",
  ...readdirSync("skills"),
];
need(
  "npm run spec:setup",
  () =>
    skills.every((name) => {
      const path = name + "/SKILL.md";
      return (
        existsSync(".agents/skills/" + path) &&
        (!existsSync("skills/" + path) ||
          readFileSync("skills/" + path).equals(
            readFileSync(".agents/skills/" + path),
          ))
      );
    }),
  () => npm("run", "spec:setup"),
);
if (["web", "windows"].includes(surface)) {
  need(
    "npm --prefix web ci",
    () => installed("web/"),
    () => npm("--prefix", "web", "ci", "--include=dev"),
  );
  if (apply) npm("run", "db:migrate");
}
if (surface === "bridge") {
  const python = pythonExecutable(process.cwd());
  need(
    "Puente Python 3.12",
    () =>
      probe(
        python,
        "-c",
        "import requests,dotenv,sys; assert sys.version_info >= (3,12)",
      ) !== null,
    () => npm("run", "bridge:setup"),
  );
}
if (surface === "windows") {
  need(
    "Windows x64, Rust MSVC y WebView2 (confirmar WebView2 manualmente)",
    () =>
      windows &&
      process.arch === "x64" &&
      !!probe("rustc", "-vV")?.includes("x86_64-pc-windows-msvc"),
  );
}
const version = json("scripts/gitleaks-release.json").version;
const scanner =
  ".tools/gitleaks-" + version + "/gitleaks" + (windows ? ".exe" : "");
function executable(path) {
  try {
    accessSync(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}
const hooks = probe("git", "config", "--get", "core.hooksPath");
console.log("gh opcional", probe("gh", "--version") ? "disponible" : "ausente");
const defaultDir = probe("git", "rev-parse", "--git-path", "hooks");
if (
  hooks === null &&
  defaultDir &&
  existsSync(defaultDir) &&
  readdirSync(defaultDir).some(
    (name) => !name.endsWith(".sample") && executable(defaultDir + "/" + name),
  )
)
  console.log("Hooks personalizados conservados", defaultDir);
if (hooks !== null && hooks !== ".githooks")
  console.log("Hooks personalizados conservados", hooks);
need(
  "Publicar con Gitleaks " + version + " y .githooks (npm run repo:setup)",
  () =>
    probe(scanner, "version") === version &&
    probe("git", "config", "--get", "core.hooksPath") === ".githooks" &&
    ["pre-commit", "pre-push"].every((name) => executable(".githooks/" + name)),
  () => npm("run", "repo:setup"),
);
