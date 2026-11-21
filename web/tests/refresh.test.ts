import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { normalizeMatch, parseDocument } from "../lib/domain/importer.ts";
import { RANK_SOURCE } from "../lib/domain/rank.ts";
import { normalizeRiotMatch } from "../lib/domain/riot-normalizer.ts";
import type { Player } from "../lib/domain/types.ts";
import { Repository, type StoredJob } from "../lib/server/repository.ts";
import { createRefreshService, publicJob } from "../lib/server/refresh.ts";
import { HttpError } from "../lib/server/http.ts";
import { RiotGateway, retryAfterSeconds } from "../lib/server/riot.ts";
import { MemoryR2, SQLiteD1 } from "./helpers/storage.ts";

const fixture = JSON.parse(
  readFileSync(new URL("./fixtures/riot-parity.json", import.meta.url), "utf8"),
);
const player: Player = {
  riot_id: "Synthetic#TEST",
  puuid: "player-1",
  platform: "euw1",
  regional_routing: "europe",
};
const soloRank = {
  queueType: "RANKED_SOLO_5x5",
  tier: "DIAMOND",
  rank: "II",
  leaguePoints: 50,
  wins: 8,
  losses: 4,
};
function storage(t: { after(fn: () => void): void }) {
  const db = new SQLiteD1(),
    bucket = new MemoryR2();
  t.after(() => db.close());
  return { db, bucket, repository: new Repository(db.asD1(), bucket.asR2()) };
}
const json = (
  data: unknown,
  status = 200,
  headers: Record<string, string> = {},
) => Response.json(data, { status, headers });
function raw(id: string) {
  const match = structuredClone(fixture.raw_match),
    timeline = structuredClone(fixture.raw_timeline);
  match.metadata.matchId = id;
  timeline.metadata.matchId = id;
  return { match, timeline };
}
async function known(repository: Repository, id: string, withTimeline = true) {
  const data = raw(id);
  const normalized = normalizeMatch(
    await normalizeRiotMatch(
      data.match,
      withTimeline ? data.timeline : null,
      player,
    ),
    player,
  );
  await repository.saveMatch(normalized);
}
function refreshJob(ids: string[]): StoredJob {
  const timestamp = new Date().toISOString();
  return {
    id: "job-1",
    player,
    ids,
    cursor: 0,
    total: ids.length,
    processed: 0,
    added: 0,
    skipped: 0,
    errors: [],
    remaining: ids.length,
    status: "pending",
    created_at: timestamp,
    updated_at: timestamp,
  };
}
function fetcher(
  respond: (url: URL, init?: RequestInit) => Response | Promise<Response>,
): typeof fetch {
  return (async (input: string | URL | Request, init?: RequestInit) =>
    respond(new URL(String(input)), init)) as typeof fetch;
}
function service(
  fetchRequest: typeof fetch,
  extra: { now?: () => number; readKey?: () => Promise<string> } = {},
) {
  return createRefreshService({
    synchronizeIdentity: async () => {},
    readKey: async () => "RGAPI-test-only",
    uuid: () => "job-1",
    gateway: (key, options) =>
      new RiotGateway(key, { ...options, fetcher: fetchRequest }),
    ...extra,
  });
}

test("Retry-After preserves long finite delays and HTTP dates", () => {
  const now = Date.parse("2026-10-29T12:00:00Z");
  assert.equal(retryAfterSeconds("7200", now), 7200);
  assert.equal(retryAfterSeconds("1.2", now), 2);
  assert.equal(retryAfterSeconds("Thu, 29 Oct 2026 14:00:00 GMT", now), 7200);
  assert.equal(retryAfterSeconds("Thu, 29 Oct 2026 11:00:00 GMT", now), 1);
  for (const header of [null, "", "invalid", "-1", "Infinity"])
    assert.equal(retryAfterSeconds(header, now), 5);
});

test("gateway checks its gate before every request and never sends a request during cooldown", async () => {
  let calls = 0,
    checks = 0;
  const client = new RiotGateway("private-secret", {
    fetcher: fetcher(() => {
      calls++;
      return json([]);
    }),
    beforeRequest: async () => {
      checks++;
      throw new HttpError(429, "Espera.", 7200);
    },
  });
  for (const request of [
    () => client.recent(player),
    () => client.detail(player, "EUW1_1"),
    () => client.timeline(player, "EUW1_1"),
    () => client.rank(player),
  ]) {
    await assert.rejects(
      request(),
      (error: HttpError) => error.status === 429 && error.retryAfter === 7200,
    );
  }
  assert.equal(checks, 4);
  assert.equal(calls, 0);
});

