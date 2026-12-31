import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const scripts = fileURLToPath(new URL("../", import.meta.url));

function scratch(t) {
  const cwd = mkdtempSync(join(tmpdir(), "soloq-desktop-delivery-"));
  t.after(() => rmSync(cwd, { force: true, recursive: true }));
  return cwd;
}

function run(cwd, command, ...args) {
  const result = spawnSync(command, args, { cwd, encoding: "utf8" });
  assert.ifError(result.error);
  return result;
}

function git(cwd, ...args) {
  const result = run(cwd, "git", ...args);
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

function bash(cwd, script, ...args) {
  return run(cwd, "bash", join(scripts, script), ...args);
}

function plan(cwd, base) {
  const result = bash(cwd, "ci-product-changed.sh", base);
  assert.equal(result.status, 0, result.stderr);
  return Object.fromEntries(result.stdout.trim().split("\n").map((line) => line.split("=")));
}

const omit = {
  product: "false",
  coach: "false",
  browser: "false",
  budgets: "false",
  worker: "false",
  windows: "false",
  installer: "false",
};
const full = Object.fromEntries(Object.keys(omit).map((key) => [key, "true"]));
const fullWithoutInstaller = { ...full, installer: "false" };
const fullWithoutWindows = { ...fullWithoutInstaller, windows: "false" };

test("classifies native and ordinary Git revisions for the Windows result", (t) => {
  const cwd = scratch(t);
  git(cwd, "init", "--quiet", "--initial-branch=develop");
  git(cwd, "config", "user.name", "Synthetic");
  git(cwd, "config", "user.email", "synthetic@example.invalid");
  git(cwd, "config", "commit.gpgsign", "false");
  git(cwd, "config", "core.hooksPath", ".git/no-hooks");
  function write(path) {
    mkdirSync(dirname(join(cwd, path)), { recursive: true });
    writeFileSync(join(cwd, path), path);
  }
  function commit() {
    git(cwd, "add", ".");
    git(cwd, "commit", "--quiet", "-m", "Synthetic revision");
    return git(cwd, "rev-parse", "HEAD");
  }

  write("README.md");
  let base = commit();
  let ordinaryPlan;
  for (const [path, expected] of [
    ["docs/change.md", omit],
    ["web/components/Example.tsx", { ...omit, product: "true", browser: "true" }],
    ["coach_bridge/example.py", { ...omit, coach: "true" }],
    ["coach_bridge/protocol.py", { ...omit, coach: "true", windows: "true", installer: "true" }],
    ["pyproject.toml", { ...omit, coach: "true", windows: "true", installer: "true" }],
    ["desktop-preview/src/main.rs", fullWithoutWindows],
    [".github/workflows/windows-dashboard-benchmark.yml", fullWithoutWindows],
    [".github/workflows/windows-desktop.yml", fullWithoutInstaller],
    ["desktop/run.mjs", fullWithoutInstaller],
    ["experiments/desktop-dashboard/test-webview2.ps1", fullWithoutInstaller],
    ["experiments/desktop-replay/mode-snapshot.ps1", fullWithoutInstaller],
    ["desktop/src/main.rs", full],
    ["desktop/installed.mjs", full],
    ["scripts/node-runtime.mjs", full],
    ["scripts/processes.mjs", full],
    [".github/workflows/web.yml", full],
    [".github/workflows/windows-installer.yml", full],
    ["desktop/package-windows.ps1", full],
    ["scripts/verify-desktop-installer.mjs", full],
  ]) {
    write(path);
    const head = commit();
    const selection = plan(cwd, base);
    assert.deepEqual(selection, expected, path);
    if (path === "web/components/Example.tsx") ordinaryPlan = selection;
    base = head;
  }

  write("aaa-unknown");
  write("desktop/tauri.conf.json");
  const nativeHead = commit();
  const nativePlan = plan(cwd, base);
  assert.deepEqual(nativePlan, full, "Scan native paths even after an unknown path");

  renameSync(join(cwd, "desktop/tauri.conf.json"), join(cwd, "docs/tauri.md"));
  commit();
  assert.deepEqual(plan(cwd, nativeHead), full, "Scan the removed side of a rename");
  assert.deepEqual(plan(cwd, ""), full);
  assert.deepEqual(plan(cwd, "a".repeat(40)), full);

  function evaluate(classification, selection, windowsResult, installerResult = "skipped") {
    return bash(
      cwd, "ci-check-results.sh", classification,
      "producto", selection.product, selection.product === "true" ? "success" : "skipped",
      "coach", selection.coach, selection.coach === "true" ? "success" : "skipped",
      "Windows", selection.windows, windowsResult,
      "instalador", selection.installer, installerResult,
    );
  }

  assert.equal(evaluate("success", ordinaryPlan, "skipped").status, 0);
  assert.equal(evaluate("success", fullWithoutInstaller, "success").status, 0);
  assert.equal(evaluate("success", nativePlan, "success", "success").status, 0);
  for (const result of ["failure", "cancelled", "skipped", ""]) {
    const rejected = evaluate("success", nativePlan, result);
    assert.equal(rejected.status, 1, result);
    assert.match(rejected.stdout, /::error::Windows/);
    const installerRejected = evaluate("success", nativePlan, "success", result);
    assert.equal(installerRejected.status, 1, result);
    assert.match(installerRejected.stdout, /::error::instalador/);
  }
  assert.equal(evaluate("success", ordinaryPlan, "failure").status, 1);
  assert.equal(evaluate("success", ordinaryPlan, "").status, 1);
  assert.equal(evaluate("success", { ...nativePlan, windows: "" }, "success").status, 1);
  for (const state of ["failure", "cancelled", "skipped", ""]) {
    assert.equal(evaluate(state, nativePlan, "success").status, 1);
  }
  assert.equal(bash(cwd, "ci-check-results.sh", "success", "Windows", "true").status, 1);
});

test("preserves the product and Coach decision for every standard job result", (t) => {
  const cwd = scratch(t);
  const expectations = [
    ["true", "success", 0],
    ["true", "failure", 1],
    ["true", "cancelled", 1],
    ["true", "skipped", 1],
    ["true", "", 1],
    ["false", "success", 0],
    ["false", "failure", 1],
    ["false", "cancelled", 1],
    ["false", "skipped", 0],
    ["false", "", 1],
    ["", "success", 1],
  ];
  for (const [productRequired, productResult, productStatus] of expectations) {
    for (const [coachRequired, coachResult, coachStatus] of expectations) {
      const result = bash(
        cwd, "ci-check-results.sh", "success",
        "producto", productRequired, productResult,
        "coach", coachRequired, coachResult,
      );
      assert.equal(result.status, productStatus || coachStatus, result.stdout);
    }
  }
});

test("verifies the installer manifest against independent inputs and the actual bytes", (t) => {
  const cwd = scratch(t);
  const artifact = "Synthetic installer.exe";
  const contents = "Synthetic bytes for the installer.";
  const commit = "1".repeat(40);
  const manifest = {
    version: "2.0.0-rc.1",
    commit,
    sha256: createHash("sha256").update(contents).digest("hex"),
  };
  writeFileSync(join(cwd, artifact), contents);
  function verify({ fields = manifest, version = manifest.version, sha = commit, path = artifact } = {}) {
    writeFileSync(join(cwd, "manifest.json"), JSON.stringify(fields));
    return run(cwd, process.execPath, join(scripts, "verify-desktop-installer.mjs"), "manifest.json", path, version, sha);
  }
  function reject(pattern, options) {
    const result = verify(options);
    assert.equal(result.status, 1);
    assert.match(result.stderr, pattern);
  }

  const accepted = verify();
  assert.equal(accepted.status, 0, accepted.stderr);
  assert.match(accepted.stdout, /Instalador verificado/);
  assert.equal(verify({ fields: { ...manifest, version: "2.0.0" }, version: "2.0.0" }).status, 0);
  const verifier = join(scripts, "verify-desktop-installer.mjs");
  writeFileSync(join(cwd, "manifest.json"), "\uFEFF" + JSON.stringify(manifest));
  assert.equal(run(cwd, process.execPath, verifier, "manifest.json", artifact, manifest.version, commit).status, 0);
  writeFileSync(join(cwd, "manifest.json"), "{");
  assert.equal(run(cwd, process.execPath, verifier, "manifest.json", artifact, manifest.version, commit).status, 1);
  assert.equal(run(cwd, process.execPath, verifier).status, 1);

  reject(/versión del manifiesto/, { version: "2.0.1" });
  reject(/versión del manifiesto/, { fields: null });
  reject(/SHA del manifiesto/, { sha: "2".repeat(40) });
  reject(/requiere un SHA-256/, { fields: { ...manifest, sha256: undefined } });
  reject(/requiere un SHA-256/, { fields: { ...manifest, sha256: "malformed" } });
  reject(/no coincide con el manifiesto/, { fields: { ...manifest, sha256: "0".repeat(64) } });
  reject(/Uso:/, { version: "02.0.0" });
  reject(/Uso:/, { version: "2.0.0-rc.01" });
  reject(/Uso:/, { version: "2.0.0-beta.1" });
  reject(/Uso:/, { sha: commit.slice(0, 7) });
  reject(/ENOENT/, { path: "missing.exe" });
  reject(/archivo con contenido/, { path: "." });
  writeFileSync(join(cwd, artifact), "Tampered installer bytes");
  reject(/no coincide con el manifiesto/);
  writeFileSync(join(cwd, artifact), "");
  reject(/archivo con contenido/);
});

test("creates verifiable provenance for one file and preserves an existing manifest", (t) => {
  const cwd = scratch(t);
  const verifier = join(scripts, "verify-desktop-installer.mjs");
  const version = "2.0.0-rc.3";
  const commit = "b".repeat(40);
  const artifact = "Synthetic installer.exe";
  const output = "generated.json";
  const bytes = Buffer.from([0x00, 0x7f, 0xfe, 0xff]);
  writeFileSync(join(cwd, artifact), bytes);
  const create = (runId) => run(
    cwd, process.execPath, verifier, "--create", output,
    artifact, version, commit, "synthetic", runId,
  );
  assert.equal(create("0").status, 1);
  const generated = create("12345");
  assert.equal(generated.status, 0, generated.stderr);
  const manifestPath = join(cwd, output);
  const original = readFileSync(manifestPath, "utf8");
  assert.deepEqual(JSON.parse(original), {
    version,
    commit,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    destination: "synthetic",
    run: "12345",
  });
  const verified = run(cwd, process.execPath, verifier, output, artifact, version, commit);
  assert.equal(verified.status, 0, verified.stderr);
  assert.equal(create("67890").status, 1);
  assert.equal(readFileSync(manifestPath, "utf8"), original);
});

test("validates the source, commit and version of stable and candidate tags", (t) => {
  const cwd = scratch(t);
  const script = fileURLToPath(new URL("../../desktop/verify-release-ref.mjs", import.meta.url));
  git(cwd, "init", "--quiet", "--initial-branch=develop");
  git(cwd, "config", "user.name", "Synthetic");
  git(cwd, "config", "user.email", "synthetic@example.invalid");
  git(cwd, "config", "commit.gpgsign", "false");
  git(cwd, "config", "core.hooksPath", ".git/no-hooks");
  writeFileSync(join(cwd, "package.json"), '{"version":"2.0.0"}');
  git(cwd, "add", "package.json");
  git(cwd, "commit", "--quiet", "-m", "Released source");
  const head = git(cwd, "rev-parse", "HEAD");
  const stable = "refs/remotes/origin/master";
  const candidate = "refs/remotes/origin/release/2.0.0";
  git(cwd, "update-ref", stable, head);
  git(cwd, "update-ref", candidate, head);
  git(cwd, "tag", "v2.0.0");
  git(cwd, "tag", "-a", "v2.0.0-rc.1", "-m", "Candidate");
  const verify = (version, tag, source) =>
    run(cwd, process.execPath, script, version, tag, source);
  assert.equal(verify("2.0.0", "v2.0.0", stable).status, 0);
  assert.equal(verify("2.0.0-rc.1", "v2.0.0-rc.1", candidate).status, 0);
  assert.match(verify("2.0.0", "v2.0.0-rc.1", stable).stderr, /tag debe coincidir/);
  assert.match(verify("2.0.0", "v2.0.0", candidate).stderr, /proceder de master/);
  assert.match(verify("2.0.0-rc.1", "v2.0.0-rc.1", stable).stderr, /rama release/);
  assert.match(verify("2.0.0-rc.1", "v2.0.0-rc.1", "refs/remotes/origin/release/absent").stderr, /Falta la referencia/);

  writeFileSync(join(cwd, "package.json"), '{"version":"2.0.0"}\n');
  assert.match(verify("2.0.0", "v2.0.0", stable).stderr, /checkout limpio/);
  writeFileSync(join(cwd, "package.json"), '{"version":"2.1.0"}');
  assert.match(verify("2.0.0", "v2.0.0", stable).stderr, /versión del paquete/);
  git(cwd, "commit", "--quiet", "-am", "An unrelated version");
  writeFileSync(join(cwd, "package.json"), '{"version":"2.0.0"}');
  assert.match(verify("2.0.0", "v2.0.0", stable).stderr, /checkout debe coincidir/);
  git(cwd, "commit", "--quiet", "-am", "A tag outside the stable branch");
  git(cwd, "tag", "v2.0.0-rc.2");
  assert.match(verify("2.0.0-rc.2", "v2.0.0-rc.2", candidate).stderr, /queda fuera/);
});
