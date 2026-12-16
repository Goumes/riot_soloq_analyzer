import { z } from "zod";
import { COACHING_QUEUE_ID } from "./analytics.ts";
import { PLATFORMS } from "./importer.ts";
import { isPlatformMatchId } from "./riot-match-id.ts";

const platform = z.string().refine((value) => Object.hasOwn(PLATFORMS, value));
const puuid = z.string().regex(/^[A-Za-z0-9_-]{1,256}$/);
const riotComponent = z.string().trim().min(1).max(64).refine(
  (value) => value !== "." && value !== ".." && !/[/\\#\p{Cc}]/u.test(value),
);

export const riotSyncOperation = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("account"), platform, name: riotComponent, tag: riotComponent }),
  z.strictObject({ kind: z.literal("rank"), platform, puuid }),
  z.strictObject({
    kind: z.literal("history"), platform, puuid,
    start: z.number().int().min(0).max(999),
    count: z.number().int().min(1).max(100),
  }),
  z.strictObject({
    kind: z.enum(["match", "timeline"]), platform, puuid,
    matchId: z.string().max(64),
  }),
]).refine((op) => !("matchId" in op) || isPlatformMatchId(op.matchId, op.platform));

export type RiotSyncOperation = z.infer<typeof riotSyncOperation>;

export function riotSyncRoute(op: RiotSyncOperation) {
  const region = PLATFORMS[op.platform];
  switch (op.kind) {
    case "account":
      return {
        host: region === "sea" ? "asia" : region,
        region: region === "sea" ? "asia" : region,
        path: `/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(op.name)}/${encodeURIComponent(op.tag)}`,
      };
    case "rank":
      return { host: op.platform, region, path: `/lol/league/v4/entries/by-puuid/${encodeURIComponent(op.puuid)}` };
    case "history":
      return {
        host: region, region,
        path: `/lol/match/v5/matches/by-puuid/${encodeURIComponent(op.puuid)}/ids?queue=${COACHING_QUEUE_ID}&start=${op.start}&count=${op.count}`,
      };
    case "match":
    case "timeline":
      return {
        host: region, region,
        path: `/lol/match/v5/matches/${encodeURIComponent(op.matchId)}${op.kind === "timeline" ? "/timeline" : ""}`,
      };
  }
}