test("gateway stores Retry-After before returning 429 and checks requested match identity", async () => {
  const deadlines: number[] = [];
  const client = new RiotGateway("secret", {
    now: () => 100000,
    rateLimited: async (deadline) => {
      deadlines.push(deadline);
    },
    fetcher: fetcher(() => json({}, 429, { "Retry-After": "7200" })),
  });
  await assert.rejects(
    client.recent(player),
    (error: HttpError) => error.retryAfter === 7200,
  );
  assert.deepEqual(deadlines, [7300000]);
  const wrong = new RiotGateway("secret", {
    fetcher: fetcher(() => json({ metadata: { matchId: "EUW1_2" } })),
  });
  await assert.rejects(wrong.detail(player, "EUW1_1"), /match_id/);
  await assert.rejects(wrong.timeline(player, "EUW1_1"), /match_id/);
  const wrongRank = new RiotGateway("secret", {
    fetcher: fetcher(() => json([{ ...soloRank, puuid: "another-player" }])),
  });
  await assert.rejects(wrongRank.rank(player), /inválida para esta cuenta/);
});

test("gateway safely handles network/auth/malformed responses and validates pagination", async () => {
  for (const [status, expected] of [
    [401, 403],
    [403, 403],
    [404, 404],
    [500, 502],
  ]) {
    const client = new RiotGateway("private-token", {
      fetcher: fetcher(() => json({ error: "private-token" }, status)),
    });
    await assert.rejects(
      client.rank(player),
      (error: HttpError) =>
        error.status === expected && !error.message.includes("private-token"),
    );
  }
  const offline = new RiotGateway("secret", {
    fetcher: fetcher(() => {
      throw new Error("private-token");
    }),
  });
  await assert.rejects(
    offline.rank(player),
    (error: HttpError) =>
      error.status === 502 && !error.message.includes("private-token"),
  );
  const bad = new RiotGateway("secret", {
    fetcher: fetcher(() => new Response("invalid-json")),
  });
  await assert.rejects(bad.rank(player), /JSON/);
  for (const value of [
    { count: 101, start: 0 },
    { count: 100, start: 1000 },
    { count: 0, start: 0 },
  ])
    await assert.rejects(
      bad.recent(player, value.count, value.start),
      /página/,
    );
});

test("refresh scans beyond forty IDs to a known boundary and repairs missing ADC timelines in that page", async (t) => {
  const { repository } = storage(t);
  await repository.setMeta("player", player);
  await known(repository, "EUW1_899");
  await known(repository, "EUW1_897", false);
  const pages: number[] = [];
  const core = service(
    fetcher((url) => {
      const start = Number(url.searchParams.get("start"));
      pages.push(start);
      return json(
        start === 0
          ? Array.from({ length: 100 }, (_, index) => `EUW1_${1000 - index}`)
          : ["EUW1_900", "EUW1_899", "EUW1_898", "EUW1_897"],
      );
    }),
  );
  const job = (await core.startRefresh(repository)) as StoredJob & {
    coverage: Record<string, unknown>;
  };
  assert.deepEqual(pages, [0, 100]);
  assert.equal(job.total, 102);
  assert.ok(job.ids.includes("EUW1_900"));
  assert.ok(job.ids.includes("EUW1_897"));
  assert.ok(
    !job.ids.includes("EUW1_898"),
    "an unknown older match behind the known boundary is not new",
  );
  assert.equal(job.coverage.boundary_found, true);
  assert.equal(job.coverage.scanned, 104);
  const publicValue = publicJob(job) as unknown as Record<string, unknown>;
  assert.equal("ids" in publicValue, false);
  assert.equal("player" in publicValue, false);
  assert.deepEqual(publicValue.coverage, job.coverage);
});

test("discovery stops at 1000 IDs and explicitly records partial coverage without overlap", async (t) => {
  const { repository } = storage(t);
  await repository.setMeta("player", player);
  let requests = 0;
  const core = service(
    fetcher((url) => {
      requests++;
      const start = Number(url.searchParams.get("start"));
      return json(
        Array.from(
          { length: 100 },
          (_, index) => `EUW1_${10000 - start - index}`,
        ),
      );
    }),
  );
  const job = (await core.startRefresh(repository)) as StoredJob & {
    coverage: Record<string, unknown>;
  };
  assert.equal(requests, 10);
  assert.equal(job.total, 1000);
  assert.equal(job.coverage.limit_reached, true);
  assert.equal(job.coverage.boundary_found, false);
  assert.match(job.message!, /Cobertura parcial/);
});

