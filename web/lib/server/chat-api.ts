import { decideCoachProposal } from "./coach-plan.ts";
import { z } from "zod";
import {
  chatMessageInputSchema,
  chatThreadInputSchema,
  coachCompletionSchema,
  coachToolRequestSchema,
} from "../domain/chat.ts";
import { body, HttpError, json } from "./http.ts";
import { requireWebOrigin } from "./identity.ts";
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

export async function readCoachCallback(
  request: Request,
  path: string[],
  token: string,
  hosted = false,
) {
  const [scope, resource, id, action] = path;
  if (scope !== "coach" || request.method !== "POST") return null;
  const tools = resource === "tools" && path.length === 2;
  const complete =
    resource === "runs" && id && action === "complete" && path.length === 4;
  if (!tools && !complete) return null;
  if (hosted) throw new HttpError(404, "Esta operación no existe.");
  if (!(await validCoachToken(request, token)))
    throw new HttpError(401, "La conexión del agente no está autorizada.");
  const value = await body(request);
  if (tools) {
    const tool = parse(coachToolRequestSchema, value);
    return {
      kind: "tools",
      threadId: tool.thread_id,
      runId: tool.run_id,
      tool,
    } as const;
  }
  const runId = parse(z.string().min(1).max(150), id);
  const result = parse(coachCompletionSchema, value);
  return {
    kind: "complete",
    threadId: result.thread_id,
    runId,
    result,
  } as const;
}

export async function handleCoachCallback(
  callback: NonNullable<Awaited<ReturnType<typeof readCoachCallback>>>,
  deps: ChatDependencies,
) {
  if (callback.kind === "complete")
    return json(await completeChatRun(deps, callback.runId, callback.result));
  const { threadId, runId, tool } = callback;
  return json({
    result: await runCoachTool(
      deps,
      threadId,
      tool.name,
      tool.arguments,
      runId,
    ),
  });
}

export async function handleChatApi(
  request: Request,
  path: string[],
  deps: ChatDependencies,
): Promise<Response> {
  const callback = await readCoachCallback(request, path, deps.token);
  if (callback) return handleCoachCallback(callback, deps);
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
  if (
    resource === "threads" &&
    id &&
    action === "confirm-review" &&
    method === "POST"
  ) {
    requireWebOrigin(request);
    if (await validCoachToken(request, deps.token))
      throw new HttpError(403, "Confirma desde tu conversación.");
    const input = parse(
      z.strictObject({
        profile_id: z.string().min(1).max(150),
        message_id: z.string().min(1).max(150),
      }),
      await body(request),
    );
    if (input.profile_id !== deps.chats.profileId)
      throw new HttpError(409, "El perfil ha cambiado.");
    return json(await deps.chats.confirmReview(id, input.message_id));
  }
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
    (action === "apply" || action === "reject") &&
    method === "POST"
  ) {
    requireWebOrigin(request);
    if (await validCoachToken(request, deps.token))
      throw new HttpError(403, "Confirma la propuesta desde tu conversación.");
    if (deps.desktop) {
      const proposal = await deps.chats.proposal(id);
      if (!proposal || (proposal.kind !== "goal" && proposal.kind !== "plan"))
        throw new HttpError(403, "Elige una propuesta de entrenamiento.");
      const origin = await deps.chats.activeMessage(
        proposal.thread_id,
        proposal.run_id,
      );
      if (action === "apply" && origin?.status !== "completed")
        throw new HttpError(409, "La propuesta requiere un turno completado.");
    }
    const decision = parse(
      z
        .object({
          profile_id: z.string().min(1).max(150),
          version: z.string().min(1).max(150),
        })
        .strict(),
      await body(request),
    );
    return json(
      await decideCoachProposal(deps, id, decision, action === "reject"),
    );
  }
  throw new HttpError(404, "Esta operación de coaching no existe.");
}
