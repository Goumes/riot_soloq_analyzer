import { env } from "cloudflare:workers";
import type { RiotSyncOperation } from "../domain/riot-sync.ts";
import { runtimeSecret } from "./resources.ts";
import { RiotGateway, type RiotGatewayOptions } from "./riot.ts";
import { riotKey } from "./riot-credentials.ts";
import { HttpError } from "./http.ts";

export interface RiotSyncRuntime {
  readonly gateway: string;
  deviceId(): Promise<string>;
  authorization(): Promise<Response>;
  requestOperation(identity: string, operation: RiotSyncOperation, signal: AbortSignal): Promise<Response>;
}

export function desktopRiotSync() {
  return env.SOLOQ_RIOT_SYNC;
}

export async function riotRuntimeIdentity() {
  const sync = desktopRiotSync();
  if (sync) {
    const response = await sync.authorization().catch(() => undefined);
    if (response?.status === 401) {
      const id = response.headers.get("X-SoloQ-Device");
      throw new HttpError(401, id && /^[a-f0-9]{64}$/.test(id)
        ? "Pide al responsable que autorice el equipo. Consulta su identificador en Datos y conexiones."
        : "Equipo sin autorización para sincronizar.");
    }
    const revision = response?.headers.get("X-SoloQ-Riot-Identity");
    if (!response?.ok || !revision || !/^[a-f0-9]{64}$/.test(revision))
      throw new HttpError(503, "No se pudo verificar el acceso del equipo. Inténtalo de nuevo.");
    return sync.gateway + "/" + revision;
  }
  return riotKey(runtimeSecret("RIOT_API_KEY"));
}

export function riotRuntimeGateway(key: string, options: RiotGatewayOptions) {
  const sync = desktopRiotSync();
  return sync
    ? new RiotGateway(undefined, { ...options, requestOperation: (op, signal) => sync.requestOperation(key, op, signal) })
    : new RiotGateway(key, options);
}
