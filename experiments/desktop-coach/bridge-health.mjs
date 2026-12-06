import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startCoachProvider } from "../../desktop/coach-provider.mjs";

const directory = await mkdtemp(join(tmpdir(), "soloq-coach-bridge-health-"));
try {
  const bridge = await startCoachProvider(new URL("http://127.0.0.1:33677/"), directory);
  assert(bridge, "El proceso Python del Coach no se inició.");
  try {
    assert(await fetch(new URL("health", bridge.url)).then((result) => result.ok));
    const forbidden = await fetch(new URL("status", bridge.url));
    assert.equal(forbidden.status, 401);
    await forbidden.body?.cancel();
  } finally {
    await bridge.close();
  }
  await assert.rejects(fetch(new URL("health", bridge.url)));
  console.log("Puerto efímero, autenticación del puente y cierre verificados.");
} finally {
  await rm(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}