test("refresh repairs saved timelines of the training role outside the latest Riot page", async (t) => {
  const { repository } = storage(t);
  await repository.setMeta("player", player);
  await known(repository, "EUW1_899");
  await known(repository, "EUW1_700", false);
  const core = service(
    fetcher(() => json(["EUW1_900", "EUW1_899", "EUW1_898"])),
  );
  const job = await core.startRefresh(repository);
  assert.deepEqual(job.ids, ["EUW1_900", "EUW1_700"]);
});

test("exhausted available history is distinguished from a 1000-row cutoff", async (t) => {
  const { repository } = storage(t);
  await repository.setMeta("player", player);
  const core = service(fetcher(() => json(["EUW1_10", "EUW1_9"])));
  const job = (await core.startRefresh(repository)) as StoredJob & {
    coverage: Record<string, unknown>;
  };
  assert.equal(job.coverage.exhausted, true);
  assert.equal(job.coverage.limit_reached, false);
  assert.match(job.message!, /sin encontrar solapamiento/);
});

test("missing and expired keys release the acquired lease while retaining pending progress", async (t) => {
  for (const failure of ["missing", "expired"]) {
    const { repository, db } = storage(t);
    await repository.createJob(refreshJob(["EUW1_10"]));
    const core = service(
      fetcher(() => json({}, 403)),
      failure === "missing"
        ? {
            readKey: async () => {
              throw new HttpError(503, "Configura tu API key.");
            },
          }
        : {},
    );
    const job = await core.stepRefresh(repository, "job-1");
    assert.equal(job.status, "failed");
    assert.equal(job.cursor, 0);
    assert.equal(job.remaining, 1);
    assert.equal(
      db.sqlite
        .prepare("SELECT lease_until FROM refresh_jobs WHERE id=?")
        .get("job-1")!.lease_until,
      0,
    );
    assert.equal((await repository.job("job-1"))!.status, "failed");
  }
});

test("global 429 cooldown blocks other tabs and discovery without advancing the interrupted cursor", async (t) => {
  const { repository, db } = storage(t);
  await repository.createJob(refreshJob(["EUW1_10"]));
  let now = Date.now(),
    requests = 0;
  const core = service(
    fetcher(() => {
      requests++;
      return json({}, 429, { "Retry-After": "7200" });
    }),
    { now: () => now },
  );
  const first = await core.stepRefresh(repository, "job-1");
  assert.equal(first.status, "pending");
  assert.equal(first.cursor, 0);
  assert.equal(first.retry_after_seconds, 7200);
  assert.equal(await repository.meta("riot_not_before"), now + 7200000);
  now += 1000;
  const second = await core.stepRefresh(repository, "job-1");
  assert.equal(second.retry_after_seconds, 7199);
  assert.equal(second.cursor, 0);
  assert.equal(requests, 1);
  const otherTab = new Repository(db.asD1(), new MemoryR2().asR2());
  const third = await core.stepRefresh(otherTab, "job-1");
  assert.equal(third.cursor, 0);
  assert.equal(requests, 1);
  await otherTab.saveJob({ ...third, status: "failed" });
  await otherTab.setMeta("player", player);
  await assert.rejects(
    core.startRefresh(otherTab),
    (error: HttpError) => error.status === 429,
  );
  assert.equal(requests, 1);
});

