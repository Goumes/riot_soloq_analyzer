import { companionUrlSchema } from "../domain/companion";
import type { JsonRecord } from "../domain/types";

export const tokenKey = "soloq-companion-token";
export const updateCompanionMessage =
  "Actualiza SoloQ Companion a la versión 1.1.0 o posterior y vuelve a enlazarlo. Tu versión no comprueba la disponibilidad de las repeticiones.";
const pairingEvent = "soloq-companion-pairing";
export const storedToken = () => sessionStorage.getItem(tokenKey) || "";
export const serverValue = () => "";
export function subscribeToStorage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(pairingEvent, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(pairingEvent, onChange);
  };
}
export function pairingChanged() {
  window.dispatchEvent(new Event(pairingEvent));
}

export async function companion<T = JsonRecord>(
  url: string,
  path: string,
  init?: RequestInit,
): Promise<T> {
  const token = storedToken();
  let response: Response;
  try {
    response = await fetch(`${companionUrlSchema.parse(url)}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(path === "/health" ? {} : { Authorization: `Bearer ${token}` }),
        ...init?.headers,
      },
      signal: init?.signal
        ? AbortSignal.any([init.signal, AbortSignal.timeout(12000)])
        : AbortSignal.timeout(12000),
    });
  } catch (error) {
    if (init?.signal?.aborted) throw error;
    throw new Error(
      "No se pudo conectar con SoloQ Companion. Inícialo en el ordenador donde tienes League of Legends y permite el acceso a la red local en tu navegador.",
    );
  }
  let value: JsonRecord;
  try {
    value = await response.json();
    if (typeof value !== "object" || value === null || Array.isArray(value))
      throw new Error();
  } catch {
    throw new Error("El Companion no devolvió una respuesta válida.");
  }
  if (!response.ok) {
    const detail =
      typeof value.error === "object" && value.error !== null
        ? (value.error as JsonRecord).message
        : value.error;
    throw new Error(
      String(
        detail || value.message || "El cliente no pudo completar la operación.",
      ),
    );
  }
  return value as T;
}
