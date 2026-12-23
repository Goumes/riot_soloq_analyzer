import { personalReports } from "./personal-training.ts";
import type { AppBootstrap, JsonRecord } from "../domain/types.ts";
import type { ProfilesRepository } from "./profiles.ts";
import { readHistory } from "./history.ts";
import { publicJob } from "./refresh.ts";
import type { Repository } from "./repository.ts";
import { keyStatus } from "./riot-credentials.ts";

export async function buildBootstrap(
  repo: Repository,
  profiles: ProfilesRepository,
  hosted: boolean,
  riotApiKey: string | undefined,
  segmentedBackup = false,
  riotSync = false,
  replay = false,
  diagnostic = false,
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
    riotSync ? { riot_key_configured: true } : keyStatus(riotApiKey),
    repo.activeJob(),
    repo.meta<string>("updated_at"),
    profiles.list(),
    repo.workspace(),
  ]);
  const history = player ? await readHistory(repo, player) : null;
  const saved = new Set(matches.map((m) => m.match_id));
  const counts = new Map<string, number>();
  annotations.forEach((n) =>
    counts.set(n.match_id, (counts.get(n.match_id) || 0) + 1),
  );
  const coverage = history
    ? {
        pending: history.pending.filter((id) => !saved.has(id)).length,
        gaps: Math.max(0, history.runs.length - 1),
        confirmed: history.confirmed,
        end: history.end,
      }
    : undefined;
  const reports = await personalReports(
    repo,
    context?.active_goals ?? [],
    matches,
    coverage,
  );
  return {
    ...(reports.length ? { personal_training: reports } : {}),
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
      ...(diagnostic && { replay_check: true }),
      ...(replay && { replay_control: true }),
      ...(riotSync && { riot_group_sync: true }),
      ...(segmentedBackup && { segmented_backup: true }),
    },
    ...(coverage && { history: coverage }),
    active_refresh: active ? publicJob(active) : null,
    updated_at: updated,
  };
}
