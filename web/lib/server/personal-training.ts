import {
  personalReading,
  trainingPopulation,
} from "../domain/training-reading.ts";
import { personalComparison } from "../domain/personal-progress.ts";
import type { Goal, MatchSummary, HistorySummary } from "../domain/types.ts";
import type { Repository } from "./repository.ts";
import { readHistory } from "./history.ts";

// Read only the current profile's confirmed versions. Never refill a gap via Riot.
export async function personalReports(
  repo: Pick<Repository, "match">,
  goals: Goal[],
  matches: MatchSummary[],
  history?: HistorySummary,
) {
  const reports = [];
  const cache = new Map<string, MatchSummary>();
  for (const goal of goals) {
    const agreement = goal.agreement;
    if (!agreement || goal.status !== "active") continue;
    let rows = matches;
    if (agreement.terms.measure?.rule.source === "events") {
      const { baseline, practice } = trainingPopulation(agreement, matches);
      rows = [];
      for (const m of [...baseline, ...practice]) {
        if (!m.timeline_available || m.timeline_valid_for_events === false) {
          rows.push(m);
          continue;
        }
        if (!cache.has(m.match_id)) {
          const detail = await repo
            .match(m.match_id, { includeEvidenceVersion: true })
            .catch(() => null);
          cache.set(
            m.match_id,
            detail &&
              detail.match_id === m.match_id &&
              detail.evidence_version === m.evidence_version
              ? { ...m, timeline: detail.timeline }
              : m,
          );
        }
        rows.push(cache.get(m.match_id)!);
      }
    }
    const reading = personalReading(agreement, rows);
    reports.push({
      goalId: goal.id,
      agreement,
      reading,
      comparison: personalComparison(agreement, reading),
      partial:
        !history ||
        history.end !== "exhausted" ||
        history.gaps > 0 ||
        history.pending > 0,
    });
  }
  return reports;
}
export async function coachPersonalReports(
  repo: Repository,
  goals: Goal[],
  matches: MatchSummary[],
) {
  if (!goals.some((g) => g.agreement)) return {};
  const player = await repo.player();
  const history = player ? await readHistory(repo, player) : null;
  const ids = new Set(matches.map((m) => m.match_id));
  const reports = await personalReports(
    repo,
    goals,
    matches,
    history
      ? {
          end: history.end,
          gaps: Math.max(0, history.runs.length - 1),
          pending: history.pending.filter((id) => !ids.has(id)).length,
        }
      : undefined,
  );
  return { personal_training: reports };
}
