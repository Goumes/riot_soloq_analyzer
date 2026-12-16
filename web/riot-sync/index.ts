import { createRemoteJWKSet, jwtVerify } from "jose";
import { z } from "zod";
import { PLATFORMS } from "../lib/domain/importer.ts";
import { createRiotSyncService } from "./service.ts";
import { RiotSyncCoordinator } from "./coordinator.ts";

export { RiotSyncCoordinator };

interface Env {
  RIOT_SYNC_STATE: DurableObjectNamespace<RiotSyncCoordinator>;
  RIOT_API_KEY?: string;
  RIOT_SYNC_MEMBERS?: string;
  RIOT_SYNC_ISSUER?: string;
  RIOT_SYNC_AUDIENCE?: string;
}

const membersSchema = z.array(z.strictObject({
  subject: z.string().min(1).max(255),
  accounts: z.array(z.strictObject({
    platform: z.string().refine((value) => Object.hasOwn(PLATFORMS, value)),
    puuid: z.string().regex(/^[A-Za-z0-9_-]{1,256}$/),
    name: z.string().min(1).max(64),
    tag: z.string().min(1).max(64),
  })).min(1),
})).refine((members) => new Set(members.map(({ subject }) => subject)).size === members.length);

let issuerCache: { issuer: string; jwks: ReturnType<typeof createRemoteJWKSet> } | undefined;

function authentication(env: Env) {
  return async (token: string) => {
    try {
      if (!env.RIOT_SYNC_ISSUER || !env.RIOT_SYNC_AUDIENCE || !env.RIOT_SYNC_MEMBERS) return;
      const issuer = new URL(env.RIOT_SYNC_ISSUER);
      if (issuer.protocol !== "https:" || issuer.username || issuer.password ||
          issuer.pathname !== "/" || issuer.search || issuer.hash) return;
      if (issuerCache?.issuer !== issuer.href) {
        issuerCache = {
          issuer: issuer.href,
          jwks: createRemoteJWKSet(new URL("/.well-known/jwks.json", issuer)),
        };
      }
      const { payload } = await jwtVerify(token, issuerCache.jwks, {
        issuer: issuer.href,
        audience: env.RIOT_SYNC_AUDIENCE,
        algorithms: ["RS256"],
        requiredClaims: ["sub", "exp", "iat"],
        maxTokenAge: "1 hour",
      });
      const members = membersSchema.parse(JSON.parse(env.RIOT_SYNC_MEMBERS));
      return members.find((member) => member.subject === payload.sub);
    } catch {
      return undefined;
    }
  };
}

export default {
  fetch(request: Request, env: Env) {
    return createRiotSyncService({
      authenticate: authentication(env),
      stateFor: (region) => env.RIOT_SYNC_STATE.getByName(region),
      key: () => env.RIOT_API_KEY,
    })(request);
  },
} satisfies ExportedHandler<Env>;
