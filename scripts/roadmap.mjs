import { readFileSync, readdirSync, existsSync } from "node:fs";
import { resolve } from "node:path";

export function roadmap(root) {
  const read = (path) =>
    readFileSync(resolve(root, path), "utf8").replaceAll("\r", "");
  const doc = read("docs/rewrite-roadmap.md");
  for (const [, link] of doc.matchAll(/\]\((?!https?:)([^)]+)\)/g)) {
    const [file, anchor] = link.split("#");
    const content = read(resolve(root, "docs", file || "rewrite-roadmap.md"));
    if (
      anchor &&
      ![...content.matchAll(/^#+ (.+)$/gm)].some(
        ([, title]) =>
          title
            .toLowerCase()
            .replace(/[^\p{L}\d -]/gu, "")
            .replaceAll(" ", "-") === anchor,
      )
    )
      throw Error("Enlace roto en roadmap → " + link);
  }
  const rows = new Map(),
    ids = new Set();
  const table = doc.split("## Orden de trabajo vigente")[1].split("###")[0];
  for (const line of table
    .split("\n")
    .filter((l) => l.startsWith("|"))
    .slice(2)) {
    const [, rank, link, entry, goal, deps, end] = line
      .split("|")
      .map((x) => x.trim());
    const id = link?.match(/^\[([a-z0-9-]+)\]/)?.[1];
    if (
      !id ||
      ids.has(id) ||
      !entry ||
      !goal ||
      !deps ||
      end !== "" ||
      link !== "[" + id + "](../openspec/changes/" + id + "/tasks.md)" ||
      (rank !== "Diferido" && (!/^(0|[1-9]\d*)$/.test(rank) || rows.has(rank)))
    )
      throw Error("Fila inválida o duplicada → " + line);
    ids.add(id);
    const body = read("openspec/changes/" + id + "/tasks.md");
    const tasks = [...body.matchAll(/^- \[([ xX])\] (\d+\.\d+) (.+)$/gm)].map(
      ([, state, num, text]) => ({ num, text, done: state !== " ", needs: [] }),
    );
    if (
      (body.match(/^\s*[-+*] \[.\] /gm) ?? []).length !== tasks.length ||
      !tasks.length ||
      new Set(tasks.map((t) => t.num)).size !== tasks.length
    )
      throw Error(id + " → tareas inválidas");
    const blocks = [...body.matchAll(/^- \*\*Bloqueo\.\*\* (.+)$/gm)].map(
      (m) => m[1],
    );
    for (const reason of blocks) {
      const num = reason.match(/^([0-9]+\.\d+)\s/)?.[1];
      if (num && !tasks.some((t) => t.num === num && !t.done))
        throw Error(id + " → bloqueo obsoleto " + num);
      for (const t of tasks) if (!num || num === t.num) t.block = reason;
    }
    rows.set(rank === "Diferido" ? id : rank, {
      rank,
      id,
      entry,
      goal,
      deps,
      tasks,
      blocks,
    });
  }
  const dir = resolve(root, "openspec/changes");
  for (const name of readdirSync(dir)) {
    if (
      name !== "archive" &&
      !ids.has(name) &&
      existsSync(resolve(dir, name)) &&
      !name.startsWith(".") &&
      readdirSync(resolve(dir, name)).length
    )
      throw Error("Cambio sin fila → " + name);
  }
  const all = [...rows.values()];
  for (const row of all) {
    if (row.deps === "—") continue;
    for (const edge of row.deps.split(", ")) {
      const [, source, rank, target] =
        edge.match(/^(?:(\d+\.\d+)←)?(\d+)(?::(\d+\.\d+))?$/) ?? [];
      const from = row.tasks.filter((t) => !source || source === t.num);
      const parent = rows.get(rank);
      const to = parent?.tasks.filter((t) => !target || target === t.num);
      if (!from.length || !to?.length)
        throw Error(row.id + " → referencia rota " + edge);
      for (const t of from) t.needs.push({ parent, to, target });
    }
  }
  const visited = new Set(),
    stack = new Set();
  function visit(row, t) {
    if (stack.has(t))
      throw Error("Ciclo " + [...stack, t].map((x) => x.key).join(" → "));
    if (visited.has(t)) return;
    t.key = row.id + ":" + t.num;
    stack.add(t);
    for (const { parent, to } of t.needs)
      for (const next of to) visit(parent, next);
    stack.delete(t);
    visited.add(t);
  }
  for (const row of all) for (const t of row.tasks) visit(row, t);
  const active = all
    .filter((r) => r.rank !== "Diferido")
    .sort((a, b) => a.rank - b.rank);
  for (const row of active) {
    const pending = row.tasks.filter((t) => !t.done);
    if (!pending.length)
      return { all, row, action: "Verificar integración y archivar" };
    for (const t of pending) {
      const dep = t.needs.find((d) => !d.target || d.to.some((x) => !x.done));
      if (dep)
        t.block =
          "Espera " +
          dep.parent.id +
          (dep.target ? " " + dep.target : " integrado y archivado");
      if (!t.block) return { all, row, action: t.num + " " + t.text };
    }
    if (row.rank === "0") break;
  }
  return { all, row: active[0], action: "Sin tarea viable" };
}
