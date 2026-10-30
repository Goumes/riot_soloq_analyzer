import { env } from "cloudflare:workers";
import { Repository } from "./repository.ts";
export function repository() {
  if (!env.DB || !env.BUCKET)
    throw new Error("El almacenamiento no está disponible.");
  return new Repository(env.DB, env.BUCKET);
}
export function runtimeSecret(name: string): string | undefined {
  return (
    (env as unknown as Record<string, string | undefined>)[name] ||
    process.env[name]
  );
}
