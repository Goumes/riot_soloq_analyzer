import { coachModelSchema, type CoachStatus } from "../domain/chat.ts";
import { HttpError } from "./http.ts";
import {
  coachUsageSchema,
  unavailableCoachUsage,
  type CoachUsage,
} from "../domain/usage.ts";

const MODEL_MISMATCH =
  "El servicio de coaching no confirmó el modelo elegido. Comprueba la conexión y selecciona un modelo disponible.";
const MODEL_UNAVAILABLE =
  "El modelo o esfuerzo solicitado ya no está disponible para tu cuenta.";

export type BridgeEvent = { type: string; [key: string]: unknown };
export interface CoachBridge {
  status(): Promise<CoachStatus>;
  usage(force?: boolean): Promise<CoachUsage>;
  login(method: "browser" | "device"): Promise<unknown>;
  logout(): Promise<unknown>;
  recover(): Promise<unknown>;
  cancelLogin(): Promise<unknown>;
  turn(value: Record<string, unknown>): Promise<Response>;
  cancel(runId: string): Promise<unknown>;
  run(runId: string): Promise<Record<string, unknown> | null>;
}
/** A server-only connection; subscription credentials never pass through the web app. */
export class HttpCoachBridge implements CoachBridge {
  constructor(
    private baseUrl: string,
    private token: string,
    private fetcher: typeof fetch = (input, init) => fetch(input, init),
  ) {
    const url = new URL(baseUrl);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
      url.pathname !== "/" ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    )
      throw new Error("Invalid coaching bridge URL");
    this.baseUrl = baseUrl.replace(/\/$/, "");
  }
  private async request(
    path: string,
    method = "GET",
    value?: unknown,
    timeout = 10000,
  ) {
    if (this.token.length < 32)
      throw new HttpError(
        503,
        "La conexión interna necesita recuperarse. Pulsa Reparar conexión.",
      );
    const body = value === undefined ? undefined : JSON.stringify(value);
    // Keep in sync with coach_bridge.config.MAX_BODY, including non-ASCII text.
    if (
      path === "/turn" &&
      body &&
      new TextEncoder().encode(body).byteLength > 2_000_000
    )
      throw new HttpError(
        413,
        value && typeof value === "object" && "replay" in value
          ? "El turno supera el límite del Coach. Quita alguna captura o sigue por texto."
          : "El turno supera el límite del Coach. Reduce el contexto antes de enviarlo.",
      );
    let response: Response;
    try {
      response = await this.fetcher(this.baseUrl + path, {
        method,
        redirect: "manual",
        headers: {
          Authorization: `Bearer ${this.token}`,
          "Content-Type": "application/json",
        },
        ...(body !== undefined ? { body } : {}),
        signal: AbortSignal.timeout(timeout),
      });
    } catch {
      throw new HttpError(
        503,
        "El motor de coaching no responde todavía. La aplicación intentará recuperarlo.",
      );
    }
    if (response.status >= 300 && response.status < 400) {
      await response.body?.cancel();
      throw new HttpError(
        503,
        "El puente local devolvió una redirección inesperada.",
      );
    }
    if (!response.ok) {
      if (response.status === 404 && path.startsWith("/runs/")) return response;
      let code = "";
      try {
        const data = (await response.json()) as Record<string, unknown>;
        const error = data.error;
        code =
          typeof error === "object" && error !== null
            ? String((error as Record<string, unknown>).code || "")
            : String(data.code || "");
      } catch {
        /* safe generic errors */
      }
      const messages: Record<number, string> = {
        401: "La conexión interna necesita recuperarse. Pulsa Reparar conexión.",
        409: "El coach ya está respondiendo a otra solicitud. Espera o cancela el turno activo.",
        403: "Tu cuenta no tiene acceso al modelo solicitado.",
        503: "El servicio privado de coaching no está listo. Comprueba la conexión con ChatGPT.",
      };
      throw new HttpError(
        response.status >= 500 ? 503 : response.status,
        code === "model_mismatch"
          ? MODEL_MISMATCH
          : code === "model_unavailable"
            ? MODEL_UNAVAILABLE
            : messages[response.status] ||
              `No se pudo completar la solicitud del coach${code ? ` (${code.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80)})` : ""}.`,
      );
    }
    return response;
  }
  async status(): Promise<CoachStatus> {
    const base: CoachStatus = {
      models: [],
      connected: false,
      authenticated: false,
    };
    try {
      const data = (await (
        await this.request("/status", "GET", undefined, 45000)
      ).json()) as Record<string, unknown>;
      const account =
        data.account && typeof data.account === "object"
          ? (data.account as Record<string, unknown>)
          : null;
      const providerError =
        data.error && typeof data.error === "object"
          ? (data.error as Record<string, unknown>).message
          : data.error;
      const rawMessage =
        typeof data.message === "string"
          ? data.message
          : typeof providerError === "string"
            ? providerError
            : undefined;
      const message = rawMessage
        ?.replaceAll(this.token, "[oculto]")
        .replace(/Bearer\s+\S+/gi, "Bearer [oculto]")
        .slice(0, 1000);
      const connected = data.connected === true;
      const authenticated = connected && data.authenticated === true;
      const models = new Map<string, CoachStatus["models"][number]>();
      if (authenticated && Array.isArray(data.models))
        for (const item of data.models.slice(0, 100)) {
          const parsed = coachModelSchema.safeParse(item);
          if (parsed.success) models.set(parsed.data.model, parsed.data);
        }
      return {
        ...base,
        connected,
        authenticated,
        auth_mode: typeof data.auth_mode === "string" ? data.auth_mode : null,
        models: [...models.values()],
        replay_image_transport:
          authenticated && data.replay_image_transport === true,
        can_logout: data.can_logout === true,
        ...([
          "ready",
          "auth_required",
          "model_unavailable",
          "unavailable",
        ].includes(String(data.state))
          ? { state: data.state as CoachStatus["state"] }
          : {}),
        ...(typeof data.code === "string" && /^[a-z_]{1,60}$/.test(data.code)
          ? { code: data.code }
          : {}),
        ...(data.login &&
        typeof data.login === "object" &&
        ["idle", "pending", "completed", "failed"].includes(
          String((data.login as Record<string, unknown>).status),
        )
          ? {
              login: {
                status: String((data.login as Record<string, unknown>).status),
              },
            }
          : {}),
        ...(message ? { message } : {}),
        ...(account && typeof account.plan_type === "string"
          ? { account: { plan_type: account.plan_type } }
          : {}),
        ...(authenticated && !Array.isArray(data.models)
          ? {
              state: "unavailable",
              code: "model_mismatch",
              message:
                "El motor de coaching no devolvió un catálogo compatible. Pulsa Reparar conexión.",
            }
          : {}),
      };
    } catch (error) {
      return {
        ...base,
        setup_required: true,
        message:
          error instanceof HttpError
            ? error.message
            : "No se pudo conectar con el servicio privado de coaching.",
      };
    }
  }
  async login(method: "browser" | "device") {
    const result = (await (
      await this.request("/auth/login", "POST", { method }, 30000)
    ).json()) as Record<string, unknown>;
    const clean: Record<string, string> = {};
    for (const key of ["login_id", "auth_url", "verification_url", "user_code"])
      if (typeof result[key] === "string") clean[key] = result[key];
    return clean;
  }
  async usage(force = false): Promise<CoachUsage> {
    const response = await this.request(
      force ? "/usage?force=true" : "/usage",
      "GET",
      undefined,
      35000,
    );
    const result = coachUsageSchema.safeParse(await response.json());
    // Zod strips unknown keys; only the explicitly selected quota fields survive.
    return result.success ? result.data : unavailableCoachUsage();
  }
  async logout() {
    await this.request("/auth/logout", "POST", {});
    return { ok: true };
  }
  async recover() {
    await this.request("/recover", "POST", {}, 60000);
    return { ok: true };
  }
  async cancelLogin() {
    await this.request("/auth/cancel", "POST", {});
    return { ok: true };
  }
  turn(value: Record<string, unknown>) {
    return this.request("/turn", "POST", value, 16 * 60 * 1000);
  }
  async cancel(id: string) {
    await this.request(`/runs/${encodeURIComponent(id)}/cancel`, "POST", {});
    return { ok: true };
  }
  async run(id: string) {
    const response = await this.request(`/runs/${encodeURIComponent(id)}`);
    return response.status === 404
      ? null
      : ((await response.json()) as Record<string, unknown>);
  }
}

/** Parses arbitrary transport chunk boundaries and rejects oversized or truncated events. */
export async function* bridgeEvents(
  response: Response,
): AsyncGenerator<BridgeEvent> {
  if (!response.body)
    throw new Error("El servicio de coaching no devolvió una respuesta.");
  const reader = response.body.getReader(),
    decoder = new TextDecoder();
  let buffer = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      buffer += done
        ? decoder.decode()
        : decoder.decode(value, { stream: true });
      if (buffer.length > 1000000)
        throw new Error("El servicio devolvió un evento demasiado grande.");
      let newline: number;
      while ((newline = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (line) {
          const event = JSON.parse(line) as BridgeEvent;
          if (!event || typeof event.type !== "string")
            throw new Error("Evento de coaching inválido.");
          yield event;
        }
      }
      if (done) break;
    }
    if (buffer.trim()) {
      const event = JSON.parse(buffer) as BridgeEvent;
      if (!event || typeof event.type !== "string")
        throw new Error("Evento de coaching inválido.");
      yield event;
    }
  } finally {
    reader.releaseLock();
  }
}
