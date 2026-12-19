import { isCoachingMatch } from "./analytics.ts";
import { reviewEventEvidence } from "./event-evidence.ts";
import {
  agreementSchema,
  type Agreement,
  type Rule,
} from "./training-agreement.ts";
import { metricValue, trainingMetric } from "./training-metrics.ts";
import type { MatchDetail, MatchSummary, TimelineEvent } from "./types.ts";

type Events = Extract<Rule, { source: "events" }>;
type Observation = {
  numerator: number;
  denominator: number;
  references: string[];
  evidence: string[];
};
type Missing = { reason: string };
function lacksAttribution(
  e: TimelineEvent,
  filter: Events["reference"],
  team: number,
) {
  if (e.type !== filter.type) return false;
  if (filter.monster && e.monster_type && e.monster_type !== filter.monster)
    return false;
  if (e.type === "CHAMPION_KILL" && e.killer_participant_id === 0) return false;
  if (e.killer_team_id !== 100 && e.killer_team_id !== 200) return true;
  if (e.killer_team_id !== (filter.team === "ally" ? team : 300 - team))
    return false;
  return filter.type === "CHAMPION_KILL"
    ? e.victim_team_id !== 300 - e.killer_team_id
    : !!filter.monster && !e.monster_type;
}
function matchesEvent(
  e: TimelineEvent,
  filter: Events["reference"],
  team: number,
) {
  const own = filter.team === "ally" ? team : 300 - team;
  return (
    e.type === filter.type &&
    !(e.type === "CHAMPION_KILL" && e.killer_participant_id === 0) &&
    e.killer_team_id === own &&
    (filter.type === "CHAMPION_KILL"
      ? e.victim_team_id === 300 - own
      : !filter.monster || e.monster_type === filter.monster)
  );
}

function events(match: MatchDetail, rule: Events): Observation | Missing {
  if (!match.timeline || !match.timeline_available)
    return { reason: "Falta la cronología." };
  if (
    match.timeline_valid_for_events === false ||
    ![100, 200].includes(match.team_id)
  )
    return { reason: "Cronología sin verificar." };
  const unique = new Map<string, TimelineEvent>();
  for (const e of match.timeline.events) {
    if (
      !e.event_id ||
      !Number.isFinite(e.timestamp_seconds) ||
      e.timestamp_seconds < 0 ||
      e.timestamp_seconds > match.game_duration_seconds + 1
    )
      return { reason: "Evento sin identidad o fuera de la partida." };
    const prior = unique.get(e.event_id);
    if (prior && JSON.stringify(prior) !== JSON.stringify(e))
      return { reason: "Eventos contradictorios." };
    unique.set(e.event_id, e);
  }
  const rows = [...unique.values()];
  const checked = reviewEventEvidence({
    ...match,
    timeline: { ...match.timeline, events: rows },
  });
  if (!checked.timeline)
    return { reason: "Cronología incompleta o incompatible con el marcador." };
  const window = rule.exists;
  if (rows.some((e) => lacksAttribution(e, rule.reference, match.team_id)))
    return { reason: "Falta identificar el evento de referencia." };
  const references = rows.filter((e) =>
    matchesEvent(e, rule.reference, match.team_id),
  );
  const evidence = new Set<string>();
  let numerator = 0;
  const candidates = window
    ? rows.filter((e) => matchesEvent(e, window.event, match.team_id))
    : [];
  for (const ref of references) {
    if (!window) {
      numerator++;
      continue;
    }
    const within = (e: TimelineEvent) => {
      const offset = e.timestamp_seconds - ref.timestamp_seconds;
      return (
        e.event_id !== ref.event_id &&
        (window.includeFrom ? offset >= window.from : offset > window.from) &&
        (window.includeThrough
          ? offset <= window.through
          : offset < window.through)
      );
    };
    const witness = candidates.find(within);
    if (
      !witness &&
      rows.some(
        (e) => within(e) && lacksAttribution(e, window.event, match.team_id),
      )
    )
      return { reason: "Falta identificar un evento del intervalo." };
    if (witness) {
      numerator++;
      evidence.add(witness.event_id);
    }
  }
  return {
    numerator,
    denominator: rule.aggregate === "count" ? 1 : references.length,
    references: references.map((e) => e.event_id),
    evidence: [...evidence],
  };
}

