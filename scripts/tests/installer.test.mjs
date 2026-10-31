import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { InstalledServices } from "../../desktop/app/services.mjs";
import { hasProductChanges, nextVersion } from "../release-plan.mjs";
import { externalURL, trustedSender } from "../../desktop/app/security.mjs";

test("release versions distinguish new features, fixes and breaking changes", () => {
  assert.equal(nextVersion(null, "1.1.0", []), "1.1.0");
  assert.equal(
    nextVersion("1.1.0", "1.1.0", ["fix: retain accounts"]),
    "1.1.1",
  );
  assert.equal(nextVersion("1.1.0", "1.1.0", ["feat: add training"]), "1.2.0");
  assert.equal(
    nextVersion("1.1.0", "1.1.0", ["feat!: replace format"]),
    "2.0.0",
  );
  assert.equal(
    nextVersion("1.1.0", "1.1.0", [
      "refactor: change\n\nBREAKING CHANGE: format",
    ]),
    "2.0.0",
  );
  assert.equal(nextVersion("1.1.0", "1.1.0", [], "minor"), "1.2.0");
  assert.throws(() => nextVersion("1.1.0", "1.1.0", [], "invalid"));
});
test("native settings accept IPC only from the current application main frame", () => {
  const mainFrame = { url: "http://127.0.0.1:5234/#data" };
  const window = { webContents: { mainFrame } };
  const event = { sender: window.webContents, senderFrame: mainFrame };
  assert.equal(trustedSender(event, window, "http://127.0.0.1:5234"), true);
  assert.equal(
    trustedSender({ ...event, sender: {} }, window, "http://127.0.0.1:5234"),
    false,
  );
  assert.equal(
    trustedSender(
      { ...event, senderFrame: { url: mainFrame.url } },
      window,
      "http://127.0.0.1:5234",
    ),
    false,
  );
  assert.equal(trustedSender(event, window, "https://example.com"), false);
});
test("external links cannot launch local programs or javascript", () => {
  assert.equal(
    externalURL(
      "https://github.com/Goumes/riot_soloq_analyzer/releases/latest",
    ),
    true,
  );
  for (const url of [
    "file:///C:/Windows/cmd.exe",
    "javascript:alert(1)",
    "http://example.com",
    "ms-settings:privacy",
    "https://name:pass@example.com",
  ])
    assert.equal(externalURL(url), false, url);
});

test("startup and native-task diagnostics redact private configuration values", async (t) => {
  const data = mkdtempSync(join(tmpdir(), "soloq private diagnostics "));
  t.after(() => rmSync(data, { recursive: true, force: true }));
  mkdirSync(join(data, "web"));
  const token = randomUUID() + randomUUID();
  const key = ["RGAPI", randomUUID()].join("-");
  writeFileSync(
    join(data, "web/.dev.vars"),
    `SOLOQ_COACH_BRIDGE_TOKEN=${JSON.stringify(token)}\nRIOT_API_KEY=${JSON.stringify(key)}\n`,
  );
  const service = new InstalledServices({ data, native: process.execPath });
  service.output = `Runtime failed: ${token} / ${key}`;
  const result = service.diagnostics();
  assert.ok(result.includes("Runtime failed"));
  assert.ok(!result.includes(token) && !result.includes(key));
  const fake = join(data, "native-error.cjs");
  writeFileSync(
    fake,
    "console.error(require('node:fs').readFileSync(require('node:path').join(process.argv[3],'web/.dev.vars'),'utf8'));process.exit(1)",
  );
  await assert.rejects(
    service.nativeCommand(fake),
    (error) => !error.message.includes(token) && !error.message.includes(key),
  );
  assert.equal(service.children.size, 0);
});

test("closing the app also stops an in-progress native migration task", async (t) => {
  const data = mkdtempSync(join(tmpdir(), "soloq owned task "));
  t.after(() => rmSync(data, { recursive: true, force: true }));
  const fake = join(data, "native-wait.cjs");
  writeFileSync(fake, "setInterval(()=>{},1000)");
  const service = new InstalledServices({ data, native: process.execPath });
  const task = service.nativeCommand(fake).catch(() => {});
  assert.equal(service.children.size, 1);
  await service.stop();
  await task;
  assert.equal(service.children.size, 0);
});

test("documentation, CI and test-only pushes do not publish another installer", () => {
  assert.equal(hasProductChanges(null, ["ci: prepare releases"]), true);
  assert.equal(
    hasProductChanges("v1.1.0", [
      "ci: harden pipeline",
      "test: cover startup",
      "style: format text",
      "docs(windows): clarify migration",
    ]),
    false,
  );
  assert.equal(
    hasProductChanges("v1.1.0", ["test: coverage", "fix: retain training"]),
    true,
  );
  assert.equal(
    hasProductChanges("v1.1.0", ["chore(deps): update bundled runtime"]),
    true,
  );
});
