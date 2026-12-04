import type { Player } from "../domain/types.ts";
import { COACHING_QUEUE_ID } from "../domain/analytics.ts";
import { PLATFORMS } from "../domain/importer.ts";
import { isPlatformMatchId } from "../domain/riot-match-id.ts";
import { HttpError } from "./http.ts";

export class RiotUnavailableError extends HttpError {
  constructor(message: string) {
    super(502, message);
  }
}

export interface RiotGatewayOptions {
  fetcher?: typeof fetch;
  now?: () => number;
  beforeRequest?: () => Promise<void>;
  rateLimited?: (notBefore: number) => Promise<void>;
}

/** Retry-After may contain delay seconds or an HTTP date; never shorten Riot's wait. */
export function retryAfterSeconds(
  header: string | null,
  now = Date.now(),
): number {
  if (!header?.trim()) return 5;
  const numeric = Number(header);
  if (Number.isFinite(numeric))
    return numeric >= 0 ? Math.max(1, Math.ceil(numeric)) : 5;
  const date = Date.parse(header);
  return Number.isFinite(date)
    ? Math.max(1, Math.ceil((date - now) / 1000))
    : 5;
}

export class RiotGateway {
  private readonly key: string;
  private readonly options: RiotGatewayOptions;
  constructor(key: string, options: RiotGatewayOptions = {}) {
    this.key = key;
    this.options = options;
  }

  private async get(host: string, path: string): Promise<unknown> {
    // The durable cooldown is checked for every request, including rank/timeline
    // calls and requests originating from another browser tab.
    await this.options.beforeRequest?.();
    let response: Response;
    try {
      response = await (this.options.fetcher ?? fetch)(
        `https://${host}.api.riotgames.com${path}`,
        {
          headers: { "X-Riot-Token": this.key, Accept: "application/json" },
          redirect: "manual",
          signal: AbortSignal.timeout(15000),
        },
      );
    } catch {
      throw new RiotUnavailableError(
        "Riot no responde en este momento. Inténtalo de nuevo.",
      );
    }
    if (response.status === 429) {
      const now = (this.options.now ?? Date.now)();
      const retry = retryAfterSeconds(response.headers.get("Retry-After"), now);
      const notBefore = Math.min(Number.MAX_VALUE, now + retry * 1000);
      await this.options.rateLimited?.(notBefore);
      throw new HttpError(
        429,
        "Riot ha pedido esperar antes de continuar.",
        retry,
      );
    }
    if (response.status === 401 || response.status === 403) {
      if (response.status === 403) {
        const error = (await response.json().catch(() => null)) as {
          detail?: unknown;
        } | null;
        if (
          typeof error?.detail === "string" &&
          /blocked access|browser.*signature/i.test(error.detail)
        )
          throw new RiotUnavailableError(
            "El acceso a Riot está bloqueado desde este servidor. Esta respuesta no permite comprobar la clave personal.",
          );
      }
      throw new HttpError(
        403,
        "Riot ha rechazado RIOT_API_KEY. Revisa la autorización de la clave personal en el servidor.",
      );
    }
    if (response.status === 404)
      throw new HttpError(404, "Riot no dispone de esta partida o cuenta.");
    if (!response.ok)
      throw new RiotUnavailableError(
        "Riot no ha podido completar la consulta.",
      );
    try {
      return await response.json();
    } catch {
      throw new HttpError(
        502,
        "Riot devolvió una respuesta que no es JSON válido.",
      );
    }
  }

  async resolveAccount(riotId: string, platform: string): Promise<Player> {
    const [name, tag] = riotId.trim().split("#");
    const routing = PLATFORMS[platform];
    if (!routing || !name || !tag || riotId.split("#").length !== 2)
      throw new HttpError(
        400,
        "Introduce un Riot ID con formato Nombre#TAG y una región válida.",
      );
    const value = await this.get(
      routing === "sea" ? "asia" : routing,
      `/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(name)}/${encodeURIComponent(tag)}`,
    );
    const row = value as Record<string, unknown> | null;
    if (
      !row ||
      typeof row.puuid !== "string" ||
      !row.puuid ||
      row.puuid.length > 256
    )
      throw new HttpError(
        502,
        "Riot no devolvió una identidad de cuenta válida.",
      );
    const gameName = typeof row.gameName === "string" ? row.gameName : name;
    const tagLine = typeof row.tagLine === "string" ? row.tagLine : tag;
    return {
      riot_id: `${gameName}#${tagLine}`,
      puuid: row.puuid,
      platform,
      regional_routing: routing,
      game_name: gameName,
      tag_line: tagLine,
    };
  }

  async recent(player: Player, count = 30, start = 0): Promise<string[]> {
    if (
      !Number.isInteger(count) ||
      count < 1 ||
      count > 100 ||
      !Number.isInteger(start) ||
      start < 0 ||
      start >= 1000
    ) {
      throw new HttpError(
        400,
        "La página del historial solicitada no es válida.",
      );
    }
    const region = PLATFORMS[player.platform];
    const data = await this.get(
      region,
      `/lol/match/v5/matches/by-puuid/${encodeURIComponent(player.puuid)}/ids?queue=${COACHING_QUEUE_ID}&start=${start}&count=${count}`,
    );
    if (
      !Array.isArray(data) ||
      data.length > count ||
      data.some((id) => !isPlatformMatchId(id, player.platform))
    ) {
      throw new HttpError(502, "Riot devolvió un historial inválido.");
    }
    return data as string[];
  }

  private async matchResource(
    player: Player,
    id: string,
    timeline: boolean,
  ): Promise<unknown> {
    const data = await this.get(
      PLATFORMS[player.platform],
      `/lol/match/v5/matches/${encodeURIComponent(id)}${timeline ? "/timeline" : ""}`,
    );
    const metadata =
      data && typeof data === "object" && !Array.isArray(data)
        ? (data as { metadata?: { matchId?: unknown } }).metadata
        : null;
    if (!metadata || metadata.matchId !== id) {
      throw new HttpError(
        502,
        "Riot devolvió un match_id que no coincide con la partida solicitada.",
      );
    }
    return data;
  }

  async detail(player: Player, id: string) {
    return this.matchResource(player, id, false);
  }
  async timeline(player: Player, id: string) {
    return this.matchResource(player, id, true);
  }
  async rank(player: Player) {
    const data = await this.get(
      player.platform,
      `/lol/league/v4/entries/by-puuid/${encodeURIComponent(player.puuid)}`,
    );
    if (
      !Array.isArray(data) ||
      data.some(
        (entry) =>
          !entry ||
          typeof entry !== "object" ||
          Array.isArray(entry) ||
          ("puuid" in entry && entry.puuid !== player.puuid),
      )
    )
      throw new HttpError(
        502,
        "Riot devolvió una respuesta de rango inválida para esta cuenta.",
      );
    return data;
  }
}
