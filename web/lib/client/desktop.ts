"use client";
import { useSyncExternalStore } from "react";

export interface DesktopApplication {
  info(): Promise<{ version: string }>;
  recoverCoach(): Promise<{ ok: boolean }>;
  openCoachLogin(url: string): Promise<{ ok: boolean }>;
  saveRiotKey(key: string): Promise<{ ok: boolean }>;
  importInstallation(
    kind?: "folder" | "zip",
  ): Promise<{ ok?: boolean; canceled?: boolean }>;
  openDataFolder(): Promise<unknown>;
  openReleases(): Promise<unknown>;
}
declare global {
  interface Window {
    soloqDesktop?: DesktopApplication;
  }
}
export function desktopApplication() {
  return typeof window !== "undefined" ? window.soloqDesktop : undefined;
}
const subscribe = () => () => {};
export function useDesktopApplication() {
  return useSyncExternalStore(subscribe, desktopApplication, () => undefined);
}
