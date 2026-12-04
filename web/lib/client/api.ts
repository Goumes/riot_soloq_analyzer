import { PROFILE_HEADER } from "../domain/profiles.ts";
import {
  appHash,
  readAppLocation,
  type Section,
} from "../domain/navigation.ts";
const PROFILE_STORAGE_KEY = "soloq.training.profile";
let memoryProfile: string | null = null;
let flushWorkspace: (() => Promise<void>) | null = null;
export async function flushPendingWorkspace() {
  await flushWorkspace?.();
}
export function registerWorkspaceFlusher(flush: () => Promise<void>) {
  flushWorkspace = flush;
  return () => {
    if (flushWorkspace === flush) flushWorkspace = null;
  };
}
export function currentProfileId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(PROFILE_STORAGE_KEY) || memoryProfile;
  } catch {
    return memoryProfile;
  }
}
export function adoptTrainingProfile(id: string) {
  memoryProfile = id;
  try {
    window.sessionStorage.setItem(PROFILE_STORAGE_KEY, id);
  } catch {
    /* Memory remains available. */
  }
}
export async function switchTrainingProfile(id: string, destination?: Section) {
  await flushPendingWorkspace();
  await api("/api/profiles/selection", {
    method: "POST",
    body: JSON.stringify({ id }),
  });
  adoptTrainingProfile(id);
  window.history.replaceState(
    null,
    "",
    appHash(destination ?? readAppLocation(window.location.hash).section),
  );
  window.location.reload();
}
export function profileHeaders(): Record<string, string> {
  const profile = currentProfileId();
  return profile ? { [PROFILE_HEADER]: profile } : {};
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}
export async function api<T>(
  path: string,
  init?: RequestInit,
  profileId?: string | null,
): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has("Content-Type"))
    headers.set("Content-Type", "application/json");
  const selected = profileId === undefined ? currentProfileId() : profileId;
  if (selected) headers.set(PROFILE_HEADER, selected);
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
      typeof payload.retry_after_seconds === "number" &&
        Number.isFinite(payload.retry_after_seconds) &&
        payload.retry_after_seconds > 0
        ? Math.ceil(payload.retry_after_seconds)
        : undefined,
    );
  return payload as T;
}
export function downloadJson(name: string, data: unknown, indentation = 2) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, indentation)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
