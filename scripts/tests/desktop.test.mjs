import assert from "node:assert/strict";
import test from "node:test";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  rmSync,
  unlinkSync,
} from "node:fs";
import { tmpdir, hostname } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import {
  codexExecutable,
  npmCommand,
  pythonExecutable,
} from "../node-runtime.mjs";
import { projectLease } from "../project-lease.mjs";
import { fingerprints, preparationPlan } from "../desktop-plan.mjs";

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "soloq native space "));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (file, body = "") => {
    mkdirSync(join(root, file, ".."), { recursive: true });
    writeFileSync(join(root, file), body);
    return join(root, file);
  };
  put("package.json", "{}");
  return { root, put };
}
test("npm invokes JavaScript directly and preserves paths with spaces without a shell", (t) => {
  const { root, put } = fixture(t);
  const cli = put(
    "Node runtime/npm-cli.js",
    "console.log(JSON.stringify(process.argv.slice(2)))",
  );
  const invocation = npmCommand({
    env: { npm_execpath: cli },
    platform: "win32",
  });
  const result = spawnSync(
    invocation.command,
    [...invocation.args, "ci", "--prefix", join(root, "my app")],
    { encoding: "utf8" },
  );
  assert.equal(result.status, 0);
  assert.deepEqual(JSON.parse(result.stdout), [
    "ci",
    "--prefix",
    join(root, "my app"),
  ]);
});
test("Windows resolves the native Codex executable and keeps its Python environment separate", (t) => {
  const { root, put } = fixture(t);
  put("node_modules/@openai/codex-win32-x64/package.json", "{}");
  const native = put(
    "node_modules/@openai/codex-win32-x64/vendor/x86_64-pc-windows-msvc/bin/codex.exe",
  );
  assert.equal(
    codexExecutable(root, { platform: "win32", arch: "x64", override: null }),
    native,
  );
  assert.throws(
    () => codexExecutable(root, { platform: "win32", override: "codex.cmd" }),
    /nativo/,
  );
  assert.notEqual(
    pythonExecutable(root, "win32"),
    pythonExecutable(root, "linux"),
  );
});
test("an active installation cannot be modified by a second launch; owned child commands share the lease", (t) => {
  const { root } = fixture(t);
  const owner = projectLease(root, { inherited: null });
  t.after(() => owner.release());
  assert.throws(
    () => projectLease(root, { inherited: null }),
    /ya está abierto/,
  );
  const inherited = projectLease(root, { inherited: owner.id });
  inherited.release();
  assert.throws(
    () => projectLease(root, { inherited: null }),
    /ya está abierto/,
  );
  owner.release();
  const again = projectLease(root, { inherited: null });
  again.release();
});
test("an abandoned same-host lease can be recovered without requiring manual deletion", (t) => {
  const { root, put } = fixture(t);
  put(
    ".runtime/application.lock",
    JSON.stringify({
      id: "abandoned",
      pid: 99999999,
      host: hostname(),
      platform: process.platform,
    }),
  );
  const lease = projectLease(root, { inherited: null });
  assert.notEqual(lease.id, "abandoned");
  lease.release();
});
test("desktop launch prepares once, rebuilds source updates and never fingerprints credentials", (t) => {
  const { root, put } = fixture(t);
  put("package-lock.json", "{}");
  put("web/package-lock.json", "{}");
  put("pyproject.toml", "[project]");
  put("web/app/page.tsx", "source v1");
  put("web/.dev.vars", "private v1");
  put("node_modules/@openai/codex-win32-x64/package.json", "{}");
  put(
    "node_modules/@openai/codex-win32-x64/vendor/x86_64-pc-windows-msvc/bin/codex.exe",
  );
  put(".venv-windows/Scripts/python.exe");
  put("web/node_modules/wrangler/bin/wrangler.js");
  put("web/dist/server/wrangler.json", "{}");
  const options = { platform: "win32", arch: "x64" };
  const original = fingerprints(root, options);
  assert.deepEqual(preparationPlan(root, null, original, "win32"), ["setup"]);
  assert.deepEqual(preparationPlan(root, original, original, "win32"), []);
  put("web/.dev.vars", "private v2");
  assert.deepEqual(fingerprints(root, options), original);
  put("web/app/page.tsx", "source v2");
  assert.deepEqual(
    preparationPlan(root, original, fingerprints(root, options), "win32"),
    ["build"],
  );
  put("web/package-lock.json", '{"changed":true}');
  assert.deepEqual(
    preparationPlan(root, original, fingerprints(root, options), "win32"),
    ["setup"],
  );
  unlinkSync(join(root, ".venv-windows/Scripts/python.exe"));
  assert.deepEqual(preparationPlan(root, original, original, "win32"), [
    "setup",
  ]);
  assert.equal(readFileSync(join(root, "web/.dev.vars"), "utf8"), "private v2");
});
