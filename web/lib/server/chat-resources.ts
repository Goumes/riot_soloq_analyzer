import { waitUntil } from "cloudflare:workers";
import { ChatRepository } from "./chat-repository.ts";
import { HttpCoachBridge, type CoachBridge } from "./chat-bridge.ts";
import { runtimeSecret, storage } from "./resources.ts";
import type { ChatDependencies } from "./chat.ts";
import type { Repository } from "./repository.ts";
import { unavailableCoachUsage } from "../domain/usage.ts";
import { HttpError } from "./http.ts";

const hostedApproval =
  "El Coach web necesita una integración autorizada de Sign in with ChatGPT.";

async function unavailable(): Promise<never> {
  throw new HttpError(503, hostedApproval);
}
const hostedPending: CoachBridge = {
  status: async () => ({
    connected: false,
    authenticated: false,
    state: "unavailable",
    models: [],
    message: hostedApproval,
  }),
  usage: async () => unavailableCoachUsage(),
  login: unavailable,
  logout: unavailable,
  recover: unavailable,
  cancelLogin: unavailable,
  turn: unavailable,
  cancel: unavailable,
  run: async () => null,
};

export function chatRepository(profileId: string) {
  const { db, bucket } = storage();
  return new ChatRepository(db, bucket, profileId);
}

export function chatDependencies(
  repository: Repository,
  hosted: boolean,
): ChatDependencies {
  const token = hosted ? "" : runtimeSecret("SOLOQ_COACH_BRIDGE_TOKEN") || "";
  return {
    repository,
    chats: chatRepository(repository.profileId),
    bridge: hosted
      ? hostedPending
      : new HttpCoachBridge(
          runtimeSecret("SOLOQ_COACH_BRIDGE_URL") || "http://127.0.0.1:8767",
          token,
        ),
    appUrl: hosted
      ? ""
      : runtimeSecret("SOLOQ_COACH_APP_URL") || "http://127.0.0.1:5173",
    token,
    keepAlive: waitUntil,
    consultationOnly: runtimeSecret("SOLOQ_DESKTOP_PERSISTENT") === "1",
  };
}
