declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    ASSETS?: Fetcher;
    SOLOQ_LOCAL_BACKUP?: import("./lib/server/local-profile-backup.ts").LocalBackupRuntime;
    SOLOQ_COACH_READY?: Promise<void>;
  }
}
