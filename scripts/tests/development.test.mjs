import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  writeFileSync,
  mkdtempSync,
  rmSync,
  renameSync,
  symlinkSync,
  utimesSync,
  copyFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { roadmap } from "../roadmap.mjs";

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "loop-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  function write(path, data) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), data);
  }
  const run = (command, ...args) =>
    execFileSync(command, args, {
      cwd: dir,
      encoding: "utf8",
      stdio: "pipe",
    }).trim();
  const git = (...args) => run("git", ...args);
  git("init", "-q", "-b", "develop");
  git("config", "core.hooksPath", ".git/empty");
  const commit = () => {
    git("add", ".");
    git(
      "-c",
      "user.name=test",
      "-c",
      "user.email=t@example.invalid",
      "commit",
      "--no-gpg-sign",
      "-qm",
      "fixture",
    );
    return git("rev-parse", "HEAD");
  };
  return { dir, write, run, git, commit };
}

test("roadmap validates stages, dangling references, cycles and archival", (t) => {
  const { dir, write } = fixture(t);
  const tasks = (name) => "openspec/changes/" + name + "/tasks.md";
  const get = () => roadmap(dir);
  const row = (n, name, dep) =>
    "| " +
    n +
    " | [" +
    name +
    "](../" +
    tasks(name) +
    ") | input | output | " +
    dep +
    " |";
  function plan(...rows) {
    write(
      "docs/rewrite-roadmap.md",
      ["## Orden de trabajo vigente", "| header |", "|---|", ...rows].join(
        "\n",
      ),
    );
  }
  const a = row(0, "alpha", "—"),
    b = row(1, "beta", "0");
  for (const name of ["alpha", "beta"])
    write(tasks(name), "- [ ] 1.1 start\n- [ ] 1.2 finish\n");
  plan(a, b);
  assert.equal(get().row.id, "alpha");
  utimesSync(join(dir, tasks("beta")), 1, 1);
  assert.equal(get().row.id, "alpha");
  plan(a, row(0, "beta", "—"));
  assert.throws(get, /duplicada/);
  plan(a, row(1, "beta", "9"));
  assert.throws(get, /beta.*9/);
  plan(row(0, "alpha", "1"), b);
  assert.throws(get, /Ciclo/);
  plan(row(0, "alpha", "1.2←1:1.1"), row(1, "beta", "1.2←0:1.1"));
  assert.equal(get().action, "1.1 start");
  plan(a, b);
  write(
    tasks("alpha"),
    "- [ ] 1.1 start\n- [ ] 1.2 finish\n- **Bloqueo.** 1.1 espera",
  );
  assert.equal(get().action, "1.2 finish");
  renameSync(join(dir, tasks("alpha")), join(dir, "old.md"));
  assert.throws(get, /alpha/);
  plan(row(1, "beta", "—"));
  assert.equal(get().row.id, "beta");
});

test("offline and missing gh preserve divergent checkout and other worktree", (t) => {
  const { dir, write, git, commit, run } = fixture(t);
  write(
    "docs/rewrite-roadmap.md",
    "## Orden de trabajo vigente\n| header |\n|---|\n| 0 | [alpha](../openspec/changes/alpha/tasks.md) | input | goal | — |",
  );
  write("openspec/changes/alpha/tasks.md", "- [ ] 1.1 first");
  mkdirSync(join(dir, "scripts"));
  for (const name of ["roadmap", "project-status"])
    copyFileSync(
      "scripts/" + name + ".mjs",
      join(dir, "scripts", name + ".mjs"),
    );
  const base = commit();
  write("x", "upstream");
  git("update-ref", "refs/remotes/origin/develop", commit());
  git("switch", "-qc", "branch", base);
  write("x", "local");
  commit();
  git("worktree", "add", "--detach", join(dir, "other"), base);
  write("x", "dirty");
  const state = () => [
    git("show-ref"),
    git("status", "--short"),
    git("diff"),
    git("worktree", "list"),
  ];
  mkdirSync(join(dir, "bin"));
  symlinkSync(run("which", "git"), join(dir, "bin/git"));
  const before = state();
  const status = run(
    process.execPath,
    "scripts/project-status.mjs",
    "--offline",
  );
  assert.match(status, /detrás\/delante 1\s+1/);
  assert.match(status, /omitida/);
  assert.match(
    run(
      "env",
      "PATH=" + join(dir, "bin"),
      process.execPath,
      "scripts/project-status.mjs",
    ),
    /no disponible.*gh/,
  );
  assert.deepEqual(state(), before);
});

test("local and committed selection, metadata, licensing and format", (t) => {
  const { dir, write, commit, run, git } = fixture(t);
  const revision = resolve("scripts/revision.mjs");
  const plan = (...args) => run(process.execPath, revision, ...args);
  write("README.md", "example");
  let base = commit();
  const path = "openspec/changes/alpha/.openspec.yaml";
  write(path, "schema: spec-driven\ncreated: 2026-12-18\n");
  assert.match(plan("local", base), /product omitido/);
  const docs = commit();
  write("coach_bridge/change.py", "");
  git("add", ".");
  assert.match(plan("local", base), /coach requerido/);
  assert.match(plan("local", base, docs), /coach omitido/);
  assert.match(plan("local", "unknown"), /installer requerido/);
  write(path, "bad");
  assert.match(plan("local", base), /product requerido/);
  base = commit();
  write("package.json", "{}");
  const lock = (license) =>
    write(
      "package-lock.json",
      JSON.stringify({
        packages: { "": {}, "node_modules/demo": { version: "1", license } },
      }),
    );
  lock();
  commit();
  assert.throws(() => plan("ci", base), /licencia pendiente/);
  lock("MIT");
  commit();
  plan("ci", base);
  write("web/tests/sample.ts", "const a=1");
  commit();
  symlinkSync(
    resolve("web/node_modules"),
    join(dir, "web/node_modules"),
    "junction",
  );
  assert.throws(() => plan("ci", base), /sample.ts/);
  write("web/tests/sample.ts", "const a = 1;\n");
  commit();
  plan("ci", base);
});

test("preparation preserves custom hooks even without core.hooksPath", (t) => {
  const { dir, write, run, git } = fixture(t);
  for (const name of ["setup_repository.py", "gitleaks-release.json"]) {
    write("scripts/" + name, "");
    copyFileSync("scripts/" + name, join(dir, "scripts", name));
  }
  const apply = () => run("python3", "scripts/setup_repository.py");
  assert.throws(apply, /hooks personalizados/);
  assert.equal(git("config", "core.hooksPath"), ".git/empty");
  git("config", "--unset", "core.hooksPath");
  write(".git/hooks/pre-commit", "#!/bin/sh\nexit 1\n");
  run("chmod", "+x", ".git/hooks/pre-commit");
  assert.throws(apply, /hooks personalizados/);
  assert.equal(git("rev-parse", "--git-path", "hooks"), ".git/hooks");
});
