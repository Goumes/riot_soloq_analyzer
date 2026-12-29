import { execFile } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { connectLeagueStatus } from "./league-client.mjs";

const script = fileURLToPath(
  new URL("./check-replay-connection.ps1", import.meta.url),
);

// This comparison is not a playback capability. No match ID is available from the game.
export async function replayStatus(client, opening, signal) {
  const config = await client.call("config", signal);
  signal.throwIfAborted();
  if (
    config?.isLoggedIn !== true ||
    config.isPatching !== false ||
    config.isReplaysEnabled !== true ||
    config.isPlayingReplay !== true ||
    config.isPlayingGame !== false
  )
    return "mode";
  if (config.gameVersion !== opening.version) return "changedVersion";
  if ((await client.call("phase", signal)) !== "None") return "mode";
  signal.throwIfAborted();
}

function fileTime(ms) {
  return String((BigInt(ms) + 11644473600000n) * 10000n);
}

export function launchEnvironment({ sent, observed, identity, version }) {
  if (
    !Number.isSafeInteger(sent) ||
    !Number.isSafeInteger(observed) ||
    sent > observed ||
    observed - sent > 30000
  )
    return;
  return {
    SOLOQ_EXPECTED_VERSION: version,
    SOLOQ_CLIENT_PID: identity.pid,
    SOLOQ_CLIENT_STARTED: identity.started,
    SOLOQ_SENT: fileTime(sent),
    SOLOQ_OBSERVED_END: fileTime(observed + 1),
  };
}

export function connectionCheck(
  run = promisify(execFile),
  settings,
  connect = connectLeagueStatus,
) {
  let busy = false;
  return async (signal, target) => {
    if (busy || signal.aborted) return "unavailable";
    busy = true;
    let client;
    let stop = signal;
    try {
      const opening = settings?.openingFor(target);
      const shell = join(
        process.env.SystemRoot ?? "C:\\Windows",
        "System32",
        "WindowsPowerShell",
        "v1.0",
        "powershell.exe",
      );
      const args = ["-NoProfile", "-NonInteractive", "-File", script];
      let env;
      if (opening) {
        stop = AbortSignal.any([
          signal,
          opening.controller.signal,
          AbortSignal.timeout(45000),
        ]);
        stop.throwIfAborted();
        const launch = launchEnvironment(opening);
        if (!launch) return "launchProcess";
        const peer = await connect(opening.identity, stop);
        client = peer.client;
        stop.throwIfAborted();
        const blocked = await replayStatus(client, opening, stop);
        if (blocked) return blocked;
        args.push("-Linked");
        env = { ...process.env, ...launch, SOLOQ_GAME_DIR: peer.root };
      }
      const { stdout } = await run(shell, args, {
        timeout: opening ? 22000 : 15000,
        windowsHide: true,
        signal: stop,
        maxBuffer: 4096,
        env,
      });
      stop.throwIfAborted();
      const result = stdout.trim();
      if (opening) {
        const blocked = await replayStatus(client, opening, stop);
        stop.throwIfAborted();
        if (settings.openingFor(target) !== opening) return "unavailable";
        if (blocked) return blocked;
        if (
          [
            "linkedTls",
            "launchProcess",
            "imageUnknown",
            "imageMismatch",
            "versionFile",
            "versionFormat",
            "versionMismatch",
          ].includes(result)
        )
          return result;
      } else if (["tls", "noListener", "listenerPresent"].includes(result))
        return result;
      return /^(process|elevated|connection|owner|certificate|gameNoListener|listenerUnknown|otherListener|gameOnIpv6)$/.test(
        result,
      )
        ? result
        : "unavailable";
    } catch {
      return "unavailable";
    } finally {
      busy = false;
      client?.close();
    }
  };
}
