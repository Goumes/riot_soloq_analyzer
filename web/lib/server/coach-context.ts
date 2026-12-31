import {
  coachPersonalReports,
  closedComparisons,
} from "./personal-training.ts";
import { postKillWindows } from "../domain/post-kill.ts";
import { outcomeReadings } from "../domain/training-outcomes.ts";
import { trainingPopulation } from "../domain/training-reading.ts";
import type {
  ChatMessage,
  ChatThread,
  ChatMessageInput,
} from "../domain/chat.ts";
import type {
  Annotation,
  CoachingContext,
  Goal,
  MatchDetail,
  MatchSummary,
} from "../domain/types.ts";
import { trainingRole } from "../domain/profiles.ts";
import { isCoachingMatch } from "../domain/analytics.ts";
import {
  currentReviewDefinition,
  evolutionSourceVersion,
  reviewDefinition,
  trainingMoments,
} from "../domain/training-review.ts";
import {
  DEFAULT_EVOLUTION_FILTERS,
  evolutionModel,
  metricComparison,
  practiceEvidence,
} from "../domain/evolution.ts";
import {
  evolutionBlockDates,
  evolutionSelectionMatches,
  prepareEvolutionScope,
  sameEvolutionScope,
  type EvolutionScope,
} from "../domain/evolution-scope.ts";
import {
  summaryMetricReader,
  trainingMetric,
  TRAINING_METRICS,
  TRAINING_SKILLS,
} from "../domain/training-metrics.ts";
import {
  rankLabel,
  rankTrajectory,
  RANK_QUEUES,
  type RankPoint,
  type RankQueue,
} from "../domain/rank.ts";
import type { Repository } from "./repository.ts";
import { HttpError } from "./http.ts";
import {
  coachMatchSummary,
  coachPacket,
  referencedIds,
  scopedComparison,
} from "./coach.ts";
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
    /ultimas? (?:\d+ |cinco )?partidas/.test(q) &&
    /entren|mejorar|practic/.test(q)
  )
    return "training";
  if (
    /ultima partida|esta partida|esa partida|analic.*partida|analiz.*partida|\b[a-z0-9]+_\d+\b|reflexion|anotaci|he anadido.*nota/.test(
      q,
    )
  )
    return "match";
  if (/evoluci|progres|he mejorado|compar|tendencia|historico/.test(q))
    return "progress";
  if (
    /objetiv|entren|\bplan\b|ejercici|practicar|mis partidas|me pasa a menudo/.test(
      q,
    )
  )
    return "training";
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
  return fields(coachMatchSummary(match), [
    "match_id",
    "evidence_version",
    "participant_id",
    "game_start_timestamp",
    "game_end_timestamp",
    "queue_id",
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
  return fields(
    { ...match, cs_per_min: summaryMetricReader("cs_per_min")(match) },
    [
      "match_id",
      "evidence_version",
      "game_start_timestamp",
      "queue_id",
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
    ],
  );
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
    "agreement",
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
    metrics: TRAINING_METRICS.map(({ id, label, unit }) => ({
      id,
      label,
      unit,
    })),
    personal: {
      queue: 420,
      metric: ["mean", "count", "proportion"],
      comparison: ["lt", "lte", "eq", "gte", "gt"],
      events: ["CHAMPION_KILL", "ELITE_MONSTER_KILL"],
      teams: ["ally", "enemy"],
      monsters: ["DRAGON", "BARON_NASHOR", "RIFTHERALD", "HORDE"],
      interval:
        "Segundos relativos con extremos explícitos. Una vez por referencia.",
      units:
        "Media en la unidad original, proporción en %, conteo en partidas o eventos.",
      instruction:
        "Usa terms, con pregunta o medida o ambas. Acuerda con el jugador el criterio y cuándo revisar. Omite plazos no acordados. Pide ejemplos solo si responden a su pregunta.",
    },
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
        practiceEvidence(goal, goal.agreement ? matches : relevant, notes)
          .match_ids,
      );
      return {
        goal_id: goal.id,
        source_version: version,
        definition: currentReviewDefinition(goal),
        player_reflections: notes
          .filter(
            (n) =>
              n.goal_id === goal.id &&
              practice.has(n.match_id) &&
              (!n.practice || n.practice.agreementId === goal.agreement?.id),
          )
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
  return goals
    .filter((g) => !g.agreement)
    .map((goal) => {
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
            const {
              current,
              previous,
              currentMatches,
              previousMatches,
              delta,
              enough,
              mixed,
              reason,
            } = metricComparison(
              comparable,
              metric,
              DEFAULT_EVOLUTION_FILTERS.size,
              DEFAULT_EVOLUTION_FILTERS.mode,
              goal.after_game_start_timestamp ?? null,
            );
            return {
              id,
              label: metric.label,
              unit: metric.unit,
              current: {
                ...current,
                total_matches: currentMatches.length,
                eligible_match_ids: currentMatches.map(
                  (match) => match.match_id,
                ),
              },
              previous: {
                ...previous,
                total_matches: previousMatches.length,
                eligible_match_ids: previousMatches.map(
                  (match) => match.match_id,
                ),
              },
              scope: {
                matches_per_block: DEFAULT_EVOLUTION_FILTERS.size,
                aggregation: metric.numerator
                  ? "time_weighted_rate"
                  : DEFAULT_EVOLUTION_FILTERS.mode,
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

export async function loadCoachPlayerHistory(repo: Repository) {
  const [context, matches] = await Promise.all([
    repo.context(),
    repo.listMatches(),
  ]);
  return { context, matches };
}
type CoachPlayerHistory = Awaited<ReturnType<typeof loadCoachPlayerHistory>>;

const patternSources = {
  fights: ["advantage_followups", "objective_events"],
  deaths: ["player_deaths"],
  late_deaths: ["late_player_deaths"],
  objectives: ["objective_events"],
};

export async function coachingPatternExamples(
  repo: Repository,
  selection: ChatThread["match_ids"],
  pattern: keyof typeof patternSources,
  limit: number,
  history?: CoachPlayerHistory,
) {
  const { matches, context } = history ?? (await loadCoachPlayerHistory(repo));
  const role = trainingRole(context);
  const recent = matches
    .filter(
      (match) =>
        match.role === role &&
        isCoachingMatch(match) &&
        (!selection.length || selection.includes(match.match_id)),
    )
    .slice(0, limit);
  const examples = await Promise.all(
    recent.map(async (match) => {
      const detail = await repo
        .match(match.match_id, { includeEvidenceVersion: true })
        .catch(() => null);
      const moments = detail
        ? trainingMoments(detail, patternSources[pattern])
        : [];
      const ids = new Set([
        match.match_id,
        ...moments.map((m) => m.reference_id),
      ]);
      return {
        post_kill:
          detail &&
          detail.match_id === match.match_id &&
          detail.evidence_version === match.evidence_version &&
          pattern !== "objectives"
            ? postKillWindows(detail)
            : null,
        match: matchIndex(match),
        reliable_timeline: Boolean(
          detail?.timeline?.data_quality.valid_for_event_metrics,
        ),
        timeline_evidence_version: detail?.evidence_version,
        moments,
        citations: citationCatalog(
          matchReferences(match, detail ?? undefined).filter((ref) =>
            ids.has(ref.id),
          ),
        ),
      };
    }),
  );
  return {
    pattern,
    role,
    examples,
    sample_size: examples.length,
    post_kill_coverage: examples.filter((e) => e.post_kill).length,
    usable_timelines: examples.filter((example) => example.reliable_timeline)
      .length,
    limitation:
      "Muestra reciente. Cada momento es un candidato para revisar, no una causa. Un resultado vacío no verifica la ausencia de ese comportamiento.",
  };
}

function asksAboutRank(question: string) {
  return /\b(?:lp|elo|mmr|rank|ranking)\b|\bpuntos de liga\b|\b(?:rango actual|rango competitivo|rango en (?:solo|flex)|rango (?:tengo|soy)|(?:mi rango|(?:subir|bajar|cambio) de rango)(?! de (?:ataque|vision)))\b/.test(
    normalized(question),
  );
}

function compactRankPoint(point: RankPoint | null) {
  return (
    point && {
      observed_at: new Date(point.at).toISOString(),
      source: point.source,
      status: point.status,
      position: point.position && rankLabel(point.position),
      lp: point.position?.leaguePoints ?? null,
    }
  );
}

async function observedRankContext(repo: Repository, platform?: string) {
  const history = await repo.rankHistory();
  const now = Date.now();
  return {
    range: "90d",
    queues: (Object.keys(RANK_QUEUES) as RankQueue[]).map((queue) => {
      const { latest, peak, points, change, total } = rankTrajectory(
        history,
        platform,
        { queue, range: "90d", season: "all" },
        now,
      );
      return {
        queue: RANK_QUEUES[queue].label,
        latest: compactRankPoint(latest),
        peak: compactRankPoint(peak),
        change,
        coverage: {
          from: points.length ? new Date(points[0].at).toISOString() : null,
          through: points.length
            ? new Date(points.at(-1)!.at).toISOString()
            : null,
          observations: points.length,
          ranked_observations: points.filter(
            (point) => point.status === "ranked",
          ).length,
          total_observations: total,
        },
      };
    }),
  };
}

function requestedEvolutionComparison(
  history: CoachPlayerHistory,
  selection: Pick<ChatThread, "match_ids" | "goal_ids">,
  scope: EvolutionScope,
) {
  const model = evolutionModel(
    { ...history, annotations: [], sessions: [] },
    scope.filters,
    scope.goal_id ?? "general",
  );
  const actual = prepareEvolutionScope(model, scope.filters);
  if (
    !actual ||
    (model.goal &&
      !reviewDefinition(model.goal).sections.some(
        (section) => section.kind === "metrics",
      )) ||
    !sameEvolutionScope(actual, scope) ||
    !evolutionSelectionMatches(scope, selection.match_ids, selection.goal_ids)
  )
    throw new HttpError(
      409,
      "La comparación adjunta ya no coincide con las partidas o el objetivo. Vuelve a Evolución para prepararla de nuevo.",
    );
  const { comparison, selected, goal } = model;
  const blocks = [
    {
      name: goal ? "línea base" : "bloque anterior",
      sample: comparison.previous,
      matches: comparison.previousMatches,
      example: comparison.examples.previous!,
    },
    {
      name: goal ? "durante el objetivo" : "bloque reciente",
      sample: comparison.current,
      matches: comparison.currentMatches,
      example: comparison.examples.current!,
    },
  ];
  return {
    goal_id: actual.goal_id,
    role: actual.role,
    filters: actual.filters,
    activation_at: goal?.after_game_start_timestamp ?? null,
    metric: {
      id: selected.id,
      label: selected.label,
      unit: selected.unit,
      definition: selected.description,
      source: selected.timeline
        ? "verified_match_timeline"
        : "stored_match_summary",
      ...(comparison.provenance && { provenance: comparison.provenance }),
      aggregation: selected.numerator
        ? "time_weighted_rate"
        : scope.filters.mode,
    },
    blocks: blocks.map(({ name, sample, matches, example }) => ({
      name,
      value: sample.value,
      sample_size: sample.n,
      total_matches: matches.length,
      dates: evolutionBlockDates(matches),
      measured_match_ids: sample.matchIds,
      eligible_match_ids: matches.map((match) => match.match_id),
      exposure_minutes: sample.exposureMinutes,
      example: { match_id: example.match.match_id, value: example.value },
    })),
    delta: comparison.delta,
    enough: comparison.enough,
    limitation: comparison.reason,
    ...(comparison.uncertainty && { uncertainty: comparison.uncertainty }),
  };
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
  knownDetail?: MatchDetail,
) {
  if (
    options.event_id ||
    options.at_seconds !== undefined ||
    options.offset !== undefined
  ) {
    const detail =
      knownDetail ??
      (await repo.match(matchId, { includeEvidenceVersion: true }));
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
      match: compactMatch(detail),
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
    match: compactMatch(packet.match_briefs[0]),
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

export async function trainingContext(
  repo: Repository,
  goalIds?: string[],
  history?: CoachPlayerHistory,
) {
  const [{ context, matches: all }, notes] = await Promise.all([
    history ?? loadCoachPlayerHistory(repo),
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
        g.agreement ? all : all.filter((m) => m.role === role),
        notes,
      ),
    })),
    training_options: trainingOptions(),
    evolution_reviews: await evolutionReviews(goals, all, notes, role),
    ...(await coachPersonalReports(repo, goals, all)),
    training_outcomes: outcomeReadings(goals, all, role),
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
  options: {
    trainingTurn?: ChatMessageInput["training_turn"];
    evolutionScope?: EvolutionScope;
    history?: CoachPlayerHistory;
  } = {},
): Promise<{
  intent: CoachIntent;
  packet: Record<string, unknown>;
  focus_match_ids: string[];
}> {
  const history = options.history ?? (await loadCoachPlayerHistory(repo));
  const { context, matches: all } = history;
  const evolutionScope = options.evolutionScope;
  const comparison =
    evolutionScope &&
    requestedEvolutionComparison(history, thread, evolutionScope);
  const turn = options.trainingTurn;
  const intent = turn
    ? "training"
    : comparison
      ? "progress"
      : coachIntent(question);
  const role = trainingRole(context);
  const roleMatches = all.filter((m) => m.role === role && isCoachingMatch(m));
  const activeGoals =
    context?.active_goals.filter(
      (g) => g.status === "active" && (!g.role || g.role === role),
    ) ?? [];
  const selectedGoals = activeGoals.filter((g) =>
    thread.goal_ids.includes(g.id),
  );
  const goals = evolutionScope
    ? selectedGoals
    : selectedGoals.length
      ? selectedGoals
      : activeGoals;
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
  const inferredFocus = explicitIds.length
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
  const focus = turn
    ? thread.match_ids
    : (evolutionScope?.example_ids ?? inferredFocus);
  const matchesById = new Map(all.map((m) => [m.match_id, m]));
  const selected = [...new Set(focus)].flatMap((id) => {
    const match = matchesById.get(id);
    return match ? [match] : [];
  });
  if (turn) {
    const a = selectedGoals[0]?.agreement;
    const eligible = new Set(
      a ? trainingPopulation(a, selected).practice.map((m) => m.match_id) : [],
    );
    if (
      evolutionScope ||
      (turn.mode === "discover"
        ? turn.agreementId || focus.length || thread.goal_ids.length
        : !a ||
          thread.goal_ids.length !== 1 ||
          turn.agreementId !== a.id ||
          (turn.mode === "prepare" ? focus.length > 0 : !focus.length) ||
          eligible.size !== focus.length ||
          (turn.mode === "brief" && focus.length !== 1))
    )
      throw new HttpError(
        409,
        "Revisa el ejercicio y la selección antes de consultar.",
      );
  }
  const packet: Record<string, unknown> = {
    ...(turn ? { training_turn: turn } : {}),
    profile: compactProfile(context),
    active_goals: goals.map(compactGoal),
    selected_goal_ids: selectedGoals.map((g) => g.id),
  };
  const rankHistory = asksAboutRank(question)
    ? await observedRankContext(repo, context?.player.platform)
    : undefined;
  if (intent === "general")
    return {
      intent,
      packet: {
        profile: compactProfile(context),
        ...(rankHistory ? { rank_history: rankHistory } : {}),
      },
      focus_match_ids: [],
    };
  if (rankHistory) packet.rank_history = rankHistory;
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
          (!comparison && !selectedGoals.length) ||
          selectedGoals.some((g) => g.id === n.goal_id)),
    );
  if (isTraining) {
    if (turn?.mode === "session")
      packet.closed_comparisons = await closedComparisons(
        repo,
        context?.active_goals ?? [],
        selected,
        notes,
      );
    if (turn && turn.mode !== "discover") {
      Object.assign(packet, await coachPersonalReports(repo, goals, selected));
      packet.last_decision = goals[0].personal_history?.decisions.at(-1);
      packet.training_options = trainingOptions();
      packet.citations = citationCatalog([
        ...selected.map((m) => matchReferences(m)[0]),
        ...goals.map(goalReference),
      ]);
      return { intent, packet, focus_match_ids: focus };
    }
    Object.assign(packet, await coachPersonalReports(repo, goals, all));
    packet.training_outcomes = outcomeReadings(goals, all, role);
    packet.evolution_reviews = await evolutionReviews(goals, all, notes, role);
    packet.goal_progress = goals.map((g) => ({
      goal_id: g.id,
      ...practiceEvidence(
        g,
        g.agreement ? all : all.filter((m) => m.role === role),
        notes,
      ),
    }));
    if (!selectedGoals.length && !comparison) {
      packet.hypotheses = context?.hypotheses.slice(-3) ?? [];
      packet.recent_feedback = context?.player_feedback.slice(-3) ?? [];
    }
    if (comparison) packet.evolution_comparison = comparison;
    else packet.goal_metrics = goalMetricReadings(goals, all, role);
    if (intent === "training") packet.training_options = trainingOptions();
    if (
      intent === "progress" &&
      !selected.length &&
      !goals.some((g) => g.agreement)
    ) {
      const current = roleMatches.slice(0, DEFAULT_EVOLUTION_FILTERS.size);
      packet.comparison = scopedComparison(roleMatches, current);
    }
  }
  packet.citations = citationCatalog([
    ...selected.map((m) => matchReferences(m)[0]),
    ...goals.map(goalReference),
  ]);
  return { intent, packet, focus_match_ids: selected.map((m) => m.match_id) };
}
