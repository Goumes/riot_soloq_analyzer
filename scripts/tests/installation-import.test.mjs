import assert from "node:assert/strict";
import test from "node:test";
import { importInstallation } from "../../desktop/app/import-installation.mjs";

function fixture(failAt) {
  const calls = [];
  const services = {
    url: "http://127.0.0.1:5200",
    async nativeCommand(operation) {
      calls.push(operation);
      if (operation === failAt)
        throw new Error("Selecciona una copia con datos.");
      return JSON.stringify({ accounts: 2, matches: 85 });
    },
    async stop() {
      calls.push("stop");
    },
    async start() {
      calls.push("start");
    },
  };
  let result;
  return {
    calls,
    get result() {
      return result;
    },
    run: () =>
      importInstallation({
        services,
        source: "C:/Legacy folder/web",
        reload: async (url) => {
          assert.equal(url, services.url);
          calls.push("reload");
        },
        showResult: async (options) => {
          result = options;
          calls.push("result");
        },
      }),
  };
}
test("an invalid folder leaves the current services and renderer running", async () => {
  const f = fixture("inspect-import");
  await assert.rejects(f.run(), /copia con datos/);
  assert.deepEqual(f.calls, ["inspect-import"]);
});
test("a failed migration restores services and displays its error after reloading", async () => {
  const f = fixture("import");
  assert.deepEqual(await f.run(), { ok: false });
  assert.deepEqual(f.calls, [
    "inspect-import",
    "stop",
    "import",
    "start",
    "reload",
    "result",
  ]);
  assert.equal(f.result.type, "error");
  assert.match(f.result.message, /copia con datos/);
});
test("successful import reports counts with the new application origin already loaded", async () => {
  const f = fixture();
  assert.deepEqual(await f.run(), { ok: true });
  assert.deepEqual(f.calls, [
    "inspect-import",
    "stop",
    "import",
    "start",
    "reload",
    "result",
  ]);
  assert.equal(f.result.type, "info");
  assert.equal(f.result.message, "2 cuentas y 85 partidas importadas.");
});
