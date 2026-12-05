import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const args = process.argv.slice(2);
const offline = args[0] === "--offline";

if (args.length > 1 || (args.length === 1 && !offline)) {
  console.error("Uso: node scripts/project-status.mjs [--offline]");
  process.exit(1);
}

function run(command, args, timeout, env = process.env) {
  return spawnSync(command, args, {
    cwd: root,
    encoding: "utf8",
    timeout,
    killSignal: "SIGKILL",
    env,
    windowsHide: true,
  });
}

function readJson(result) {
  if (result.status !== 0) return null;
  try {
    return JSON.parse(result.stdout);
  } catch {
    return null;
  }
}

function gitStatus() {
  const result = run("git", ["--no-optional-locks", "status", "--porcelain=v2", "--branch", "-z"], 8000);
  if (result.status !== 0) {
    console.log("Git · estado no disponible");
    process.exitCode = 1;
    return;
  }

  const headers = {};
  const entries = result.stdout.split("\0");
  let modified = 0;
  let untracked = 0;
  let conflicts = 0;
  for (let index = 0; index < entries.length; index += 1) {
    const [type, field, ...value] = entries[index].split(" ");
    switch (type) {
      case "#":
        headers[field] = value.join(" ");
        break;
      case "1":
      case "2":
        modified += 1;
        if (type === "2") index += 1; // La entrada siguiente contiene la ruta anterior.
        break;
      case "?":
        untracked += 1;
        break;
      case "u":
        conflicts += 1;
    }
  }

  const oid = headers["branch.oid"] === "(initial)" ? "sin commits" : (headers["branch.oid"] || "").slice(0, 7);
  const branch = headers["branch.head"] || "?";
  const upstream = headers["branch.upstream"];
  const tracking = upstream ? `${upstream} ${headers["branch.ab"] || ""}`.trim() : "sin upstream";
  console.log(`Git · ${branch} ${oid} · ${tracking} · ${modified} modificados, ${untracked} sin seguimiento, ${conflicts} conflictos`);
}

function specStatus() {
  const directory = join(root, "openspec", "changes");
  const changes = [];
  const blockers = [];
  const taskLine = /^[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]+\[[ \t]*([^\s\]]?)[ \t]*\](?![([])/;
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name === "archive" || entry.name.startsWith(".")) continue;
    const tasks = join(directory, entry.name, "tasks.md");
    const info = statSync(tasks, { throwIfNoEntry: false });
    const change = { name: entry.name, completed: 0, total: 0, modified: info?.mtimeMs ?? 0 };
    changes.push(change);
    if (!info?.isFile()) continue;
    for (const line of readFileSync(tasks, "utf8").split("\n")) {
      const task = line.match(taskLine);
      if (task) {
        change.total += 1;
        if (task[1].toLowerCase() === "x") change.completed += 1;
      }
      const blocker = line.match(/^- \*\*Bloqueo\.\*\*[ \t]+(.+)/);
      if (blocker) blockers.push(`  ${entry.name} · ${blocker[1].trim()}`);
    }
  }

  const pending = changes.reduce((total, change) => total + change.total - change.completed, 0);
  const progress = changes.sort((first, second) => second.modified - first.modified || first.name.localeCompare(second.name))
    .slice(0, 3)
    .map(({ name, completed, total }) => `${name} ${completed}/${total}`);
  console.log(`OpenSpec · ${changes.length} cambios, ${pending} tareas pendientes${progress.length ? ` · ${progress.join(", ")}` : ""}`);

  console.log(`Bloqueos · ${blockers.length} registrados en OpenSpec`);
  for (const blocker of blockers.slice(0, 5)) console.log(blocker);
  if (blockers.length > 5) console.log("  Consulta las tareas de OpenSpec para el resto.");
}

function integrationStatus() {
  if (offline) {
    console.log("PR · consulta remota omitida");
    return;
  }
  const fields = "number,headRefName,baseRefName,isDraft,mergeStateStatus,autoMergeRequest,statusCheckRollup";
  const result = run("gh", ["pr", "list", "--state", "open", "--limit", "20", "--json", fields], 6000, {
    ...process.env,
    GH_PROMPT_DISABLED: "1",
    GH_NO_UPDATE_NOTIFIER: "1",
  });
  const prs = readJson(result);
  if (!Array.isArray(prs)) {
    console.log("PR · consulta no disponible (requiere gh autenticado y acceso a GitHub)");
    return;
  }

  console.log(`PR · ${prs.length}${prs.length === 20 ? " o más" : ""} abiertas`);
  for (const pr of prs.slice(0, 5)) {
    let checks = 0;
    let failed = 0;
    let pending = 0;
    for (const { conclusion, status, state } of pr.statusCheckRollup || []) {
      const outcome = conclusion || state || status;
      if (["FAILURE", "ERROR", "CANCELLED", "TIMED_OUT", "ACTION_REQUIRED", "STALE", "STARTUP_FAILURE"].includes(outcome)) failed += 1;
      else if (!["SUCCESS", "SKIPPED", "NEUTRAL"].includes(outcome)) pending += 1;
      checks += 1;
    }
    const ci = checks ? `${checks - failed - pending}/${checks} checks, ${failed} fallidos, ${pending} pendientes` : "sin checks informados";
    const state = pr.isDraft ? "borrador" : pr.mergeStateStatus?.toLowerCase() || "estado desconocido";
    const auto = pr.autoMergeRequest ? " · auto-merge" : "";
    console.log(`  #${pr.number} ${pr.headRefName} → ${pr.baseRefName} · ${state} · ${ci}${auto}`);
  }
  if (prs.length > 5) console.log("  Usa gh pr list para ver el resto.");
}

gitStatus();
try {
  specStatus();
} catch {
  console.log("OpenSpec · tareas no disponibles");
  process.exitCode = 1;
}
integrationStatus();
