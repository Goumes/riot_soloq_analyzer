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

// A session can surface comparable evidence, never reactivate a closed agreement.
export async function closedComparisons(
  repo: Pick<Repository, "match">,
  goals: Goal[],
  matches: MatchSummary[],
  notes: import("../domain/types.ts").Annotation[],
) {
  const comparisons = [];
  for (const goal of goals) {
    const closure = goal.personal_history?.decisions.at(-1);
    const agreement = goal.agreement;
    if (
      goal.status !== "completed" ||
      !agreement ||
      closure?.action !== "achieved" ||
      closure.agreementId !== agreement.id
    )
      continue;
    const later = matches.filter((m) => m.game_start_timestamp > closure.at);
    const [report] = await personalReports(
      repo,
      [{ ...goal, status: "active" }],
      later,
    );
    const { observations, summary } = report.reading;
    if (!observations.length) continue;
    const m = agreement.terms.measure;
    const valid = observations.filter((o) => o.state === "observed");
    const examples = observations.flatMap((o) => {
      const note = notes.find(
        (n) =>
          n.goal_id === goal.id &&
          n.match_id === o.matchId &&
          n.exercise_applied === false &&
          n.body.trim() &&
          (n.event_id || n.timestamp_seconds != null),
      );
      return note
        ? [
            {
              matchId: o.matchId,
              event: note.event_id,
              seconds: note.timestamp_seconds,
              reflection: note.body.slice(0, 400),
            },
          ]
        : [];
    });
    let repeated = false;
    if (m && summary && summary.value !== null) {
      const misses = (value: number) =>
        m.target.direction === "range"
          ? value < m.target.min || value > m.target.max
          : (m.target.direction === "up" ? 1 : -1) * (value - m.reference) <
            m.target.threshold;
      repeated =
        valid.length >= m.minimumGames &&
        (!m.windowGames || m.windowGames === observations.length) &&
        valid.length === observations.length &&
        misses(summary.value) &&
        valid.filter((o) => {
          if (m.rule.aggregate !== "count")
            return o.value !== null && misses(o.value);
          const low =
            m.target.direction === "up" ||
            (m.target.direction === "range" && summary.value! < m.target.min);
          return (
            "numerator" in o && (low ? o.numerator === 0 : o.numerator > 0)
          );
        }).length >= 2;
    }
    if (!m)
      repeated =
        examples.length >= Math.max(2, agreement.terms.reviewAfterGames ?? 0);
    comparisons.push({
      goalId: goal.id,
      terms: agreement.terms,
      closedAt: closure.at,
      reason: closure.reason,
      closureEvidence: closure.evidence.map((e) => e.matchId),
      repeated,
      observations: m ? observations : undefined,
      examples,
      limit: repeated
        ? "Son candidatos. Contrasta cada ejemplo con la situación y el criterio de cierre acordados. Si no se acredita la repetición, pregunta antes de proponer retomar."
        : "Evidencia insuficiente. No afirmes repetición ni propongas reactivar.",
    });
  }
  return comparisons;
}
