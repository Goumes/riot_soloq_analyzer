import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import { DEFAULT_PROFILE_ID } from "../domain/profiles.ts";
import { HttpError } from "./http.ts";

export interface WorkspaceOwner {
  id: string;
  homeProfile: string;
  hosted: boolean;
}

export const localOwner: WorkspaceOwner = {
  id: "local",
  homeProfile: DEFAULT_PROFILE_ID,
  hosted: false,
};

interface AccessSettings {
  team?: string;
  audience?: string;
  local?: string;
}

const keys = new Map<string, JWTVerifyGetKey>();

function accessKeys(issuer: string) {
  const cached = keys.get(issuer);
  if (cached) return cached;
  const verifyKey = createRemoteJWKSet(
    new URL("/cdn-cgi/access/certs", issuer),
    {
      timeoutDuration: 4000,
    },
  );
  keys.set(issuer, verifyKey);
  return verifyKey;
}

async function ownerId(issuer: string, subject: string): Promise<string> {
  const bytes = new Uint8Array(
    await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(issuer + "\0" + subject),
    ),
  );
  // Deterministic UUID for the empty/default profile, opaque in browser requests.
  bytes[6] = (bytes[6] & 15) | 128;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = [...bytes.slice(0, 16)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export async function requireWorkspaceOwner(
  request: Request,
  settings: AccessSettings,
  getKey: (issuer: string) => JWTVerifyGetKey = accessKeys,
): Promise<WorkspaceOwner> {
  const url = new URL(request.url);
  if (
    settings.local === "1" &&
    url.protocol === "http:" &&
    ["127.0.0.1", "[::1]", "localhost"].includes(url.hostname)
  )
    return localOwner;

  if (
    url.protocol !== "https:" ||
    !settings.team?.match(/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/) ||
    !settings.audience?.match(/^[a-f0-9]{64}$/i)
  )
    throw new HttpError(503, "El acceso privado aún no está configurado.");

  const assertion = request.headers.get("cf-access-jwt-assertion");
  if (!assertion || assertion.length > 16384)
    throw new HttpError(401, "Inicia sesión para abrir tu espacio privado.");
  let subject: string | undefined;
  try {
    const { payload } = await jwtVerify(assertion, getKey(settings.team), {
      issuer: settings.team,
      audience: settings.audience,
      algorithms: ["RS256"],
      requiredClaims: ["exp", "iat", "sub"],
    });
    if (payload.type === "app" && typeof payload.email === "string")
      subject = payload.sub;
  } catch {
    // A missing, invalid or unverifiable assertion cannot authorize a request.
  }
  if (!subject || subject.length > 256)
    throw new HttpError(401, "Tu acceso ha caducado o no está autorizado.");

  const id = await ownerId(settings.team, subject);
  return { id, homeProfile: id, hosted: true };
}

export function requireWebOrigin(request: Request) {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return;
  if (request.headers.get("origin") !== new URL(request.url).origin)
    throw new HttpError(403, "La solicitud debe venir de tu espacio web.");
}
