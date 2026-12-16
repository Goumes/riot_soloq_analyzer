import type { AppBootstrap, JsonRecord } from "../domain/types.ts";
import type { ProfilesRepository } from "./profiles.ts";
import { publicJob } from "./refresh.ts";
import type { Repository } from "./repository.ts";
import { keyStatus } from "./riot-credentials.ts";

export async function buildBootstrap(
  repo: Repository,
  profiles: ProfilesRepository,
  hosted: boolean,
  riotApiKey: string | undefined,
  segmentedBackup = false,
  riotSync?: { connected: boolean },
): Promise<AppBootstrap> {
  const [
    player,
    context,
    matches,
    annotations,
    sessions,
    ranks,
    staticData,
    settings,
    active,
    updated,
    availableProfiles,
    workspace,
  ] = await Promise.all([
    repo.player(),
    repo.context(),
    repo.listMatches(),
    repo.listAnnotations(),
    repo.listSessions(),
    repo.rankHistory(),
    repo.meta<Record<string, JsonRecord>>("static_data"),
    riotSync ? { riot_key_configured: riotSync.connected } : keyStatus(riotApiKey),
    repo.activeJob(),
    repo.meta<string>("updated_at"),
    profiles.list(),
    repo.workspace(),
  ]);
  const counts = new Map<string, number>();
  annotations.forEach((n) =>
    counts.set(n.match_id, (counts.get(n.match_id) || 0) + 1),
  );
  return {
    profiles: availableProfiles,
    active_profile_id: repo.profileId,
    workspace,
    player,
    context,
    matches: matches.map((m) => ({
      ...m,
      note_count: counts.get(m.match_id) || 0,
    })),
    annotations,
    sessions,
    rank_history: ranks,
    static_data: staticData || {},
    settings: {
      ...settings,
      hosted,
      ...(riotSync && { riot_group_session: true }),
      ...(segmentedBackup && { segmented_backup: true }),
    },
    active_refresh: active ? publicJob(active) : null,
    updated_at: updated,
  };
}
