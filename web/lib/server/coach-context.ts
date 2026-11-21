import type { ChatMessage, ChatThread } from "../domain/chat.ts";
import type {
  Annotation,
  CoachingContext,
  Goal,
  MatchSummary,
} from "../domain/types.ts";
import { trainingRole } from "../domain/profiles.ts";
import {
  currentReviewDefinition,
  evolutionSourceVersion,
  reviewDefinition,
} from "../domain/training-review.ts";
import { metricComparison, practiceEvidence } from "../domain/evolution.ts";
import {
  trainingMetric,
  TRAINING_METRICS,
  TRAINING_SKILLS,
} from "../domain/training-metrics.ts";
import type { Repository } from "./repository.ts";
import { coachPacket, referencedIds, scopedComparison } from "./coach.ts";
import {
  citationCatalog,
  goalReference,
  matchReferences,
} from "./coach-references.ts";

export type CoachIntent =
  "match" | "progress" | "training" | "general" | "conversation";
const normalized = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
/** Routing is only an eager-data hint. Every omitted source stays available through tools. */
export function coachIntent(question: string): CoachIntent {
  const q = normalized(question);
  if (
    /ultima partida|esta partida|esa partida|analic.*partida|analiz.*partida|\b[a-z0-9]+_\d+\b|reflexion|anotaci|he anadido.*nota/.test(
      q,
    )
  )
    return "match";
  if (/evoluci|progres|he mejorado|compar|tendencia|historico/.test(q))
    return "progress";
  if (/objetiv|entren|\bplan\b|ejercici|practicar/.test(q)) return "training";
  if (
    /\b(como|cuando|que es|explica|por que)\b/.test(q) &&
    /freeze|slow ?push|oleada|ward|runas|build|matchup|kite|farm|rotar|campeon|funciona/.test(
      q,
    ) &&
    !/mi partida|mis partidas|esa jugada/.test(q)
  )
    return "general";
  return "conversation";
}
function fields<T extends object>(value: T, keys: readonly string[]) {
  return Object.fromEntries(
    keys
      .filter((key) => key in value)
      .map((key) => [key, (value as Record<string, unknown>)[key]]),
  );
}
/** Explicit projection prevents imported/raw Match-V5 payloads from leaking into every prompt. */
export function compactMatch(match: MatchSummary) {
  return fields(match, [
    "match_id",
    "game_start_timestamp",
    "champion",
    "role",
    "patch",
    "win",
    "game_duration_seconds",
    "kills",
    "deaths",
    "assists",
    "cs",
    "cs_per_min",
    "damage_per_min",
    "turret_damage",
    "gold",
    "kill_participation_percent",
    "metrics",
    "checkpoint_deltas",
    "data_quality",
    "bot_lane",
    "lane_opponent",
    "timeline_available",
    "timeline_valid_for_events",
  ]);
}
export function matchIndex(match: MatchSummary) {
  return fields(match, [
    "match_id",
    "game_start_timestamp",
    "champion",
    "role",
    "patch",
    "win",
    "game_duration_seconds",
    "kills",
    "deaths",
    "assists",
    "cs_per_min",
    "data_quality",
    "timeline_available",
  ]);
}
function compactGoal(goal: Goal) {
  return fields(goal, [
    "id",
    "status",
    "focus",
    "exercise",
    "champion",
    "role",
    "after_game_start_timestamp",
    "review_after_games",
    "monitor_metrics",
    "skill",
    "success_criterion",
  ]);
}
export function compactProfile(context: CoachingContext | null) {
  return context
    ? { player: context.player, player_profile: context.player_profile }
    : null;
}
export function trainingOptions() {
  return {
    skills: TRAINING_SKILLS,
    metrics: TRAINING_METRICS.map(({ id, label }) => ({ id, label })),
  };
}
async function evolutionReviews(
  goals: Goal[],
  matches: MatchSummary[],
  notes: Annotation[],
  role: string,
) {
  const relevant = matches.filter((m) => m.role === role);
  return Promise.all(
    goals.map(async (goal) => {
      const version = await evolutionSourceVersion(goal, relevant, notes, role);
      const practice = new Set(
        practiceEvidence(goal, relevant, notes).match_ids,
      );
      return {
        goal_id: goal.id,
        source_version: version,
        definition: currentReviewDefinition(goal),
        player_reflections: notes
          .filter((n) => n.goal_id === goal.id && practice.has(n.match_id))
          .slice(0, 3)
          .map((n) => ({
            source: "player_reflection_not_verified",
            match_id: n.match_id,
            body: n.body.slice(0, 400),
            exercise_applied: n.exercise_applied,
            truncated: n.body.length > 400,
          })),
        last_assessment: goal.coach_assessment
          ? {
              ...goal.coach_assessment,
              current: goal.coach_assessment.source_version === version,
            }
          : null,
      };
    }),
  );
}
function goalMetricReadings(
  goals: Goal[],
  matches: MatchSummary[],
  role: string,
) {
  return goals.map((goal) => {
    const section = reviewDefinition(goal).sections.find(
      (s) => s.kind === "metrics",
    );
    return {
      goal_id: goal.id,
      metrics: (section?.kind === "metrics" ? section.metric_ids : []).map(
        (id) => {
          const metric = trainingMetric(id)!;
          const comparable = matches.filter(
            (m) =>
              m.role === role &&
              (!goal.champion || m.champion === goal.champion),
          );
          const { current, previous, delta, enough, mixed, reason } =
            metricComparison(
              comparable,
              metric,
              5,
              "mean",
              goal.after_game_start_timestamp ?? undefined,
            );
          return {
            id,
            label: metric.label,
            unit: metric.unit,
            current,
            previous,
            scope: {
              matches_per_block: 5,
              aggregation: metric.numerator ? "time_weighted_rate" : "mean",
              champion: goal.champion ?? null,
              role,
            },
            delta: goal.after_game_start_timestamp == null ? null : delta,
            enough: goal.after_game_start_timestamp != null && enough,
            mixed,
            reason:
              goal.after_game_start_timestamp == null
                ? "Falta la fecha de inicio del objetivo."
                : reason,
          };
        },
      ),
    };
  });
}

