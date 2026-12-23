import { createHash, randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdir, realpath } from "node:fs/promises";
import { createServer } from "node:net";
import { join } from "node:path";
import { childProcess, terminate, waitForExit } from "../scripts/processes.mjs";
import { startCoachProvider } from "./coach-provider.mjs";
import { withLocalService } from "./local-service.mjs";
import { createRiotSyncSession, readRiotSyncConfiguration } from "./riot-sync-session.mjs";
import { readRiotCredential } from "./riot-credential.mjs";

const [directory, executable, mode] = process.argv.slice(2);
const installed = mode === "--installed";
if (process.platform !== "win32" || process.arch !== "x64" || !process.connected)
  throw new Error("Abre el candidato con node desktop/run.mjs candidate en Windows x64.");
const disconnected = once(process, "disconnect");
const webviewData = join(directory, "webview");
await mkdir(webviewData, { recursive: true });
const fingerprint = createHash("sha256")
  .update((await realpath(directory)).toLowerCase())
  .digest("hex").slice(0, 24);

// Hold the reservation until the native window and SQLite have both closed.
const instance = createServer((socket) => socket.destroy());
instance.listen(String.raw`\\.\pipe\soloq-lab-${fingerprint}`);
try {
  await once(instance, "listening");
} catch (error) {
  if (error.code === "EADDRINUSE")
    throw new Error("Este candidato ya está abierto para el perfil local.");
  throw error;
}

try {
  if (process.connected) {
    const session = randomBytes(32).toString("hex");
    const syncConfig = installed ? await readRiotSyncConfiguration() : undefined;
    const riotSync = syncConfig && createRiotSyncSession(syncConfig, directory);
    const riotKey = syncConfig !== undefined ? undefined : await readRiotCredential(directory);
    const settings = installed ? undefined : (await import("./replay-launch.mjs")).withReplayLaunch(
      (await import("./replay-settings.mjs")).replaySettings(directory),
    );
    const checkReplay = installed ? undefined : (await import("./replay-connection.mjs")).connectionCheck(undefined, settings);
    const replay = installed ? undefined : (await import("./replay-playback.mjs")).candidateReplay(settings);
    await withLocalService(directory, session, async (url) => {
      if (!process.connected) return;
      console.log(`SoloQ Lab · ${url.href} · PID ${process.pid}`);
      const native = childProcess(executable, installed ? ["--installed-host"] : [], {
        env: {
          ...process.env,
          SOLOQ_DESKTOP_LOCAL_URL: url.href,
          SOLOQ_DESKTOP_PERSISTENT: "1",
          SOLOQ_DESKTOP_SESSION: session,
          SOLOQ_DESKTOP_WEBVIEW_DATA_DIR: webviewData,
        },
      });
      try {
        const result = await Promise.race([waitForExit(native), disconnected.then(() => null)]);
        if (result && result.code !== 0)
          throw new Error(`El host del candidato terminó con ${result.code ?? result.signal}.`);
      } finally {
        await terminate(native);
      }
    }, { riotKey, riotSync, checkReplay, settings, replay, startCoach: (app, { signal }) => startCoachProvider(app, directory, { installed, signal }) });
  }
} finally {
  await new Promise((done) => instance.close(done));
  if (process.connected) process.disconnect();
}
