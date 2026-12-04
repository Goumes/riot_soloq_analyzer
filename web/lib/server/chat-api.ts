import { applyCoachProposal } from "./coach-plan.ts";
import { z } from "zod";
import {
  chatMessageInputSchema,
  chatThreadInputSchema,
  coachToolRequestSchema,
} from "../domain/chat.ts";
import { body, HttpError, json } from "./http.ts";
import { resolveCoachReferences } from "./coach-references.ts";
import { resolveEvidenceReferences } from "./coach-evidence.ts";
import { unverifiedSourceId } from "../domain/coach-references.ts";
import {
  cancelChat,
  chatDetail,
  completeChatRun,
  createChatThread,
  runCoachTool,
  sendChatMessage,
  type ChatDependencies,
} from "./chat.ts";

function parse<S extends z.ZodTypeAny>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input);
  if (!result.success)
    throw new HttpError(
      400,
      "La solicitud de coaching no tiene un formato válido.",
    );
  return result.data;
}
export async function validCoachToken(request: Request, expected: string) {
  if (expected.length < 32) return false;
  const header = request.headers.get("authorization") || "";
  if (!header.startsWith("Bearer ")) return false;
  const actual = header.slice(7);
  // Hash fixed-length buffers, then compare every byte without an early exit.
  const hashes = await Promise.all(
    [actual, expected].map((value) =>
      crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
  );
  const a = new Uint8Array(hashes[0]),
    b = new Uint8Array(hashes[1]);
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) mismatch |= a[i] ^ b[i];
  return mismatch === 0;
}
export async function handleChatApi(
  request: Request,
  path: string[],
  deps: ChatDependencies,
): Promise<Response> {
  const [, resource, id, action] = path,
    method = request.method;
  if (resource === "references" && !id && method === "POST") {
    const input = parse(
      z
        .object({ ids: z.array(z.string().min(1).max(200)).min(1).max(100) })
        .strict(),
      await body(request),
    );
    const versioned = (id: string) =>
      id.startsWith("source:") || id === unverifiedSourceId;
    const [existing, sources] = await Promise.all([
      resolveCoachReferences(
        deps.repository,
        input.ids.filter((id) => !versioned(id)),
      ),
      resolveEvidenceReferences(
        deps.repository,
        deps.chats,
        input.ids.filter(versioned),
      ),
    ]);
    const references = new Map(
      [...existing, ...sources].map((reference) => [reference.id, reference]),
    );
    return json({
      references: [...new Set(input.ids)].map((id) => references.get(id)),
    });
  }
  if (resource === "status" && method === "GET")
    return json(await deps.bridge.status());
  if (resource === "recover" && method === "POST") {
    parse(z.object({}).strict(), await body(request));
    return json(await deps.bridge.recover());
  }
  if (resource === "auth" && id === "cancel" && method === "POST") {
    parse(z.object({}).strict(), await body(request));
    return json(await deps.bridge.cancelLogin());
  }
  if (resource === "usage" && !id && method === "GET") {
    const query = new URL(request.url).searchParams;
    if (
      Array.from(query.keys()).some((key) => key !== "force") ||
      query.getAll("force").length > 1 ||
      (query.has("force") && !["true", "false"].includes(query.get("force")!))
    )
      throw new HttpError(
        400,
        "La solicitud de uso no tiene un formato válido.",
      );
    return json(await deps.bridge.usage(query.get("force") === "true"));
  }
  if (resource === "auth" && id === "login" && method === "POST")
    return json(
      await deps.bridge.login(
        parse(
          z.object({ method: z.enum(["browser", "device"]) }).strict(),
          await body(request),
        ).method,
      ),
    );
  if (resource === "auth" && id === "logout" && method === "POST") {
    parse(z.object({}).strict(), await body(request));
    return json(await deps.bridge.logout());
  }
  if (resource === "threads" && !id && method === "GET")
    return json(await deps.chats.listThreads());
  if (resource === "threads" && !id && method === "POST")
    return json(
      await createChatThread(
        deps,
        parse(chatThreadInputSchema, await body(request)),
      ),
      201,
    );
  if (resource === "threads" && id && !action && method === "GET")
    return json(await chatDetail(deps, id));
  if (resource === "threads" && id && !action && method === "PATCH") {
    const input = parse(
      z
        .object({
          title: z.string().trim().min(1).max(120),
          automatic: z.boolean().optional(),
        })
        .strict(),
      await body(request),
    );
    return json(
      await deps.chats.renameThread(id, input.title, input.automatic),
    );
  }
  if (
    resource === "threads" &&
    id &&
    action === "messages" &&
    method === "POST"
  )
    return sendChatMessage(
      deps,
      id,
      parse(chatMessageInputSchema, await body(request)),
    );
  if (
    resource === "threads" &&
    id &&
    action === "cancel" &&
    method === "POST"
  ) {
    parse(z.object({}).strict(), await body(request));
    return json(await cancelChat(deps, id));
  }
  if (
    resource === "proposals" &&
    id &&
    action === "apply" &&
    method === "POST"
  ) {
    parse(z.object({}).strict(), await body(request));
    return json(await applyCoachProposal(deps, id));
  }
  if (resource === "runs" && id && action === "complete" && method === "POST") {
    if (!(await validCoachToken(request, deps.token)))
      throw new HttpError(401, "La conexión del agente no está autorizada.");
    const result = parse(
      z
        .object({
          thread_id: z.string().min(1).max(150),
          status: z.enum(["completed", "failed", "interrupted"]),
          text: z.string().max(500000),
          provider_thread_id: z.string().max(300).optional(),
          code: z.string().max(100).optional(),
          error: z.string().max(1000).optional(),
          usage: z.record(z.string(), z.unknown()).optional(),
        })
        .strict(),
      await body(request),
    );
    return json(await completeChatRun(deps, id, result));
  }
  if (resource === "tools" && method === "POST") {
    if (!(await validCoachToken(request, deps.token)))
      throw new HttpError(401, "La conexión del agente no está autorizada.");
    const tool = parse(coachToolRequestSchema, await body(request));
    return json({
      result: await runCoachTool(
        deps,
        tool.thread_id,
        tool.name,
        tool.arguments,
        tool.run_id,
      ),
    });
  }
  throw new HttpError(404, "Esta operación de coaching no existe.");
}
