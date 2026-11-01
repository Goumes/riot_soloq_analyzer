import assert from "node:assert/strict";
import test from "node:test";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { InstalledServices } from "../../desktop/app/services.mjs";
import { getFileMatchers, copyFiles } from "app-builder-lib/out/fileMatcher.js";
import yaml from "js-yaml";
import { hasProductChanges, nextVersion } from "../release-plan.mjs";
import {
  externalURL,
  officialLoginURL,
  trustedSender,
} from "../../desktop/app/security.mjs";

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

test("native ChatGPT sign-in opens only official HTTPS pages without URL credentials", () => {
  for (const url of [
    "https://auth.openai.com/authorize?state=synthetic",
    "https://chatgpt.com/auth/login",
  ])
    assert.equal(officialLoginURL(url), true);
  for (const url of [
    "https://openai.com.evil.test",
    "https://person:secret@auth.openai.com",
    "file:///C:/Windows/cmd.exe",
    "http://auth.openai.com",
  ])
    assert.equal(officialLoginURL(url), false);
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

test("a stopped internal service is recovered once on its original port and closing prevents respawn", async (t) => {
  const data = mkdtempSync(join(tmpdir(), "soloq recovery "));
  const service = new InstalledServices({ data });
  t.after(async () => {
    await service.stop();
    rmSync(data, { recursive: true, force: true });
  });
  const listener = createServer();
  await new Promise((resolve) => listener.listen(0, "127.0.0.1", resolve));
  const port = listener.address().port;
  await new Promise((resolve) => listener.close(resolve));
  const file = join(data, "fake-service.cjs");
  writeFileSync(
    file,
    "require('node:http').createServer((req,res)=>res.end('ready')).listen(Number(process.argv[2]),'127.0.0.1')",
  );
  service.healthURLs = { coach: `http://127.0.0.1:${port}/health` };
  const original = service.spawn(
    process.execPath,
    [file, String(port)],
    process.env,
    data,
    "coach",
  );
  await service.ready(service.healthURLs.coach, original);
  await service.terminate(original);
  const results = await Promise.all([
    service.recoverService("coach"),
    service.recoverService("coach"),
  ]);
  assert.deepEqual(results, [true, true]);
  assert.notEqual(service.persistent.get("coach").child.pid, original.pid);
  assert.equal(service.children.size, 1);
  assert.equal(await service.healthy("coach"), true);
  await service.stop();
  assert.equal(service.children.size, 0);
  assert.equal(await service.recoverService("coach"), false);
});

test("repeated internal startup failures are bounded and notify once instead of looping", async () => {
  let notifications = 0;
  const service = new InstalledServices({ onFailure: () => notifications++ });
  service.persistent.set("coach", { child: null });
  service.spawn = () => {
    throw new Error("synthetic unavailable runtime");
  };
  for (let i = 0; i < 5; i++)
    assert.equal(await service.recoverService("coach"), false);
  assert.equal(notifications, 1);
  await service.stop();
});

test("skipped retries do not keep the automatic recovery cooldown alive forever", async (t) => {
  let time = 1000;
  t.mock.method(Date, "now", () => time);
  const service = new InstalledServices({});
  service.persistent.set("coach", { child: null });
  let starts = 0;
  service.spawn = () => {
    starts++;
    throw new Error("synthetic unavailable runtime");
  };
  for (let i = 0; i < 3; i++) await service.recoverService("coach");
  for (let i = 0; i < 5; i++) {
    time += 10000;
    await service.recoverService("coach");
  }
  assert.equal(starts, 3);
  time = 62000;
  await service.recoverService("coach");
  assert.equal(starts, 4);
  await service.stop();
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

test("installer resource copying retains the complete server dependency tree", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "soloq package resources "));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const source = join(root, ".build/web/node_modules/wrangler");
  mkdirSync(join(source, "bin"), { recursive: true });
  mkdirSync(join(source, "node_modules/nested"), { recursive: true });
  writeFileSync(join(source, "bin/wrangler.js"), "bundled server entry");
  writeFileSync(
    join(source, "node_modules/nested/index.js"),
    "nested dependency",
  );
  const config = yaml.load(
    readFileSync(
      new URL("../../desktop/electron-builder.yml", import.meta.url),
      "utf8",
    ),
  );
  const target = join(root, "packaged/resources");
  const matchers = getFileMatchers(
    {
      extraResources: config.extraResources.filter((entry) =>
        entry.to.startsWith("web"),
      ),
    },
    "extraResources",
    target,
    {
      defaultSrc: root,
      macroExpander: (value) => value,
      globalOutDir: join(root, "packaged"),
      customBuildOptions: {},
    },
  );
  await copyFiles(matchers);
  assert.equal(
    readFileSync(
      join(target, "web/node_modules/wrangler/bin/wrangler.js"),
      "utf8",
    ),
    "bundled server entry",
  );
  assert.equal(
    readFileSync(
      join(target, "web/node_modules/wrangler/node_modules/nested/index.js"),
      "utf8",
    ),
    "nested dependency",
  );
});
