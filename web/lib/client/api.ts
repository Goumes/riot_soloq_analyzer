import { DEFAULT_PROFILE_ID, PROFILE_HEADER } from "../domain/profiles.ts";
const PROFILE_STORAGE_KEY = "soloq.training.profile";
export function currentProfileId(): string {
  if (typeof window === "undefined") return DEFAULT_PROFILE_ID;
  return (
    window.sessionStorage.getItem(PROFILE_STORAGE_KEY) || DEFAULT_PROFILE_ID
  );
}
export function switchTrainingProfile(id: string) {
  window.sessionStorage.setItem(PROFILE_STORAGE_KEY, id);
  window.location.reload();
}
export function profileHeaders(): Record<string, string> {
  return { [PROFILE_HEADER]: currentProfileId() };
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has("Content-Type"))
    headers.set("Content-Type", "application/json");
  headers.set(PROFILE_HEADER, currentProfileId());
  const response = await fetch(path, {
    ...init,
    headers,
  });
  const text = await response.text();
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    throw new ApiError(
      response.status,
      "El servidor no pudo completar la solicitud. Vuelve a intentarlo.",
    );
  }
  if (!response.ok)
    throw new ApiError(
      response.status,
      payload.error || "No se pudo completar la solicitud.",
    );
  return payload as T;
}
export function downloadJson(name: string, data: unknown) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
