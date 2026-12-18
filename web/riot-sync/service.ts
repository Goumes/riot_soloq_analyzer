import { z } from "zod";
import { isPlatformMatchId } from "../lib/domain/riot-match-id.ts";
import { riotSyncOperation, riotSyncRoute } from "../lib/domain/riot-sync.ts";
import { body, HttpError, json } from "../lib/server/http.ts";
import { retryAfterSeconds } from "../lib/server/riot.ts";

export interface SyncAccount {
  name: string;
  tag: string;
  platform: string;
  puuid: string;
}

export interface SyncMember {
  subject: string;
  accounts: SyncAccount[];
}

export interface SyncState {
  reserve(member: string, now: number): Promise<number>;
  pause(until: number): Promise<void>;
  remember(account: string, matchIds: string[]): Promise<void>;
  hasMatch(account: string, matchId: string): Promise<boolean>;
}

interface Dependencies {
  authenticate(token: string): Promise<SyncMember | undefined>;
  stateFor(region: string): SyncState;
  key(): string | undefined;
  fetchRiot?: typeof fetch;
  now?: () => number;
}

const metadata = z.object({
  metadata: z.object({ matchId: z.string(), participants: z.array(z.string()) }),
});

function throttled(seconds: number) {
  return new Response(null, {
    status: 429,
    headers: { "Retry-After": String(seconds), "Cache-Control": "no-store" },
  });
}

async function membershipRevision(member: SyncMember) {
  const identities = member.accounts.map(({ platform, puuid }) => `${platform}:${puuid}`).sort();
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(identities)));
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function createRiotSyncService(deps: Dependencies) {
  const now = deps.now ?? Date.now;
  return async function handle(request: Request) {
    const url = new URL(request.url);
    const status = url.pathname === "/v1/device";
    if ((!status && url.pathname !== "/v1/riot") || url.search) return json({}, 404);
    if (request.method !== (status ? "GET" : "POST")) return json({}, 405);
    const token = request.headers.get("Authorization");
    if (!token || token.length > 8192 || !/^Bearer [\w.-]+$/.test(token)) return json({}, 401);

    try {
      const member = await deps.authenticate(token.slice(7));
      if (!member) return json({}, 401);
      const revision = await membershipRevision(member);
      const authenticated = (response: Response) => {
        response.headers.set("X-SoloQ-Riot-Identity", revision);
        return response;
      };
      if (status) return authenticated(json({ revision }));
      if (request.headers.get("Content-Type")?.split(";", 1)[0].trim() !== "application/json")
        return json({}, 415);
      const parsed = riotSyncOperation.safeParse(await body(request, 4096));
      if (!parsed.success) return json({}, 400);
      const op = parsed.data;
      const account = member.accounts.find((candidate) =>
        candidate.platform === op.platform && (op.kind === "account"
          ? candidate.name.toLowerCase() === op.name.toLowerCase() &&
            candidate.tag.toLowerCase() === op.tag.toLowerCase()
          : candidate.puuid === op.puuid),
      );
      if (!account) return authenticated(json({}, 403));

      const route = riotSyncRoute(op);
      // The proof is scoped to the membership and Riot account, including platform.
      const scope = JSON.stringify([member.subject, account.platform, account.puuid]);
      const state = deps.stateFor(route.region);
      if ("matchId" in op && !await state.hasMatch(scope, op.matchId)) return authenticated(json({}, 428));

      const key = deps.key();
      if (!key || !/^RGAPI-[A-Za-z0-9-]{20,120}$/.test(key)) return json({}, 503);
      const started = now();
      const until = await state.reserve(member.subject, started);
      if (until > started) return throttled(Math.ceil((until - started) / 1000));

      const upstream = await (deps.fetchRiot ?? fetch)(
        `https://${route.host}.api.riotgames.com${route.path}`,
        {
          redirect: "manual", signal: AbortSignal.timeout(15_000),
          headers: { "X-Riot-Token": key, Accept: "application/json" },
        },
      );
      if (upstream.status === 429) {
        const observed = now();
        const delay = retryAfterSeconds(upstream.headers.get("Retry-After"), observed);
        await state.pause(Math.min(Number.MAX_SAFE_INTEGER, observed + delay * 1000));
        await upstream.body?.cancel();
        return throttled(delay);
      }
      if (!upstream.ok) {
        await upstream.body?.cancel();
        return json({}, upstream.status === 404 ? 404 : 502);
      }
      // Decode before emission so alternate JSON escaping cannot reflect a secret.
      const value = await body(upstream, 16 * 1024 * 1024).catch(() => undefined);
      if (value === undefined || JSON.stringify(value).includes(key)) return json({}, 502);

      if (op.kind === "account" && (value as { puuid?: unknown } | null)?.puuid !== account.puuid)
        return json({}, 502);
      if (op.kind === "rank" &&
          (!Array.isArray(value) || value.some((entry) => !entry || typeof entry !== "object" ||
            Array.isArray(entry) || ("puuid" in entry && entry.puuid !== account.puuid)))) return json({}, 502);
      if (op.kind === "history") {
        if (!Array.isArray(value) || value.length > op.count ||
            value.some((id) => !isPlatformMatchId(id, account.platform))) return json({}, 502);
        await state.remember(scope, value);
      }
      if ("matchId" in op) {
        const match = metadata.safeParse(value);
        if (!match.success || match.data.metadata.matchId !== op.matchId ||
            !match.data.metadata.participants.includes(account.puuid)) return json({}, 502);
      }
      return authenticated(json(value));
    } catch (error) {
      if (error instanceof SyntaxError) return json({}, 400);
      if (error instanceof HttpError) return json({}, error.status);
      return json({}, 502);
    }
  };
}
