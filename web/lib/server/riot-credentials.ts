import { HttpError } from "./http.ts";

/** The installation's personal key is supplied only by server configuration. */
export function riotKey(value: string | undefined): string {
  const key = value?.trim();
  if (!key)
    throw new HttpError(
      503,
      "Falta RIOT_API_KEY en la configuración del servidor.",
    );
  if (!/^RGAPI-[a-zA-Z0-9-]{20,120}$/.test(key))
    throw new HttpError(
      503,
      "RIOT_API_KEY no tiene un formato válido. Revisa la configuración del servidor.",
    );
  return key;
}

export function keyStatus(value: string | undefined) {
  try {
    riotKey(value);
    return { riot_key_configured: true };
  } catch {
    return { riot_key_configured: false };
  }
}
