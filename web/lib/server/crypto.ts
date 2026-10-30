import { runtimeSecret } from "./resources.ts";
import type { Repository } from "./repository.ts";
import { HttpError } from "./http.ts";
const encode = (b: Uint8Array) =>
  btoa(Array.from(b, (v) => String.fromCharCode(v)).join(""));
const decode = (s: string) => Uint8Array.from(atob(s), (v) => v.charCodeAt(0));
async function masterKey() {
  const secret = runtimeSecret("APP_ENCRYPTION_KEY");
  if (!secret)
    throw new HttpError(503, "No se ha configurado el cifrado del servidor.");
  return crypto.subtle.importKey(
    "raw",
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret)),
    { name: "AES-GCM" },
    false,
    ["encrypt", "decrypt"],
  );
}
export async function saveRiotKey(repo: Repository, key: string) {
  if (!/^RGAPI-[a-zA-Z0-9-]{20,120}$/.test(key))
    throw new HttpError(400, "Introduce una API key de Riot válida.");
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await masterKey(),
    new TextEncoder().encode(key),
  );
  await repo.setMeta("riot_key", {
    iv: encode(iv),
    cipher: encode(new Uint8Array(encrypted)),
    updated_at: new Date().toISOString(),
  });
}
export async function riotKey(repo: Repository) {
  const saved = await repo.meta<{ iv: string; cipher: string }>("riot_key");
  if (saved) {
    try {
      return new TextDecoder().decode(
        await crypto.subtle.decrypt(
          { name: "AES-GCM", iv: decode(saved.iv) },
          await masterKey(),
          decode(saved.cipher),
        ),
      );
    } catch {
      throw new HttpError(
        503,
        "No se ha podido leer la clave guardada. Configura de nuevo la API key.",
      );
    }
  }
  const key = runtimeSecret("RIOT_API_KEY");
  if (!key)
    throw new HttpError(
      503,
      "Configura tu API key de Riot en Datos para actualizar las partidas.",
    );
  return key;
}
export async function keyStatus(repo: Repository) {
  const saved = await repo.meta<{ updated_at: string }>("riot_key");
  return {
    riot_key_configured: !!saved || !!runtimeSecret("RIOT_API_KEY"),
    riot_key_updated_at: saved?.updated_at || null,
  };
}
