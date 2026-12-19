import { trainingMetric } from "./training-metrics.ts";
import type { Agreement } from "./training-agreement.ts";
import type { personalReading } from "./training-reading.ts";

type Reading = ReturnType<typeof personalReading>;
const gap = 4 * 3600 * 1000;
export function personalComparison(agreement: Agreement, reading: Reading) {
  const m = agreement.terms.measure;
  if (!m || !m.windowGames) return null;
  const size = m.windowGames;
  const metric =
    m.rule.source === "metric" ? trainingMetric(m.rule.metric) : undefined;
  const blocks = [
    reading.baseline,
    reading.observations.slice(0, size),
    reading.observations.slice(size, 2 * size),
  ].map((rows, index) => {
    const valid = rows.filter((o) => o.state === "observed");
    let session = 0;
    const contributing = new Set<number>();
    rows.forEach((o, i) => {
      if (i && o.started - rows[i - 1].started >= gap) session++;
      if (o.state === "observed") contributing.add(session);
    });
    const sessions = contributing.size;
    let total = 0,
      base = 0;
    for (const o of rows) {
      if (o.state !== "observed") continue;
      total += o.numerator;
      base += o.denominator;
    }
    const value = !base
      ? null
      : m.rule.aggregate === "count"
        ? total
        : (total / base) * (m.rule.aggregate === "proportion" ? 100 : 1);
    const exposure = metric?.numerator
      ? valid.reduce((sum, o) => sum + o.duration - metric.phaseStart!, 0)
      : null;
    const eligible =
      rows.length === size &&
      (m.rule.aggregate !== "count" || valid.length === size) &&
      valid.length >= Math.max(5, Math.ceil(size * 0.8), m.minimumGames) &&
      (exposure === null || exposure >= 600) &&
      value !== null;
    const delta =
      !eligible || value === null || !index ? null : value - m.reference;
    const reached =
      delta === null || value === null
        ? null
        : m.target.direction === "range"
          ? value >= m.target.min && value <= m.target.max
          : (m.target.direction === "up" ? 1 : -1) * (value - m.reference) >=
            m.target.threshold;
    return {
      sessions,
      eligible,
      exposure,
      champions: [...new Set(rows.map((o) => o.champion))].sort(),
      patches: [...new Set(rows.map((o) => o.patch))].sort(),
      first: rows[0]?.started,
      last: rows.at(-1)?.started,
      valid: valid.length,
      games: rows.length,
      value,
      delta,
      reached,
      matchIds: rows.map((o) => o.matchId),
    };
  });
  const enough = blocks.every((b) => b.eligible);
  const independent =
    enough &&
    blocks.every(
      (b, i) => b.sessions >= 2 && (!i || b.first - blocks[i - 1].last! >= gap),
    );
  const later = blocks.slice(1);
  const compositionChanged = later.some(
    (b) =>
      JSON.stringify([b.champions, b.patches]) !==
      JSON.stringify([blocks[0].champions, blocks[0].patches]),
  );
  const status = !enough
    ? "insufficient"
    : !independent
      ? "dependent"
      : later.every((b) => b.reached)
        ? "repeated"
        : later.some((b) => b.reached)
          ? "mixed"
          : "below";
  return {
    blocks,
    compositionChanged,
    status,
    reference: m.reference,
    unit: m.unit,
    uncertainty:
      "Comparación descriptiva con la referencia acordada, sin intervalo validado. Los cambios de parche, campeón o sesión pueden influir. No demuestra el efecto del ejercicio.",
  } as const;
}

export function reviewSelection(
  reading: Reading,
  reviewed: readonly string[],
  omitted: readonly string[],
) {
  const dismissed = new Set([...reviewed, ...omitted]);
  return reading.observations
    .map((o) => o.matchId)
    .filter((id) => !dismissed.has(id));
}

export interface PersonalReport {
  goalId: string;
  agreement: Agreement;
  reading: Reading;
  comparison: ReturnType<typeof personalComparison>;
  partial: boolean;
}