/** Export packets remain complete; integrated chat receives only this match's selected evidence. */
export async function coachingEvidence(
  repo: Repository,
  matchId: string,
  options: {
    event_id?: string;
    at_seconds?: number;
    offset?: number;
    limit?: number;
  } = {},
) {
  if (
    options.event_id ||
    options.at_seconds !== undefined ||
    options.offset !== undefined
  ) {
    const detail = await repo.match(matchId);
    if (!detail) return null;
    const timeline = detail.timeline;
    const events = (timeline?.events ?? []).filter(
      (e) =>
        (!options.event_id || e.event_id === options.event_id) &&
        (options.at_seconds === undefined ||
          Math.abs(e.timestamp_seconds - options.at_seconds) <= 90),
    );
    const offset = options.offset ?? 0,
      limit = options.limit ?? 12;
    const page = events.slice(offset, offset + limit).map((e) => {
      const { damage_details: _, ...event } = e;
      return event;
    });
    const neededEvents = new Set<string>(),
      neededSnapshots = new Set<string>();
    referencedIds(page, neededEvents, neededSnapshots);
    const snapshots = (timeline?.snapshots ?? []).filter(
      (s) =>
        neededSnapshots.has(s.snapshot_id) ||
        (options.at_seconds !== undefined &&
          Math.abs(s.timestamp_seconds - options.at_seconds) <= 90),
    );
    const refs = new Set(page.map((e) => e.event_id));
    snapshots.forEach((s) => refs.add(s.snapshot_id));
    return {
      match_id: matchId,
      timeline_quality: timeline?.data_quality ?? {
        status: "timeline_unavailable",
      },
      events: page,
      snapshots,
      total_events: events.length,
      next_offset: events.length > offset + limit ? offset + limit : null,
      citations: citationCatalog(
        matchReferences(detail, detail).filter(
          (r) => r.kind === "match" || refs.has(r.id),
        ),
      ),
    };
  }
  const packet = await coachPacket(repo, {
    match_ids: [matchId],
    goal_ids: [],
  });
  // Candidates already occur in evidence.events: keep one canonical event record.
  return {
    match_id: matchId,
    timeline_quality: packet.timeline_quality,
    review_sequences: packet.review_sequences,
    death_review_candidates: packet.death_review_candidates.map((e) => ({
      event_id: e.event_id,
      selection_reason: e.selection_reason,
    })),
    evidence: packet.evidence,
    annotations: packet.annotations,
    citations: packet.citations,
  };
}

export async function trainingContext(repo: Repository, goalIds?: string[]) {
  const [context, all, notes] = await Promise.all([
    repo.context(),
    repo.listMatches(),
    repo.listAnnotations(),
  ]);
  const role = trainingRole(context);
  const goals =
    context?.active_goals.filter(
      (g) =>
        (!g.role || g.role === role) &&
        (goalIds ? goalIds.includes(g.id) : g.status === "active"),
    ) ?? [];
  return {
    ...compactProfile(context),
    active_goals: goals.map(compactGoal),
    goal_progress: goals.map((g) => ({
      goal_id: g.id,
      ...practiceEvidence(
        g,
        all.filter((m) => m.role === role),
        notes,
      ),
    })),
    training_options: trainingOptions(),
    evolution_reviews: await evolutionReviews(goals, all, notes, role),
    goal_metrics: goalMetricReadings(goals, all, role),
    citations: citationCatalog(goals.map(goalReference)),
  };
}

