import assert from "node:assert/strict";
import test from "node:test";
import {
  listenOnReturn,
  reviewingReplay,
  type CheckResult,
} from "../lib/client/history-return.ts";

test("return requires a minute away, visibility and focus, with one delayed retry", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const host = new EventTarget();
  let focused = true;
  const page = Object.assign(new EventTarget(), {
    visibilityState: "visible" as DocumentVisibilityState,
    hasFocus: () => focused,
  });
  const emit = (name: string) => host.dispatchEvent(new Event(name));
  function visibility(state: DocumentVisibilityState) {
    page.visibilityState = state;
    page.dispatchEvent(new Event("visibilitychange"));
  }
  let checks = 0;
  let result: CheckResult = "empty";
  const messages: string[] = [];
  const connect = () =>
    listenOnReturn(
      async () => {
        checks++;
        return result;
      },
      (m) => messages.push(m),
      host,
      page,
    );
  const tick = async (ms: number) => {
    await new Promise<void>((r) => setImmediate(r));
    t.mock.timers.tick(ms);
    await new Promise<void>((r) => setImmediate(r));
  };
  const away = async () => {
    emit("blur");
    await tick(60000);
    emit("focus");
  };
  const first = connect();
  await tick(70000);
  emit("focus");
  emit("blur");
  await tick(59999);
  emit("focus");
  emit("blur");
  await tick(30000);
  visibility("hidden");
  await tick(30000);
  emit("focus");
  focused = false;
  visibility("visible");
  assert.equal(checks, 0);
  focused = true;
  emit("focus");
  emit("focus");
  visibility("visible");
  await tick(59999);
  assert.equal(checks, 1);
  result = "new";
  await tick(1);
  assert.equal(checks, 2);
  result = { pause: 120 };
  await away();
  await tick(119999);
  assert.equal(checks, 3);
  result = "empty";
  await tick(1);
  await tick(120000);
  assert.equal(checks, 4);
  assert.equal(messages.length, 1);
  await away();
  await tick(1);
  first.manualSuccess();
  await tick(60000);
  assert.equal(checks, 5);
  result = "busy";
  await away();
  await tick(60000);
  assert.equal(checks, 6);
  result = "empty";
  await away();
  await tick(1);
  visibility("hidden");
  await tick(60000);
  assert.equal(checks, 7);
  visibility("visible");
  first.close();
  await tick(60000);
  await away();
  assert.equal(checks, 8);
  const second = connect();
  await away();
  await tick(1);
  emit("pagehide");
  await tick(60000);
  assert.equal(checks, 9);
  second.close();
});

test("a result arriving after the profile was detached cannot schedule a retry", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  const host = new EventTarget();
  const page = Object.assign(new EventTarget(), {
    visibilityState: "visible" as const,
    hasFocus: () => true,
  });
  const pending = Promise.withResolvers<CheckResult>();
  let checks = 0;
  const listener = listenOnReturn(
    () => {
      checks++;
      return pending.promise;
    },
    () => assert.fail(),
    host,
    page,
  );
  host.dispatchEvent(new Event("blur"));
  t.mock.timers.tick(60000);
  host.dispatchEvent(new Event("focus"));
  listener.close();
  pending.resolve("empty");
  await new Promise<void>((r) => setImmediate(r));
  t.mock.timers.tick(60000);
  assert.equal(checks, 1);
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

test("una repetición vinculada cancela reintentos y excluye la vuelta incluso tras desconexión", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const host = new EventTarget();
  const page = Object.assign(new EventTarget(), {
    visibilityState: "visible" as const,
    hasFocus: () => true,
  });
  let calls = 0;
  const listener = listenOnReturn(
    async () => {
      calls++;
      return "empty";
    },
    () => {},
    host,
    page,
  );
  const leave = () => {
    host.dispatchEvent(new Event("blur"));
    t.mock.timers.tick(70000);
  };
  const resume = () => host.dispatchEvent(new Event("focus"));
  leave();
  resume();
  await new Promise((r) => setImmediate(r));
  assert.equal(calls, 1);
  reviewingReplay(true, host);
  t.mock.timers.tick(70000);
  leave();
  resume();
  leave();
  reviewingReplay(false, host);
  leave();
  resume();
  t.mock.timers.tick(70000);
  assert.equal(calls, 1);
  leave();
  resume();
  assert.equal(calls, 2);
  listener.close();
});
