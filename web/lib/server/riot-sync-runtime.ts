import { env } from "cloudflare:workers";
import type { RiotSyncOperation } from "../domain/riot-sync.ts";
import { runtimeSecret } from "./resources.ts";
import { RiotGateway, type RiotGatewayOptions } from "./riot.ts";
import { riotKey } from "./riot-credentials.ts";
import { HttpError } from "./http.ts";

export interface RiotSyncRuntime {
  readonly identity: string;
  connected(): boolean;
  login(signal: AbortSignal): Promise<void>;
  logout(): void;
  requestOperation(operation: RiotSyncOperation, signal: AbortSignal): Promise<Response>;
}

export function desktopRiotSync() {
  return env.SOLOQ_RIOT_SYNC;
}

export function riotRuntimeIdentity() {
  const sync = desktopRiotSync();
  if (sync) {
    if (!sync.connected()) throw new HttpError(401, "Inicia sesión en SoloQ Lab para sincronizar.");
    return sync.identity;
  }
  return riotKey(runtimeSecret("RIOT_API_KEY"));
}

export function riotRuntimeGateway(key: string, options: RiotGatewayOptions) {
  const sync = desktopRiotSync();
  return sync
    ? new RiotGateway(undefined, { ...options, requestOperation: sync.requestOperation })
    : new RiotGateway(key, options);
}
