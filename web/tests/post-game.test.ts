import assert from "node:assert/strict";
import test from "node:test";
import {
  listenAfterGame,
  type CheckResult,
  type StopSource,
} from "../lib/client/post-game.ts";

test("post-game preference off, duplicates, delayed result, shared pause, manual success, switch and failure", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let listens = 0,
    stops = 0,
    checks = 0;
  let signal!: (id: string) => void, fail!: () => void;
  const messages: string[] = [];
  const source: StopSource = (emit, error) => {
    listens++;
    signal = emit;
    fail = error;
    return () => {
      stops++;
    };
  };
  let result: CheckResult = "empty";
  const connect = (enabled = true) =>
    listenAfterGame(
      source,
      enabled,
      async () => {
        checks++;
        return result;
      },
      (m) => messages.push(m),
    );
  const tick = async (ms: number) => {
    await new Promise<void>((r) => setImmediate(r));
    t.mock.timers.tick(ms);
    await new Promise<void>((r) => setImmediate(r));
  };
  connect(false).close();
  assert.equal(listens, 0);
  const first = connect();
  signal("A");
  signal("A");
  await tick(59999);
  assert.equal(checks, 1);
  result = "new";
  await tick(1);
  signal("A");
  assert.equal(checks, 2);
  result = { pause: 120 };
  signal("B");
  await tick(119999);
  assert.equal(checks, 3);
  result = "empty";
  await tick(1);
  await tick(120000);
  assert.equal(checks, 4);
  assert.equal(messages.length, 1);
  signal("C");
  await tick(1);
  first.manualSuccess();
  await tick(60000);
  assert.equal(checks, 5);
  result = "busy";
  signal("D");
  await tick(60000);
  assert.equal(checks, 6);
  result = "empty";
  signal("E");
  first.close();
  await tick(60000);
  assert.equal(checks, 7);
  const second = connect();
  signal("F");
  await tick(1);
  fail();
  await tick(60000);
  assert.equal(checks, 8);
  assert.equal(stops, 2);
  second.close();
  assert.equal(stops, 2);
  assert.match(messages.at(-1)!, /manualmente/);
});

test("startup claims once across remounts and distinguishes linking from switching or restoring", async (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "window", previous);
    else Reflect.deleteProperty(globalThis, "window");
  });
  for (const mode of ["open", "link", "switch", "restore"]) {
    const { claimHistoryStart, profileNavigation } = await import(
      "../lib/client/history-start.ts?" + mode
    );
    const history = {
      state: mode === "open" ? null : profileNavigation("A", mode === "link"),
      replaceState(state: null) {
        this.state = state;
      },
    };
    Object.defineProperty(globalThis, "window", {
      value: { history },
      configurable: true,
    });
    assert.equal(
      claimHistoryStart("A"),
      mode === "open" || mode === "link" ? mode : undefined,
    );
    assert.equal(claimHistoryStart("A"), undefined);
    assert.equal(claimHistoryStart("B"), undefined);
  }
});