test("steps import at most two matches and completion appends a dated rank observation", async (t) => {
  const { repository } = storage(t);
  await repository.createJob(refreshJob(["EUW1_10", "EUW1_11", "EUW1_12"]));
  const requests: string[] = [];
  const core = service(
    fetcher((url) => {
      requests.push(url.pathname);
      if (url.pathname.includes("/league/v4/")) return json([soloRank]);
      const id = url.pathname.split("/")[5],
        data = raw(id);
      return json(
        url.pathname.endsWith("/timeline") ? data.timeline : data.match,
      );
    }),
  );
  const first = await core.stepRefresh(repository, "job-1");
  assert.equal(first.status, "pending");
  assert.equal(first.cursor, 2);
  assert.equal(first.added, 2);
  assert.equal((await repository.listMatches()).length, 2);
  assert.equal(
    requests.filter((path) => path.includes("/league/v4/")).length,
    0,
  );
  const second = await core.stepRefresh(repository, "job-1");
  assert.equal(second.status, "completed");
  assert.equal(second.cursor, 3);
  assert.equal(second.added, 3);
  assert.equal((await repository.listMatches()).length, 3);
  assert.ok(await repository.meta("updated_at"));
  const ranks = await repository.rankHistory();
  assert.equal(ranks.length, 1);
  assert.ok(ranks[0].observed_at);
  assert.deepEqual(ranks[0].entries, [soloRank]);
});

test("an empty match refresh records a Flex observation and throttles repeated rank reads", async (t) => {
  const { repository } = storage(t);
  await repository.setMeta("player", player);
  let now = Date.parse("2026-10-29T12:00:00Z");
  const flexRank = {
    ...soloRank,
    queueType: "RANKED_FLEX_SR",
    leaguePoints: 23,
  };
  const requests: string[] = [];
  const core = service(
    fetcher((url) => {
      requests.push(url.href);
      return json(url.pathname.includes("/league/v4/") ? [flexRank] : []);
    }),
    { now: () => now },
  );
  const job = await core.startRefresh(repository);
  assert.equal(job.status, "completed");
  assert.equal(job.total, 0);
  assert.deepEqual(await repository.rankHistory(), [
    {
      observed_at: new Date(now).toISOString(),
      source: RANK_SOURCE,
      entries: [flexRank],
    },
  ]);
  assert.equal(requests.length, 2);
  assert.equal(
    requests[1],
    "https://euw1.api.riotgames.com/lol/league/v4/entries/by-puuid/player-1",
  );
  await assert.rejects(
    core.refreshRank(repository),
    (error: HttpError) => error.status === 429 && error.retryAfter === 60,
  );
  now += 60_000;
  assert.equal((await core.refreshRank(repository)).length, 2);
  assert.equal((await repository.listMatches()).length, 0);
  assert.equal(requests.length, 3);
});

test("rank requests are claimed across tabs and successful empty data is scoped to its own account", async (t) => {
  const { repository, db, bucket } = storage(t);
  await repository.setMeta("player", player);
  const otherPlayer = { ...player, riot_id: "Second#TEST", puuid: "player-2" };
  const otherAccount = new Repository(db.asD1(), bucket.asR2(), "second");
  await otherAccount.importDocument(
    parseDocument({ schema_version: 3, player: otherPlayer, matches: [] }),
    { label: "Segundo jugador", role: "MIDDLE" },
  );
  const anotherTab = new Repository(db.asD1(), bucket.asR2());
  let requests = 0;
  const core = service(
    fetcher((url) => {
      requests++;
      return json(url.pathname.endsWith("player-1") ? [soloRank] : []);
    }),
  );
  const first = await Promise.allSettled([
    core.refreshRank(repository),
    core.refreshRank(anotherTab),
  ]);
  assert.equal(
    first.filter((result) => result.status === "fulfilled").length,
    1,
  );
  assert.equal(requests, 1);
  const second = await core.refreshRank(otherAccount);
  assert.equal(requests, 2);
  assert.equal(second.length, 1);
  assert.deepEqual(second[0].entries, []);
  assert.deepEqual((await repository.rankHistory())[0].entries, [soloRank]);
});

test("a rank failure leaves completed match refresh and previous observations intact", async (t) => {
  const { repository } = storage(t);
  await repository.setMeta("player", player);
  const observed = {
    observed_at: "2026-10-28T12:00:00Z",
    source: RANK_SOURCE,
    entries: [soloRank],
  };
  await repository.saveRankObservation(observed);
  let now = Date.parse("2026-10-29T12:00:00Z");
  let requests = 0;
  const core = service(
    fetcher((url) => {
      requests++;
      return url.pathname.includes("/league/v4/")
        ? json({}, 429, { "Retry-After": "120" })
        : json([]);
    }),
    { now: () => now },
  );
  assert.equal((await core.startRefresh(repository)).status, "completed");
  assert.deepEqual(await repository.rankHistory(), [observed]);
  assert.equal(await repository.meta("riot_not_before"), now + 120_000);
  now += 1000;
  await assert.rejects(
    core.refreshRank(repository),
    (error: HttpError) => error.status === 429 && error.retryAfter === 119,
  );
  assert.equal(requests, 2);
});

