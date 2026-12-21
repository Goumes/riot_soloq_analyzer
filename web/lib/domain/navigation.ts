export const SECTIONS = [
  "home",
  "plan",
  "matches",
  "evolution",
  "coach",
  "data",
] as const;
export type Section = (typeof SECTIONS)[number];
export const MATCH_TABS = [
  "summary",
  "timeline",
  "review",
  "replay",
  "raw",
] as const;
export type MatchTab = (typeof MATCH_TABS)[number];
export interface MatchOpenOptions {
  tab?: MatchTab;
  goalId?: string;
  time?: number;
  review?: string;
}
export interface AppLocation {
  section: Section;
  matchId: string | null;
  options: MatchOpenOptions;
}
export function readAppLocation(hash: string): AppLocation {
  const [section, query = ""] = hash.replace(/^#/, "").split("?", 2);
  const params = new URLSearchParams(query);
  const matchId = params.get("match");
  const tab = params.get("tab");
  const goalId = params.get("goal");
  const review = params.get("review");
  const time = params.get("at");
  return {
    section: SECTIONS.includes(section as Section)
      ? (section as Section)
      : "home",
    matchId: matchId && /^[A-Z0-9]+_\d+$/.test(matchId) ? matchId : null,
    options: {
      ...(review && review.length <= 150 ? { review } : {}),
      ...(MATCH_TABS.includes(tab as MatchTab) ? { tab: tab as MatchTab } : {}),
      ...(goalId && goalId.length <= 150 ? { goalId } : {}),
      ...(time &&
      Number.isFinite(Number(time)) &&
      Number(time) >= 0 &&
      Number(time) <= 86400
        ? { time: Number(time) }
        : {}),
    },
  };
}
export function appHash(
  section: Section,
  matchId?: string,
  options: MatchOpenOptions = {},
) {
  const query = new URLSearchParams();
  if (matchId) {
    query.set("match", matchId);
    if (options.review) query.set("review", options.review);
    if (options.tab) query.set("tab", options.tab);
    if (options.goalId) query.set("goal", options.goalId);
    if (options.time !== undefined) query.set("at", String(options.time));
  }
  return `#${section}${query.size ? `?${query}` : ""}`;
}
