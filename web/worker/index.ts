import { timingSafeEqual } from "node:crypto";
import { validCoachToken } from "../lib/server/chat-api.ts";
import { handler } from "../lib/server/api.ts";
import { requireWorkspaceOwner } from "../lib/server/identity.ts";
import { HttpError, json } from "../lib/server/http.ts";

type WorkerEnv = Cloudflare.Env & Record<string, string | undefined>;

export default {
  async fetch(request: Request, env: WorkerEnv) {
    const url = new URL(request.url);
    const desktopSession = env.SOLOQ_DESKTOP_SESSION ?? "";
    if (env.SOLOQ_DESKTOP_PERSISTENT === "1" || desktopSession) {
      const provided = request.headers.get("X-SoloQ-Desktop-Session") ?? "";
      const valid =
        /^[0-9a-f]{64}$/.test(desktopSession) &&
        /^[0-9a-f]{64}$/.test(provided) &&
        timingSafeEqual(Buffer.from(provided, "hex"), Buffer.from(desktopSession, "hex"));
      const bridgeCallback =
        env.SOLOQ_DESKTOP_PERSISTENT === "1" &&
        request.method === "POST" &&
        /^\/api\/coach\/(?:tools|runs\/[A-Za-z0-9_-]+\/complete)$/.test(url.pathname);
      if (!valid && !(bridgeCallback &&
        await validCoachToken(request, env.SOLOQ_COACH_BRIDGE_TOKEN ?? "")))
        return json({ error: "El cliente de escritorio no está autorizado." }, 403);
    }
    if (url.pathname.startsWith("/api/")) {
      let path: string[];
      try {
        path = url.pathname.slice(5).split("/").map(decodeURIComponent);
      } catch {
        return json(
          { error: "La dirección solicitada no tiene un formato válido." },
          400,
        );
      }
      if (path[0] === "coach" && path[1] !== "packet") await env.SOLOQ_COACH_READY;
      return handler(request, path);
    }

    try {
      await requireWorkspaceOwner(request, {
        team: env.SOLOQ_ACCESS_TEAM,
        audience: env.SOLOQ_ACCESS_AUDIENCE,
        local: env.SOLOQ_LOCAL_DEV,
      });
    } catch (error) {
      return json(
        {
          error:
            error instanceof HttpError
              ? error.message
              : "No se pudo validar el acceso.",
        },
        error instanceof HttpError ? error.status : 401,
      );
    }
    const response = await env.ASSETS?.fetch(request);
    if (!response) return new Response(null, { status: 404 });
    const headers = new Headers(response.headers);
    headers.set("Referrer-Policy", "no-referrer");
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("X-Frame-Options", "DENY");
    headers.set(
      "Permissions-Policy",
      "camera=(), microphone=(), geolocation=()",
    );
    if (headers.get("Content-Type")?.includes("text/html")) {
      headers.set("Cache-Control", "private, no-store");
      const desktopPreview = env.SOLOQ_DESKTOP_PREVIEW === "1";
      if (desktopPreview || url.protocol === "https:")
        headers.set(
          "Content-Security-Policy",
          [
            "default-src 'self'",
            "script-src 'self'",
            "style-src 'self' 'unsafe-inline'",
            desktopPreview
              ? "connect-src 'self'"
              : "connect-src 'self' https://ddragon.leagueoflegends.com",
            desktopPreview
              ? "img-src 'self' data:"
              : "img-src 'self' data: https://ddragon.leagueoflegends.com",
            desktopPreview
              ? "media-src 'self' blob:"
              : "media-src 'self' https: blob:",
            ...(desktopPreview ? ["frame-src 'none'"] : []),
            "object-src 'none'",
            "base-uri 'none'",
            "form-action 'self'",
            "frame-ancestors 'none'",
          ].join("; "),
        );
    }
    return new Response(response.body, { status: response.status, headers });
  },
};