test("rank respects short Riot cooldowns across accounts without claiming a blocked request", async (t) => {
  const { repository, db, bucket } = storage(t);
  await repository.setMeta("player", player);
  const other = new Repository(db.asD1(), bucket.asR2(), "second");
  const secondPlayer = { ...player, riot_id: "Second#TEST", puuid: "player-2" };
  await other.importDocument(
    parseDocument({ schema_version: 3, player: secondPlayer, matches: [] }),
    { label: "Segundo jugador", role: "MIDDLE" },
  );
  let now = Date.parse("2026-10-29T12:00:00Z");
  let requests = 0;
  const core = service(
    fetcher(() =>
      ++requests === 1 ? json({}, 429, { "Retry-After": "5" }) : json([]),
    ),
    { now: () => now },
  );
  for (const account of [repository, other]) {
    await assert.rejects(
      core.refreshRank(account),
      (error: HttpError) => error.status === 429 && error.retryAfter === 5,
    );
    assert.equal(await account.meta("rank_not_before"), null);
  }
  assert.equal(requests, 1);
  now += 5000;
  assert.equal((await core.refreshRank(repository)).length, 1);
  assert.equal((await core.refreshRank(other)).length, 1);
  assert.equal(requests, 3);
});

test("manual rank rejects a missing account or malformed observation without storing a sample", async (t) => {
  const { repository } = storage(t);
  const core = service(fetcher(() => json([{ ...soloRank, rank: "V" }])));
  await assert.rejects(
    core.refreshRank(repository),
    (error: HttpError) => error.status === 400,
  );
  await repository.setMeta("player", player);
  await assert.rejects(
    core.refreshRank(repository),
    (error: HttpError) => error.status === 502,
  );
  assert.deepEqual(await repository.rankHistory(), []);
});

test("429 after one saved match resumes the interrupted match without double-counting", async (t) => {
  const { repository } = storage(t);
  await repository.createJob(refreshJob(["EUW1_10", "EUW1_11"]));
  let now = Date.now(),
    limited = false;
  const core = service(
    fetcher((url) => {
      if (url.pathname.includes("/league/v4/")) return json([]);
      const id = url.pathname.split("/")[5];
      if (id === "EUW1_11" && !limited) {
        limited = true;
        return json({}, 429, { "Retry-After": "3600" });
      }
      const data = raw(id);
      return json(
        url.pathname.endsWith("/timeline") ? data.timeline : data.match,
      );
    }),
    { now: () => now },
  );
  const interrupted = await core.stepRefresh(repository, "job-1");
  assert.equal(interrupted.cursor, 1);
  assert.equal(interrupted.added, 1);
  now += 3600001;
  const finished = await core.stepRefresh(repository, "job-1");
  assert.equal(finished.status, "completed");
  assert.equal(finished.cursor, 2);
  assert.equal(finished.added, 2);
  assert.equal((await repository.listMatches()).length, 2);
});

test("wrong metadata match_id never persists data under a different identity", async (t) => {
  const { repository } = storage(t);
  await repository.createJob(refreshJob(["EUW1_10"]));
  const core = service(
    fetcher((url) =>
      url.pathname.includes("/league/v4/")
        ? json([])
        : json(raw("EUW1_999").match),
    ),
  );
  const job = await core.stepRefresh(repository, "job-1");
  assert.equal(job.added, 0);
  assert.equal((await repository.listMatches()).length, 0);
  assert.match(job.errors[0].message, /match_id/);
});

test("a worker that lost its lease cannot publish completion metadata", async (t) => {
  const { repository } = storage(t);
  await repository.createJob(refreshJob(["EUW1_10"]));
  const core = service(
    fetcher((url) => {
      if (url.pathname.includes("/league/v4/")) return json([]);
      const data = raw("EUW1_10");
      return json(
        url.pathname.endsWith("/timeline") ? data.timeline : data.match,
      );
    }),
  );
  const original = repository.saveJob.bind(repository);
  repository.saveJob = async (job, lease) =>
    lease !== undefined ? false : original(job);
  const result = await core.stepRefresh(repository, "job-1");
  assert.equal(result.status, "processing");
  assert.equal(await repository.meta("updated_at"), null);
  assert.deepEqual(await repository.rankHistory(), []);
});
