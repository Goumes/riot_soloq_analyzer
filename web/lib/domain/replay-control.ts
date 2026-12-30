import { z } from "zod";

export const replayCommand = z.discriminatedUnion("action", [
  z.object({ action: z.literal("link") }).strict(),
  z
    .object({
      action: z.enum(["confirm", "read", "pause", "resume", "close", "window"]),
      link: z.string().uuid(),
    })
    .strict(),
  z
    .object({
      action: z.literal("cancelPreview"),
      link: z.string().uuid(),
      requestId: z.string().uuid(),
    })
    .strict(),
  z
    .object({
      action: z.literal("preview"),
      link: z.string().uuid(),
      requestId: z.string().uuid(),
      time: z.number().int().nonnegative(),
    })
    .strict(),
  z
    .object({
      action: z.literal("seek"),
      link: z.string().uuid(),
      time: z.number().int().nonnegative(),
    })
    .strict(),
]);
export type ReplayCommand = z.infer<typeof replayCommand>;
export type Playback = { time: number; paused: boolean; speed: number };
export type ReplayState = {
  link: string;
  source: "manual" | "verified" | "pending";
  playback: Playback;
  preview?:
    | "unavailable"
    | "moved"
    | { step: number }
    | { width: number; height: number; rgba: string };
  windowStatus?: "unique" | "missing" | "multiple" | "unstable" | "unknown";
};

export const otherListenerMessage =
  "Windows indica que otro proceso escucha en el puerto del reproductor. Puedes consultar el puerto TCP 2999 en el Monitor de recursos de Windows y seguir la revisión por texto.";

export const connectionStatus = z.enum([
  "listenerPresent",
  "noListener",
  "gameNoListener",
  "listenerUnknown",
  "otherListener",
  "gameOnIpv6",
  "linkedTls",
  "mode",
  "launchProcess",
  "changedVersion",
  "imageMismatch",
  "imageUnknown",
  "versionFormat",
  "versionFile",
  "versionMismatch",
  "process",
  "elevated",
  "connection",
  "owner",
  "certificate",
  "tls",
  "unavailable",
]);
export type ConnectionStatus = z.infer<typeof connectionStatus>;

export const preparationStatus = z.enum([
  "opening",
  "replayReported",
  "uncertainReplay",
  "gameReported",
  "gamePending",
  "client",
  "clientTls",
  "clientOwner",
  "clientProtocol",
  "region",
  "account",
  "accountUnknown",
  "clientBusy",
  "metadata",
  "incompatible",
  "expired",
  "downloading",
  "launchFailed",
  "cancelled",
  "enabled",
  "already",
  "running",
  "pending",
  "restored",
  "unchanged",
  "conflict",
  "busy",
  "unavailable",
]);
export type PreparationStatus = z.infer<typeof preparationStatus>;