function observe(match: MatchSummary, rule: Rule): Observation | Missing {
  if (rule.source === "events") return events(match as MatchDetail, rule);
  const metric = trainingMetric(rule.metric)!;
  if (metric.checkpoint) {
    if (match.game_duration_seconds < metric.checkpoint * 60)
      return { reason: "La partida terminó antes del minuto acordado." };
    const offset = match.checkpoint_deltas[metric.checkpoint]?.offset_seconds;
    if (typeof offset === "number" && Math.abs(offset) > 15)
      return { reason: "Muestra fuera de la tolerancia de 15 segundos." };
  }
  const value = metricValue(match, metric);
  if (value === null)
    return { reason: "Falta un valor verificable para " + metric.label + "." };
  const c = rule.condition;
  const numerator = c
    ? Number(
        {
          lt: value < c.value,
          lte: value <= c.value,
          eq: value === c.value,
          gte: value >= c.value,
          gt: value > c.value,
        }[c.operator],
      )
    : value;
  const weight =
    metric.numerator && rule.aggregate === "mean"
      ? match.game_duration_seconds - metric.phaseStart!
      : 1;
  return {
    numerator: numerator * weight,
    denominator: weight,
    references: [],
    evidence: [],
  };
}

function result(rule: Rule, n: number, d: number) {
  if (!d) return null;
  if (rule.aggregate === "count") return n;
  return (n / d) * (rule.aggregate === "proportion" ? 100 : 1);
}

export function trainingPopulation(
  agreement: Agreement,
  matches: MatchSummary[],
) {
  const { effective, terms } = agreementSchema.parse(agreement);
  const { population: p, measure } = terms;
  const rows = [...new Map(matches.map((m) => [m.match_id, m])).values()]
    .filter(
      (m) =>
        isCoachingMatch(m) &&
        m.queue_id === p.queue &&
        (!p.role || m.role === p.role) &&
        (!p.champion || m.champion === p.champion) &&
        (!p.patch || m.patch === p.patch),
    )
    .sort(
      (a, b) =>
        a.game_start_timestamp - b.game_start_timestamp ||
        a.match_id.localeCompare(b.match_id),
    );
  const baseline = measure?.windowGames
    ? rows
        .filter((m) => m.game_start_timestamp <= effective)
        .slice(-measure.windowGames)
    : [];
  return {
    baseline,
    practice: rows.filter((m) => m.game_start_timestamp > effective),
  };
}

export function personalReading(agreement: Agreement, matches: MatchSummary[]) {
  const { id, terms } = agreement;
  const { measure } = terms;
  const { baseline, practice: rows } = trainingPopulation(agreement, matches);
  function read(m: MatchSummary) {
    const origin = {
      matchId: m.match_id,
      started: m.game_start_timestamp,
      duration: m.game_duration_seconds,
      champion: m.champion,
      patch: m.patch,
      source: m.evidence_version ?? null,
      agreementId: id,
    };
    if (!measure)
      return { ...origin, state: "qualitative" as const, value: null };
    const obs = observe(m, measure.rule);
    if ("reason" in obs)
      return { ...origin, ...obs, state: "missing" as const, value: null };

    return {
      ...origin,
      ...obs,
      state: obs.denominator
        ? ("observed" as const)
        : ("no-opportunity" as const),
      value: result(measure.rule, obs.numerator, obs.denominator),
    };
  }
  const observations = rows.map(read);
  let numerator = 0,
    denominator = 0,
    covered = 0;
  for (const o of observations) {
    if (o.state === "observed" || o.state === "no-opportunity") {
      covered++;
      numerator += o.numerator;
      denominator += o.denominator;
    }
  }
  return {
    baseline: baseline.map(read),
    agreementId: id,
    question: terms.question,
    observations,
    total: rows.length,
    summary: measure
      ? {
          numerator,
          denominator,
          covered,
          value: result(measure.rule, numerator, denominator),
          unit: measure.unit,
        }
      : null,
  };
}