export async function buildPlayerContext(
  repo: Repository,
  thread: Pick<ChatThread, "match_ids" | "goal_ids">,
  question: string,
  messages: ChatMessage[],
  previousFocus: string[] = [],
): Promise<{
  intent: CoachIntent;
  packet: Record<string, unknown>;
  focus_match_ids: string[];
}> {
  const [context, all] = await Promise.all([
    repo.context(),
    repo.listMatches(),
  ]);
  const intent = coachIntent(question);
  const role = trainingRole(context);
  const roleMatches = all.filter((m) => m.role === role);
  const activeGoals =
    context?.active_goals.filter(
      (g) => g.status === "active" && (!g.role || g.role === role),
    ) ?? [];
  const selectedGoals = activeGoals.filter((g) =>
    thread.goal_ids.includes(g.id),
  );
  const goals = selectedGoals.length ? selectedGoals : activeGoals;
  const explicitIds = question.match(/\b[A-Z0-9]+_\d+\b/g) ?? [];
  const latest = /ultima partida|mas reciente|acabo de jugar/.test(
    normalized(question),
  );
  const previousText =
    messages
      .filter((m) => m.role === "assistant" && m.status === "completed")
      .at(-1)?.content ?? "";
  const mentioned = [
    ...new Set(previousText.match(/\b[A-Z0-9]+_\d+\b/g) ?? []),
  ];
  const focus = explicitIds.length
    ? explicitIds
    : latest
      ? roleMatches.slice(0, 1).map((m) => m.match_id)
      : thread.match_ids.length
        ? thread.match_ids
        : previousFocus.length
          ? previousFocus
          : mentioned.length
            ? mentioned.slice(0, 1)
            : intent === "match"
              ? roleMatches.slice(0, 1).map((m) => m.match_id)
              : [];
  const matchesById = new Map(all.map((m) => [m.match_id, m]));
  const selected = [...new Set(focus)].flatMap((id) => {
    const match = matchesById.get(id);
    return match ? [match] : [];
  });
  const packet: Record<string, unknown> = {
    profile: compactProfile(context),
    active_goals: goals.map(compactGoal),
    selected_goal_ids: selectedGoals.map((g) => g.id),
  };
  if (intent === "general")
    return {
      intent,
      packet: { profile: compactProfile(context) },
      focus_match_ids: [],
    };
  packet.available = {
    matches_in_training_role: roleMatches.length,
    latest_match_id: roleMatches[0]?.match_id ?? null,
    focus_match_ids: selected.map((m) => m.match_id),
  };
  if (selected.length) packet.match_briefs = selected.map(compactMatch);
  if (selected.length === 1 && intent === "match")
    packet.match_evidence = await coachingEvidence(repo, selected[0].match_id);
  const isTraining = intent === "training" || intent === "progress";
  const notes =
    isTraining || (selected.length > 0 && !packet.match_evidence)
      ? await repo.listAnnotations()
      : [];
  if (selected.length && !packet.match_evidence)
    packet.annotations = notes.filter(
      (n) =>
        focus.includes(n.match_id) &&
        (!n.goal_id ||
          !selectedGoals.length ||
          selectedGoals.some((g) => g.id === n.goal_id)),
    );
  if (isTraining) {
    packet.evolution_reviews = await evolutionReviews(goals, all, notes, role);
    packet.goal_progress = goals.map((g) => ({
      goal_id: g.id,
      ...practiceEvidence(
        g,
        all.filter((m) => m.role === role),
        notes,
      ),
    }));
    if (!selectedGoals.length) {
      packet.hypotheses = context?.hypotheses.slice(-3) ?? [];
      packet.recent_feedback = context?.player_feedback.slice(-3) ?? [];
    }
    packet.goal_metrics = goalMetricReadings(goals, all, role);
    if (intent === "training") packet.training_options = trainingOptions();
    if (intent === "progress" && !selected.length) {
      const current = roleMatches
        .filter((m) => m.data_quality.eligible_for_coaching)
        .slice(0, 5);
      packet.comparison = scopedComparison(roleMatches, current);
    }
  }
  packet.citations = citationCatalog([
    ...selected.map((m) => matchReferences(m)[0]),
    ...goals.map(goalReference),
  ]);
  return { intent, packet, focus_match_ids: selected.map((m) => m.match_id) };
}
