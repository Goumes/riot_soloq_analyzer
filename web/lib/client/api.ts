import { profileNavigation } from "./history-start.ts";
import { MAX_BACKUP_MANIFEST_BYTES } from "../domain/backup-limits.ts";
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
    profileNavigation(id, destination === "home"),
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
function requestApi(
  path: string,
  init?: RequestInit,
  profileId?: string | null,
) {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has("Content-Type"))
    headers.set("Content-Type", "application/json");
  const selected = profileId === undefined ? currentProfileId() : profileId;
  if (selected) headers.set(PROFILE_HEADER, selected);
  return fetch(path, { ...init, headers });
}
export async function api<T>(
  path: string,
  init?: RequestInit,
  profileId?: string | null,
): Promise<T> {
  const response = await requestApi(path, init, profileId);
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
const segmentedBackupPath = "/api/backup/segmented";
export async function restoreSegmentedBackup(file: File, profileId: string) {
  const prefix = new Uint8Array(
    await file.slice(0, MAX_BACKUP_MANIFEST_BYTES + 1).arrayBuffer(),
  );
  const manifestEnd = prefix.indexOf(10);
  if (manifestEnd < 1)
    throw new Error("No se encontró el manifiesto de la copia segmentada.");
  const digest = new Uint8Array(
    await crypto.subtle.digest("SHA-256", prefix.subarray(0, manifestEnd)),
  );
  const id = Array.from(digest, (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  const progress = await api<{ segments: number; bytes: number }>(
    `${segmentedBackupPath}?resume=${id}`,
    undefined,
    profileId,
  );
  if (
    progress.segments &&
    (progress.bytes < manifestEnd + 1 || progress.bytes > file.size)
  )
    throw new Error(
      "El archivo seleccionado no coincide con la copia en curso.",
    );
  return api<{ imported: number; updated: number }>(
    segmentedBackupPath,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-ndjson",
        "X-SoloQ-Backup-Id": id,
        "X-SoloQ-Backup-From": String(progress.segments),
      },
      body: progress.segments
        ? new Blob([
            prefix.subarray(0, manifestEnd + 1),
            file.slice(progress.bytes),
          ])
        : file,
    },
    profileId,
  );
}
export async function downloadSegmentedBackup(profileId: string) {
  const response = await requestApi(segmentedBackupPath, undefined, profileId);
  if (!response.ok) {
    const payload = (await response.json().catch(() => undefined)) as
      { error?: string } | undefined;
    throw new ApiError(
      response.status,
      payload?.error || "No se pudo descargar la copia segmentada.",
    );
  }
  if (response.headers.get("content-type") !== "application/x-ndjson")
    throw new ApiError(
      response.status,
      "La respuesta no contiene una copia segmentada.",
    );
  downloadFile("soloq-lab-respaldo.soloq-backup", await response.blob());
}
export function downloadJson(name: string, data: unknown, indentation = 2) {
  downloadFile(
    name,
    new Blob([JSON.stringify(data, null, indentation)], {
      type: "application/json",
    }),
  );
}
function downloadFile(name: string, file: Blob) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
