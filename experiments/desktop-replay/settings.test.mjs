import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtemp,
  realpath,
  mkdir,
  readFile,
  writeFile,
  rm,
  link,
  unlink,
} from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  replaySetting,
  replaySettings,
} from "../../desktop/replay-settings.mjs";

const target = { profile: "test", match: "match" };
function run(host, action = "start", token = "one", scope = target) {
  return host.execute(
    scope,
    { action, token },
    new AbortController().signal,
    host.generation,
  );
}
async function fixture(t, content) {
  // Windows may expose TEMP through a short name or a redirected directory.
  // Use the canonical location of our own fixture, never relax the host guard.
  const root = await realpath(
    await mkdtemp(join(process.env.RUNNER_TEMP || tmpdir(), "soloq-cfg-")),
  );
  await mkdir(join(root, "Config"));
  await mkdir(join(root, "Game"));
  await writeFile(join(root, "Game", "League of Legends.exe"), "synthetic");
  const file = join(root, "Config", "game.cfg");
  await writeFile(file, content);
  let status = "closed";
  const make = () =>
    replaySettings(
      root,
      async () => root,
      async () => status,
    );
  const host = make();
  t.after(async () => {
    await host.close();
    await rm(root, { recursive: true, force: true });
  });
  return {
    host,
    make,
    file,
    set: (s) => {
      status = s;
    },
    read: () => readFile(file, "utf8"),
  };
}

test("mantiene BOM, comentarios, formato y el resto de secciones", () => {
  const text =
    "\ufeff[General]\r\n  eNaBlErEpLaYaPi = 0 ; comment\r\n[Video]\r\nEnableReplayApi=0\r\nX=á";
  const edited = replaySetting(Buffer.from(text)).change("on");
  assert.equal(edited.toString(), text.replace("0 ;", "1 ;"));
  assert.equal(replaySetting(edited).change("off").toString(), text);
  for (const sample of [
    "[Other]\n",
    "[General]\nEnableReplayApi=2",
    "[General]\nEnableReplayApi=0\nEnableReplayApi=0",
    "[General]\n[General]",
    "[General]\nX=\0",
  ])
    assert.throws(() => replaySetting(Buffer.from(sample)));
});
test("la opción ya activa se conserva y no se cambia con el juego abierto", async (t) => {
  const before = "[General]\nEnableReplayApi=1\n";
  const { host, set, read } = await fixture(t, before);
  set("running");
  assert.equal(await run(host), "running");
  set("closed");
  assert.equal(await run(host), "already");
  assert.equal(await run(host, "finish"), "unchanged");
  assert.equal(await read(), before);
});
test("prepara una sola revisión y conserva cambios independientes al terminar", async (t) => {
  const before = "[General]\r\nEnableReplayApi=0\r\nVolume=70\r\n";
  const { host, file, read } = await fixture(t, before);
  assert.deepEqual(await Promise.all([run(host), run(host, "start", "two")]), [
    "enabled",
    "busy",
  ]);
  assert.equal(await run(host, "finish", "old"), "unavailable");
  assert.equal(
    await run(host, "finish", "one", { ...target, profile: "other" }),
    "unavailable",
  );
  assert.equal(await read(), before.replace("Api=0", "Api=1"));
  await writeFile(file, (await read()).replace("70", "80"));
  assert.equal(await run(host, "finish"), "restored");
  assert.equal(await read(), before.replace("70", "80"));
});
test("restaura una clave ausente al cambiar perfil o cerrar", async (t) => {
  const before = "[General]\nOther=1";
  const { host, read } = await fixture(t, before);
  for (const action of ["reset", "close"]) {
    assert.equal(await run(host), "enabled");
    assert.equal(await read(), "[General]\nEnableReplayApi=1\nOther=1");
    assert.equal(await host[action](), "restored");
    assert.equal(await read(), before);
  }
});
test("recupera tras interrupción y espera si el juego sigue abierto", async (t) => {
  const before = "[General]\nEnableReplayApi=0";
  const { host, make, set, read } = await fixture(t, before);
  assert.equal(await run(host), "enabled");
  set("running");
  const next = make();
  assert.equal(await next.reset(), "pending");
  assert.equal(await read(), before.replace("0", "1"));
  set("closed");
  assert.equal(await next.reset(), "restored");
  assert.equal(await read(), before);
  await next.close();
});
test("no sobrescribe otra edición de la clave ni un archivo enlazado", async (t) => {
  const before = "[General]\nEnableReplayApi=0";
  const { host, file, read } = await fixture(t, before);
  await link(file, file + ".other");
  assert.equal(await run(host), "unavailable");
  assert.equal(await read(), before);
  await unlink(file + ".other");
  assert.equal(await run(host), "enabled");
  const changed = "[General]\nEnableReplayApi=1 ; external";
  await writeFile(file, changed);
  assert.equal(await host.reset(), "conflict");
  assert.equal(await read(), changed);
});

test("una salida adelantada invalida solo la preparación correspondiente", async (t) => {
  const before = "[General]\nEnableReplayApi=0";
  const { host, read } = await fixture(t, before);
  assert.equal(await run(host, "finish", "old"), "unavailable");
  assert.equal(await run(host, "start", "old"), "unavailable");
  assert.equal(await read(), before);
  assert.equal(await run(host, "start", "new"), "enabled");
  assert.equal(await run(host, "finish", "old"), "unavailable");
  assert.equal(await run(host, "finish", "new"), "restored");
  assert.equal(await read(), before);
});
