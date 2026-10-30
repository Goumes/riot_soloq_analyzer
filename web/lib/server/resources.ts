import { env } from "cloudflare:workers";
import { Repository } from "./repository.ts";
import { DEFAULT_PROFILE_ID } from "../domain/profiles.ts";
import { ProfilesRepository } from "./profiles.ts";
export function storage() {
  if (!env.DB || !env.BUCKET)
    throw new Error("El almacenamiento no está disponible.");
  return { db: env.DB, bucket: env.BUCKET };
}
export function repository(profileId = DEFAULT_PROFILE_ID) {
  const { db, bucket } = storage();
  return new Repository(db, bucket, profileId);
}
export function profilesRepository() {
  const { db, bucket } = storage();
  return new ProfilesRepository(db, bucket);
}
export function runtimeSecret(name: string): string | undefined {
  return (
    (env as unknown as Record<string, string | undefined>)[name] ||
    process.env[name]
  );
}
