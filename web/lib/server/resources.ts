import { env } from "cloudflare:workers";
import { Repository } from "./repository.ts";
import { DEFAULT_PROFILE_ID } from "../domain/profiles.ts";
import { ProfilesRepository } from "./profiles.ts";
import { D1PayloadStore } from "./payload-store.ts";
import { localOwner, type WorkspaceOwner } from "./identity.ts";
export function storage() {
  if (!env.DB) throw new Error("El almacenamiento no está disponible.");
  return { db: env.DB, bucket: new D1PayloadStore(env.DB) };
}
export function repository(profileId = DEFAULT_PROFILE_ID, owner = localOwner) {
  const { db, bucket } = storage();
  return new Repository(db, bucket, profileId, owner.id);
}
export function profilesRepository(owner: WorkspaceOwner) {
  const { db, bucket } = storage();
  return new ProfilesRepository(db, bucket, owner);
}
export function runtimeSecret(name: string): string | undefined {
  return (
    (env as unknown as Record<string, string | undefined>)[name] ||
    process.env[name]
  );
}

export function replaySettings() {
  return env.SOLOQ_REPLAY_SETTINGS;
}

export function replayCheck() {
  return env.SOLOQ_REPLAY_CHECK;
}

export function replayRuntime() {
  return env.SOLOQ_REPLAY;
}

export function localBackupRuntime() {
  return env.SOLOQ_LOCAL_BACKUP;
}
