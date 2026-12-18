import { spawnSync } from "node:child_process";
import { roadmap } from "./roadmap.mjs";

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
  const result = run(
    "git",
    ["--no-optional-locks", "status", "--porcelain=v2", "--branch", "-z"],
    8000,
  );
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

  const oid =
    headers["branch.oid"] === "(initial)"
      ? "sin commits"
      : (headers["branch.oid"] || "").slice(0, 7);
  const branch = headers["branch.head"] || "?";
  const upstream = headers["branch.upstream"];
  const tracking = upstream
    ? `${upstream} ${headers["branch.ab"] || ""}`.trim()
    : "sin upstream";
  console.log(
    `Git · ${branch} ${oid} · ${tracking} · ${modified} modificados, ${untracked} sin seguimiento, ${conflicts} conflictos`,
  );
}

function specStatus() {
  const { all, row, action } = roadmap(root);
  const base = run(
    "git",
    ["rev-parse", "--verify", "refs/remotes/origin/develop"],
    3000,
  );
  const relation =
    base.status === 0 &&
    run(
      "git",
      ["rev-list", "--left-right", "--count", base.stdout.trim() + "...HEAD"],
      3000,
    );
  console.log(
    "Base local conocida ·",
    base.stdout?.trim() || "desconocida",
    "· sincronización sin confirmar",
    relation?.status === 0 ? "· detrás/delante " + relation.stdout.trim() : "",
  );
  if (row) {
    console.log("Prioridad", row.rank, row.id, "·", action);
    console.log("Entrada ·", row.entry, "· Criterio ·", row.goal);
  }
  for (const r of all) {
    console.log(
      r.rank,
      r.id,
      r.tasks.filter((t) => t.done).length + "/" + r.tasks.length,
    );
    for (const reason of new Set([
      ...r.blocks,
      ...r.tasks.map((t) => t.block).filter(Boolean),
    ]))
      console.log("Bloqueo ·", reason);
  }
}

function integrationStatus() {
  if (offline) {
    console.log("PR · consulta remota omitida");
    return;
  }
  const fields =
    "number,headRefName,headRefOid,baseRefName,baseRefOid,isDraft,mergeStateStatus,autoMergeRequest,statusCheckRollup";
  const result = run(
    "gh",
    ["pr", "list", "--state", "open", "--limit", "20", "--json", fields],
    6000,
    {
      ...process.env,
      GH_PROMPT_DISABLED: "1",
      GH_NO_UPDATE_NOTIFIER: "1",
    },
  );
  const prs = readJson(result);
  if (!Array.isArray(prs)) {
    console.log(
      "PR · consulta no disponible (requiere gh autenticado y acceso a GitHub)",
    );
    return;
  }

  console.log(
    `PR · ${prs.length}${prs.length === 20 ? " o más" : ""} abiertas`,
  );
  for (const pr of prs.slice(0, 5)) {
    let checks = 0;
    let failed = 0;
    let pending = 0;
    for (const { conclusion, status, state } of pr.statusCheckRollup || []) {
      const outcome = conclusion || state || status;
      if (
        [
          "FAILURE",
          "ERROR",
          "CANCELLED",
          "TIMED_OUT",
          "ACTION_REQUIRED",
          "STALE",
          "STARTUP_FAILURE",
        ].includes(outcome)
      )
        failed += 1;
      else if (!["SUCCESS", "SKIPPED", "NEUTRAL"].includes(outcome))
        pending += 1;
      checks += 1;
    }
    const ci = checks
      ? `${checks - failed - pending}/${checks} checks, ${failed} fallidos, ${pending} pendientes`
      : "sin checks informados";
    const state = pr.isDraft
      ? "borrador"
      : pr.mergeStateStatus?.toLowerCase() || "estado desconocido";
    const auto = pr.autoMergeRequest ? " · auto-merge" : "";
    console.log(
      `  #${pr.number} ${pr.headRefName} ${pr.headRefOid} → ${pr.baseRefName} ${pr.baseRefOid} · ${state} · ${ci}${auto}`,
    );
  }
  if (prs.length > 5) console.log("  Usa gh pr list para ver el resto.");
}

gitStatus();
try {
  specStatus();
} catch (error) {
  console.error("OpenSpec ·", error.message);
  process.exitCode = 1;
}
integrationStatus();
