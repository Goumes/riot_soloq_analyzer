import type { MatchSummary } from "./types.ts";

const catalog = {
  cs_per_min: { source: "scoreboard", definition: "cs-per-minute-v1" },
  deaths_after_14: { source: "timeline", definition: "deaths-after-14-v1" },
} as const;

export type VersionedMetric = keyof typeof catalog;
export type MetricProvenance = {
  source: "scoreboard" | "timeline";
  definition: string;
  normalization: string | null;
};

export type MetricProvenanceSummary = Omit<MetricProvenance, "normalization"> & {
  normalization: string[];
  unknown: number;
};

function normalizationVersion(match: MatchSummary, metric: VersionedMetric) {
  const retainedTimeline = metric === "deaths_after_14" && match.timeline_provenance;
  const source = retainedTimeline || match.normalization_provenance;
  if (!source || typeof source !== "object" || !("implementation" in source))
    return null;
  if (source.implementation !== "typescript_python_schema_v3_port")
    return null;
  const version = "extractor_version" in source
    ? source.extractor_version
    : retainedTimeline ? null : match.extractor_version;
  if (typeof version === "string" && /^web-\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(version))
    return version;
  return "schema_version" in source && source.schema_version === 3
    ? "typescript-schema-v3"
    : null;
}

export function versionedMetric(id: string): VersionedMetric | null {
  return id === "cs_per_min" || id === "deaths_after_14" ? id : null;
}

export function metricProvenance(
  match: MatchSummary,
  id: VersionedMetric,
): MetricProvenance {
  return { ...catalog[id], normalization: normalizationVersion(match, id) };
}

export function summarizeMetricProvenance(
  matches: MatchSummary[],
  id: string,
): MetricProvenanceSummary | null {
  const metric = versionedMetric(id);
  if (!metric) return null;
  const normalization = new Set<string>();
  let unknown = 0;
  for (const match of matches) {
    const version = normalizationVersion(match, metric);
    if (version) normalization.add(version);
    else unknown++;
  }
  return { ...catalog[metric], normalization: [...normalization].sort(), unknown };
}

/** Canonical inputs of the metric, independent from the full match payload. */
export function metricSourceKey(match: MatchSummary, id: VersionedMetric) {
  const { definition, normalization } = metricProvenance(match, id);
  const finite = (value: unknown) =>
    typeof value === "number" && Number.isFinite(value) ? value : null;
  const input = id === "cs_per_min"
    ? [finite(match.metrics.cs_per_min ?? match.cs_per_min)]
    : [
        Boolean(match.timeline_available),
        typeof match.timeline_valid_for_events === "boolean"
          ? match.timeline_valid_for_events
          : null,
        finite(match.metrics.deaths_after_14),
        finite(match.game_duration_seconds),
        finite(match.deaths),
      ];
  return JSON.stringify([definition, normalization, ...input]);
}

const maxEntries = 4096;
const cache = new Map<string, number | null>();
const failed = new Set<string>();
const counters = {
  resolved: 0,
  reused: 0,
  computed: 0,
  covered: 0,
  missing: 0,
  failed: 0,
  retries: 0,
  invalidatedReferences: 0,
};

export function cachedMetricValue(
  match: MatchSummary,
  id: VersionedMetric,
  compute: () => number | null,
) {
  const key = metricSourceKey(match, id);
  counters.resolved++;
  let value = cache.get(key);
  if (value !== undefined) {
    counters.reused++;
  } else {
    counters.computed++;
    if (failed.delete(key)) counters.retries++;
    try {
      value = compute();
    } catch (error) {
      counters.failed++;
      if (failed.size >= maxEntries) failed.delete(failed.values().next().value!);
      failed.add(key);
      throw error;
    }
    if (cache.size >= maxEntries) cache.delete(cache.keys().next().value!);
    cache.set(key, value);
  }
  if (value === null) counters.missing++;
  else counters.covered++;
  return value;
}

export function noteInvalidatedMetricReference() {
  counters.invalidatedReferences++;
}

export function analysisProvenanceCounters() {
  return { ...counters };
}
