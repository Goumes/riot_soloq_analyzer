declare namespace Cloudflare {
  interface Env {
    SOLOQ_REPLAY_SETTINGS?: import("./lib/server/replay-control.ts").ReplaySettings;
    SOLOQ_REPLAY_CHECK?: (
      signal: AbortSignal,
      target: { profile: string; match: string },
    ) => Promise<unknown>;
    SOLOQ_REPLAY?: import("./lib/server/replay-control.ts").ReplayRuntime;
    DB?: D1Database;
    ASSETS?: Fetcher;
    SOLOQ_LOCAL_BACKUP?: import("./lib/server/local-profile-backup.ts").LocalBackupRuntime;
    SOLOQ_RIOT_SYNC?: import("./lib/server/riot-sync-runtime.ts").RiotSyncRuntime;
    SOLOQ_COACH_READY?: Promise<void>;
  }
}
