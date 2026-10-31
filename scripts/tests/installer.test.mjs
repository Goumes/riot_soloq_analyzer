import assert from "node:assert/strict";
import test from "node:test";
import { nextVersion } from "../release-plan.mjs";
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
