import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  chmodSync,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import release from "../gitleaks-release.json" with { type: "json" };

const source = fileURLToPath(new URL("../../", import.meta.url));
const scanner = join(
  source,
  ".tools",
  `gitleaks-${release.version}`,
  process.platform === "win32" ? "gitleaks.exe" : "gitleaks",
);

function repository(t) {
  const root = mkdtempSync(join(tmpdir(), "soloq-git-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const env = { ...process.env, SOLOQ_GITLEAKS: scanner };
  function run(command, args, options = {}) {
    const result = spawnSync(command, args, {
      cwd: root,
      env,
      encoding: "utf8",
      ...options,
    });
    assert.ifError(result.error);
    return result;
  }
  function git(...args) {
    const result = run("git", args);
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  }
  function write(path, content) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  for (const file of [
    ".gitignore",
    ".gitleaks.toml",
    ".githooks/pre-commit",
    ".githooks/pre-push",
    "scripts/check-repository.mjs",
    "scripts/gitleaks-release.json",
  ]) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    copyFileSync(join(source, file), join(root, file));
  }
  for (const hook of ["pre-commit", "pre-push"])
    chmodSync(join(root, ".githooks", hook), 0o755);
  git("init", "--quiet", "--initial-branch=develop");
  git("config", "user.name", "Repository tests");
  git("config", "user.email", "repository-tests@example.invalid");
  git("config", "commit.gpgsign", "false");
  git("config", "core.hooksPath", ".githooks");
  git("add", ".");
  return {
    root,
    run,
    git,
    write,
    check: (mode = "--staged") =>
      run(process.execPath, ["scripts/check-repository.mjs", mode]),
  };
}

test("ignores protect private data at every depth and retain migrations, fixtures and empty templates", (t) => {
  const repo = repository(t);
  const blocked = [
    ".dev.vars",
    "web/.dev.vars.local",
    "web/.env.production",
    ".aws/credentials",
    ".codex/auth.json",
    ".agents/session.md",
    ".coach_runtime/runs.sqlite3-wal",
    "web/.wrangler/state/db.sqlite",
    "web/.runtime/context.json",
    ".vscode/settings.json",
    "exports/player.json",
    "backups/context.json",
    "web/test-results/trace.zip",
    "soloq-coach-context.json",
    "riot_companion/lockfile",
    "private/account.json",
    "tls.key",
  ];
  for (const path of blocked)
    assert.equal(
      repo.run("git", ["check-ignore", "--no-index", path]).status,
      0,
      path,
    );
  const allowed = [
    "web/.dev.vars.example",
    ".env.example",
    "package-lock.json",
    "web/drizzle/0001_integrated_coaching.sql",
    "web/drizzle/meta/_journal.json",
    "web/tests/fixtures/riot-parity.json",
    "scripts/gitleaks-release.json",
  ];
  for (const path of allowed)
    assert.equal(
      repo.run("git", ["check-ignore", "--no-index", path]).status,
      1,
      path,
    );
  repo.write(
    "web/.dev.vars.example",
    'APP_ENCRYPTION_KEY=""\nSOLOQ_COACH_BRIDGE_TOKEN=""\n',
  );
  repo.write("web/tests/fixtures/sample.json", '{"player":"Synthetic#TEST"}\n');
  repo.git("add", ".");
  const checked = repo.check();
  assert.equal(checked.status, 0, checked.stderr);
  repo.git("commit", "--quiet", "-m", "Clean synthetic baseline");
});

test("forced private files are rejected without printing their contents", (t) => {
  const repo = repository(t);
  const sentinel = randomUUID();
  for (const path of [
    "web/.dev.vars",
    ".aws/credentials",
    "backups/player.json",
  ]) {
    repo.write(path, sentinel);
    repo.git("add", "-f", path);
  }
  const result = repo.check();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /web\/\.dev\.vars/);
  assert.match(result.stderr, /\.aws\/credentials/);
  assert.match(result.stderr, /backups\/player\.json/);
  assert.ok(!(result.stdout + result.stderr).includes(sentinel));
});

test("pre-commit scans the staged contents even when the working file is clean and redacts findings", (t) => {
  const repo = repository(t);
  const secret = ["RGAPI", randomUUID()].join("-");
  repo.write("notes.md", secret + "\n");
  repo.git("add", "notes.md");
  repo.write("notes.md", "Clean unstaged content.\n");
  const result = repo.run("git", [
    "commit",
    "--quiet",
    "-m",
    "Must be blocked",
  ]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /análisis de secretos no ha pasado/);
  assert.ok(!(result.stdout + result.stderr).includes(secret));
  assert.notEqual(repo.run("git", ["rev-parse", "--verify", "HEAD"]).status, 0);
});

test("pre-push rejects a secret in history even after it has been deleted from the current tree", (t) => {
  const repo = repository(t);
  repo.git("commit", "--quiet", "-m", "Clean baseline");
  repo.write("notes.md", ["RGAPI", randomUUID()].join("-") + "\n");
  repo.git("add", "notes.md");
  // Only this disposable repository deliberately bypasses the hook to test historical detection.
  repo.git(
    "-c",
    "core.hooksPath=",
    "commit",
    "--quiet",
    "-m",
    "Synthetic historical leak",
  );
  repo.git("rm", "--quiet", "notes.md");
  repo.git("commit", "--quiet", "-m", "Remove synthetic secret");
  assert.equal(repo.check().status, 0);
  const destination = mkdtempSync(join(tmpdir(), "soloq-git-remote-test-"));
  t.after(() => rmSync(destination, { recursive: true, force: true }));
  repo.git("init", "--quiet", "--bare", destination);
  repo.git("remote", "add", "test", destination);
  const result = repo.run("git", ["push", "test", "develop"]);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /análisis de secretos no ha pasado/);
  assert.equal(
    repo.run("git", ["--git-dir", destination, "show-ref"]).status,
    1,
  );
});

test("embedded repositories cannot enter the index as gitlinks", (t) => {
  const repo = repository(t);
  repo.git("commit", "--quiet", "-m", "Clean baseline");
  const head = repo.git("rev-parse", "HEAD");
  repo.git("update-index", "--add", "--cacheinfo", `160000,${head},embedded`);
  const result = repo.check();
  assert.equal(result.status, 1);
  assert.match(result.stderr, /repositorios anidados/);
});
