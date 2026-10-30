import { env, waitUntil } from "cloudflare:workers";
import { ChatRepository } from "./chat-repository.ts";
import { HttpCoachBridge } from "./chat-bridge.ts";
import { repository, runtimeSecret } from "./resources.ts";
import type { ChatDependencies } from "./chat.ts";
export function chatRepository() {
  if (!env.DB || !env.BUCKET)
    throw new Error("El almacenamiento no está disponible.");
  return new ChatRepository(env.DB, env.BUCKET);
}
export function chatDependencies(): ChatDependencies {
  const token = runtimeSecret("SOLOQ_COACH_BRIDGE_TOKEN") || "";
  return {
    repository: repository(),
    chats: chatRepository(),
    bridge: new HttpCoachBridge(
      runtimeSecret("SOLOQ_COACH_BRIDGE_URL") || "http://127.0.0.1:8767",
      token,
    ),
    appUrl: runtimeSecret("SOLOQ_COACH_APP_URL") || "http://127.0.0.1:5173",
    token,
    keepAlive: waitUntil,
  };
}
