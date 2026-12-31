import { setTimeout as delay } from "node:timers/promises";
import { ClientError, connectLeague } from "./league-client.mjs";

const regions = {
  BR1: "BR",
  EUN1: "EUNE",
  EUW1: "EUW",
  JP1: "JP",
  KR: "KR",
  LA1: "LA1",
  LA2: "LA2",
  ME1: "ME",
  NA1: "NA",
  OC1: "OC",
  RU: "RU",
  SG2: "SG",
  TR1: "TR",
  TW2: "TW",
  VN2: "VN",
};

function scope(target) {
  const match = /^([A-Z]{2,4}\d?)_([1-9]\d{0,15})$/.exec(target.match);
  if (
    !match ||
    !Object.hasOwn(regions, match[1]) ||
    match[1] !== target.platform?.toUpperCase() ||
    !Number.isSafeInteger(Number(match[2])) ||
    !/^[^#]+#[^#]+$/.test(target.riotId)
  )
    return;
  return { platform: match[1], id: match[2] };
}

function metadataFields({ version, gameType, queue, end }) {
  if (
    typeof version !== "string" ||
    !/^\d{1,3}(?:\.\d{1,8}){1,4}$/.test(version) ||
    !["MATCHED_GAME", "CUSTOM_GAME", "TUTORIAL_GAME"].includes(gameType) ||
    !Number.isSafeInteger(queue) ||
    queue < 0 ||
    queue > 65535 ||
    !Number.isSafeInteger(end) ||
    end <= 0 ||
    end > Date.now()
  )
    return;
  return { gameVersion: version, gameType, queueId: queue, gameEnd: end };
}

async function preflight(call, target, platform) {
  const region = (await call("region"))?.region?.toUpperCase();
  if (region !== platform && region !== regions[platform]) return "region";
  const current = await call("account");
  if (
    typeof current?.gameName !== "string" ||
    typeof current?.tagLine !== "string" ||
    !current.gameName ||
    !current.tagLine
  )
    return "accountUnknown";
  if (
    (current.gameName + "#" + current.tagLine)
      .normalize("NFC")
      .toLowerCase() !== target.riotId.normalize("NFC").toLowerCase()
  )
    return "account";
  const config = await call("config");
  if (
    config?.isLoggedIn !== true ||
    config.isPatching !== false ||
    config.isReplaysEnabled !== true
  )
    return "clientBusy";
  if (
    config.isPlayingGame !== false ||
    config.isPlayingReplay !== false ||
    !["None", "Lobby"].includes(await call("phase"))
  )
    return "running";
}

async function available(call, target, platform, id, wait) {
  let requested = false;
  let created = false;
  for (let attempt = 0; attempt < 32; attempt++) {
    if (attempt) await wait();
    const meta = await call("metadata");
    if (meta === null && !created && !requested) {
      const fields = metadataFields(target);
      if (!fields) return "metadata";
      const error = await preflight(call, target, platform);
      if (error) return error;
      await call("create", fields);
      created = true;
      continue;
    }
    if (!meta || ![id, Number(id)].includes(meta.gameId)) return "metadata";
    switch (meta.state) {
      case "watch":
        return "ready";
      case "incompatible":
        return "incompatible";
      case "missingOrExpired":
      case "unsupported":
        return "expired";
      case "download":
      case "retryDownload":
        if (!requested) {
          const error = await preflight(call, target, platform);
          if (error) return error;
          await call("download");
          requested = true;
        }
        break;
      case "downloading":
        requested = true;
        break;
      case "checking":
      case "found":
        break;
      default:
        return "metadata";
    }
  }
  return requested ? "downloading" : "metadata";
}

// This is an observation of the League client, not proof about a game socket.
async function observeOpening(client, version, signal, wait) {
  const stop = AbortSignal.any([signal, AbortSignal.timeout(10000)]);
  try {
    for (let i = 0; i < 5; i++) {
      await wait(1200, undefined, { signal: stop });
      stop.throwIfAborted();
      const state = await client.call("config", stop);
      stop.throwIfAborted();
      if (
        state?.isLoggedIn !== true ||
        state.isPatching !== false ||
        state.isReplaysEnabled !== true
      )
        break;
      if (state.isPlayingGame === true) return "gameReported";
      if (state.isPlayingReplay === true) {
        if (
          state.isPlayingGame === false &&
          typeof version === "string" &&
          /^\d{1,3}(?:\.\d{1,8}){1,4}$/.test(version) &&
          state.gameVersion === version
        )
          return "replayReported";
        return "uncertainReplay";
      }
      if (
        state.isPlayingReplay !== false ||
        state.isPlayingGame !== false ||
        state.gameVersion !== version
      )
        break;
    }
  } catch {
    // An accepted launch must never be repeated on a lost observation.
    signal.throwIfAborted();
  }
  return "opening";
}

async function open(
  target,
  command,
  signal,
  expected,
  settings,
  connect,
  wait,
  remember,
) {
  const known = scope(target);
  if (!known) return "metadata";
  const { platform, id } = known;
  let client;
  let failure = "client";
  let prepared = false;
  let version;

  const call = async (name, fields) => {
    signal.throwIfAborted();
    if (expected !== settings.generation) throw new Error();
    const result = await client.call(name, signal, fields);
    if (name === "config") version = result?.gameVersion;
    return result;
  };
  try {
    client = await connect(id, signal);
    if (client === "running") return "running";
    const error = await preflight(call, target, platform);
    if (error) return error;
    failure = "metadata";
    const state = await available(call, target, platform, id, () =>
      wait(1500, undefined, { signal }),
    );
    if (state !== "ready") return state;
    const before = await preflight(call, target, platform);
    if (before) return before;
    signal.throwIfAborted();
    const changed = await settings.execute(
      target,
      { ...command, action: "start" },
      signal,
      expected,
    );
    if (!["already", "enabled"].includes(changed)) return changed;
    prepared = true;
    failure = "launchFailed";
    const blocked = await preflight(call, target, platform);
    if (blocked) failure = blocked;
    else {
      const final = await call("metadata");
      if (final?.state !== "watch" || ![id, Number(id)].includes(final.gameId))
        failure = "metadata";
      else {
        await call("watch");
        const sent = client.watchSentAt;
        signal.throwIfAborted();
        const result = await observeOpening(client, version, signal, wait);
        signal.throwIfAborted();
        if (
          result === "replayReported" &&
          client.identity &&
          Number.isSafeInteger(sent)
        ) {
          remember({
            sent,
            observed: Date.now(),
            identity: client.identity,
            version,
          });
        }
        if (result !== "gameReported") return result;
        failure = result;
      }
    }
  } catch (error) {
    if (signal.aborted) failure = "cancelled";
    else if (
      error instanceof ClientError &&
      (failure === "client" || error.message !== "clientProtocol")
    )
      failure = error.message;
  } finally {
    client?.close?.();
  }
  if (prepared && expected === settings.generation) {
    const restored = await settings.execute(
      target,
      { ...command, action: "finish" },
      signal,
      expected,
    );
    if (failure === "gameReported" && restored === "pending")
      return "gamePending";
    if (["pending", "conflict"].includes(restored)) return restored;
  }
  return failure;
}

function same(a, b) {
  return a.profile === b.profile && a.match === b.match;
}

export function withReplayLaunch(
  settings,
  connect = connectLeague,
  wait = delay,
) {
  let pending;
  let opening;
  let openingGeneration = 0;
  function forget() {
    if (opening) openingGeneration++;
    opening?.controller.abort();
    opening = undefined;
  }
  let closed = false;
  const retired = new Set();
  return {
    get generation() {
      return settings.generation;
    },
    get openingGeneration() {
      return openingGeneration;
    },
    openingFor(target) {
      if (
        !opening ||
        !settings.prepared ||
        !target ||
        !same(opening, target) ||
        opening.generation !== settings.generation
      )
        return;
      return opening;
    },
    async execute(target, command, signal, expected) {
      const { action, token } = command;
      if (closed || expected !== settings.generation) return "unavailable";
      if (action === "finish") {
        if (opening?.token === token && same(opening, target)) forget();
        retired.add(token);
        if (retired.size > 256) retired.delete(retired.values().next().value);
        const cancelling =
          pending?.token === token && same(pending.target, target);
        if (cancelling) pending.controller.abort();
        const result = await settings.execute(
          target,
          command,
          signal,
          expected,
        );
        return cancelling && result === "unavailable" ? "cancelled" : result;
      }
      if (pending || settings.prepared) return "busy";
      if (action !== "launch")
        return settings.execute(target, command, signal, expected);
      if (signal.aborted || retired.has(token)) return "cancelled";
      const controller = new AbortController();
      pending = { controller, target, token };
      const stop = AbortSignal.any([
        signal,
        controller.signal,
        AbortSignal.timeout(90000),
      ]);
      try {
        return await open(
          target,
          command,
          stop,
          expected,
          settings,
          connect,
          wait,
          (evidence) => {
            if (
              closed ||
              stop.aborted ||
              expected !== settings.generation ||
              !settings.prepared
            )
              return;
            forget();
            openingGeneration++;
            opening = {
              ...evidence,
              profile: target.profile,
              match: target.match,
              token,
              generation: expected,
              controller: new AbortController(),
            };
          },
        );
      } finally {
        pending = undefined;
      }
    },
    reset() {
      forget();
      pending?.controller.abort();
      return settings.reset();
    },
    close() {
      closed = true;
      forget();
      pending?.controller.abort();
      return settings.close();
    },
  };
}
