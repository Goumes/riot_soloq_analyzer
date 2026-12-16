import { ValidationError } from "../domain/importer.ts";
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public retryAfter?: number,
  ) {
    super(message);
  }
}
export function json(value: unknown, status = 200) {
  return Response.json(value, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
export function route<Context>(
  fn: (request: Request, context: Context) => Promise<Response>,
  acceptsContentType?: (type: string, context: Context) => boolean,
) {
  return async (request: Request, context: Context) => {
    try {
      if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) {
        const origin = request.headers.get("origin");
        if (origin && origin !== new URL(request.url).origin)
          throw new HttpError(
            403,
            "El origen de la solicitud no está permitido.",
          );
        const type = request.headers.get("content-type") || "";
        if (
          (request.body !== null ||
            ["POST", "PUT", "PATCH"].includes(request.method)) &&
          !type.includes("application/json") &&
          !acceptsContentType?.(type.split(";", 1)[0].trim(), context)
        )
          throw new HttpError(415, "Envía un documento JSON.");
      }
      return await fn(request, context);
    } catch (error) {
      if (error instanceof HttpError)
        return json(
          { error: error.message, retry_after_seconds: error.retryAfter },
          error.status,
        );
      if (error instanceof ValidationError || error instanceof SyntaxError)
        return json({ error: error.message }, 400);
      console.error(
        "Application request failed",
        error instanceof Error ? error.name : "UnknownError",
      );
      return json(
        {
          error:
            "No se pudo completar la operación. Los datos anteriores se han conservado.",
        },
        500,
      );
    }
  };
}
export async function body(request: Pick<Request, "body" | "headers">, maxBytes = 1024 * 1024) {
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > maxBytes)
    throw new HttpError(413, "El archivo es demasiado grande.");
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, "La solicitud está vacía.");
  const chunks: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.byteLength;
    if (n > maxBytes) {
      await reader.cancel();
      throw new HttpError(413, "El archivo es demasiado grande.");
    }
    chunks.push(value);
  }
  const all = new Uint8Array(n);
  let offset = 0;
  for (const c of chunks) {
    all.set(c, offset);
    offset += c.length;
  }
  return JSON.parse(new TextDecoder().decode(all)) as unknown;
}
