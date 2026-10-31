import { HttpError } from "./http.ts";
import type { LeagueStatus } from "../domain/league.ts";

export interface LeagueBridge {
  request(
    operation: "status" | "availability" | "download" | "watch",
    directory: string | null,
    matchId?: string,
    context?: Record<string, unknown>,
  ): Promise<unknown>;
}
export class HttpLeagueBridge implements LeagueBridge {
  constructor(
    private baseUrl: string,
    private token: string,
    private fetcher: typeof fetch = fetch,
  ) {
    const url = new URL(baseUrl);
    if (
      url.protocol !== "http:" ||
      !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
      !url.port ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    )
      throw new Error(
        "El servicio nativo de League requiere una dirección local.",
      );
    this.baseUrl = baseUrl.replace(/\/$/, "");
  }
  async request(
    operation: "status" | "availability" | "download" | "watch",
    directory: string | null,
    matchId?: string,
    context?: Record<string, unknown>,
  ) {
    if (this.token.length < 32)
      throw new HttpError(
        503,
        "La integración local no está configurada. Inicia SoloQ Lab desde el lanzador de la aplicación.",
      );
    if (
      operation !== "status" &&
      !/^(?:[A-Z0-9]+_)?[1-9][0-9]{0,19}$/.test(matchId || "")
    )
      throw new HttpError(400, "El identificador de partida no es válido.");
    const path =
      operation === "status"
        ? "/league/status"
        : `/league/replays/${matchId}/${operation}`;
    let response: Response;
    try {
      response = await this.fetcher(this.baseUrl + path, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          league_dir: directory,
          ...(context ? { context } : {}),
        }),
        signal: AbortSignal.timeout(35000),
      });
    } catch {
      throw new HttpError(
        503,
        "La integración local de League no responde. Reinicia SoloQ Lab; el módulo se inicia con la aplicación.",
      );
    }
    let data: Record<string, unknown>;
    try {
      data = await response.json();
      if (!data || typeof data !== "object" || Array.isArray(data))
        throw new Error();
    } catch {
      throw new HttpError(
        502,
        "La integración de League ha devuelto una respuesta inválida.",
      );
    }
    if (!response.ok) {
      const error = data.error as Record<string, unknown> | undefined;
      const message =
        typeof error?.message === "string"
          ? error.message.replaceAll(this.token, "[oculto]").slice(0, 1000)
          : "League no permite completar esta operación.";
      const retry =
        typeof data.retry_after_seconds === "number"
          ? data.retry_after_seconds
          : undefined;
      throw new HttpError(response.status, message, retry);
    }
    return data;
  }
}
export async function leagueStatus(
  bridge: LeagueBridge,
  directory: string | null,
): Promise<LeagueStatus> {
  try {
    return (await bridge.request(
      "status",
      directory,
    )) as unknown as LeagueStatus;
  } catch (error) {
    return {
      connected: false,
      error: {
        code: "runtime_unavailable",
        message:
          error instanceof HttpError
            ? error.message
            : "No se pudo comprobar el cliente de League.",
      },
    };
  }
}
