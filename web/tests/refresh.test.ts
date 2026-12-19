import { readHistory } from "../lib/server/history.ts";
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
import { D1PayloadStore } from "../lib/server/payload-store.ts";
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
  extra: Parameters<typeof createRefreshService>[0] = {},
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

function simulatedHistory(ids: string[]) {
  const pageSizes: number[] = [];
  let time = Date.now();
  const calls = {
    pages: [] as number[],
    details: [] as string[],
    timelines: [] as string[],
    ranks: 0,
  };
  const core = service(
    fetcher((url) => {
      if (url.pathname.includes("/league/v4/")) {
        calls.ranks++;
        return json([]);
      }
      if (url.pathname.endsWith("/ids")) {
        const start = Number(url.searchParams.get("start")),
          count = Number(url.searchParams.get("count"));
        pageSizes.push(count);
        calls.pages.push(start);
        assert.ok(count <= 50 && start + count <= 1000);
        return json(ids.slice(start, start + count));
      }
      const id = url.pathname.split("/")[5];
      if (url.pathname.endsWith("/timeline")) {
        calls.timelines.push(id);
        return json(raw(id).timeline);
      }
      calls.details.push(id);
      return json(raw(id).match);
    }),
    { uuid: () => crypto.randomUUID(), now: () => time },
  );
  async function run(
    repo: Repository,
    action: Parameters<typeof core.startRefresh>[1],
  ) {
    let job = await core.startRefresh(repo, action);
    while (job.status === "pending") job = await core.stepRefresh(repo, job.id);
    assert.equal(job.status, "completed");
    return job;
  }
  return {
    calls,
    pageSizes,
    run,
    core,
    interrupt: () => {
      time += 30000;
    },
  };
}
const historyIds = (size: number, top = 10000) =>
  Array.from({ length: size }, (_, i) => "EUW1_" + (top - i));

test("600 matches: link once, open with 0, 3 and 14 new, continue four without rediscovery", async (t) => {
  const { repository } = storage(t);
  await repository.setMeta("player", player);
  const ids = historyIds(600);
  const { run, calls } = simulatedHistory(ids);
  const linked = await run(repository, "link");
  assert.deepEqual(linked.added_ids, ids.slice(0, 50));
  assert.equal("ids" in publicJob(linked), false);
  assert.equal("player" in publicJob(linked), false);
  assert.deepEqual(calls, {
    pages: [0],
    details: linked.added_ids,
    timelines: linked.added_ids,
    ranks: 0,
  });
  for (const n of [0, 3, 14, 0]) {
    ids.unshift(...historyIds(n, ids.length + 10000 + n));
    calls.details = [];
    calls.timelines = [];
    calls.pages = [];
    const opened = await run(repository, "open");
    const expected = ids.slice(0, Math.min(n, 10));
    assert.deepEqual(opened.added_ids, expected);
    assert.deepEqual(calls, {
      pages: [0],
      details: expected,
      timelines: expected,
      ranks: 0,
    });
  }
  assert.deepEqual(
    (await run(repository, "continue")).added_ids,
    ids.slice(10, 14),
  );
  assert.deepEqual(calls.pages, [0]);
  assert.equal((await repository.listMatches()).length, 67);
});

test("voluntary overlapping pages stop at position 1000", async (t) => {
  const { repository } = storage(t);
  await repository.setMeta("player", player);
  const { core, calls, interrupt } = simulatedHistory(historyIds(1100));
  let job = await core.startRefresh(repository, "link");
  for (let i = 1; i <= 20; i++) {
    assert.equal(calls.pages.length, i);
    assert.equal(job.coverage?.limit_reached, false);
    interrupt();
    job = await core.startRefresh(repository, "older");
  }
  assert.equal(calls.pages.at(-1), 980);
  assert.equal(job.coverage?.limit_reached, true);
  assert.equal(job.coverage?.exhausted, false);
  assert.equal((await readHistory(repository, player)).pending.length, 1000);
  interrupt();
  await assert.rejects(
    core.startRefresh(repository, "older"),
    /final disponible/,
  );
});

test("eleven old timelines are never implicitly repaired, explicit recovery takes ten", async (t) => {
  const { repository } = storage(t);
  await repository.setMeta("player", player);
  const ids = historyIds(11);
  for (const id of ids) await known(repository, id, false);
  const { run, calls } = simulatedHistory([]);
  await run(repository, "open");
  assert.deepEqual(calls.details, []);
  const job = await run(repository, "repair");
  assert.equal(job.added, 0);
  assert.equal(calls.timelines.length, 10);
  assert.equal(calls.details.length, 10);
  assert.deepEqual(calls.pages, [0]);
  assert.equal((await run(repository, "repair")).total, 1);
});

test("legacy cursor, sparse import and interrupted batch survive reopening", async (t) => {
  const { repository } = storage(t);
  await repository.setMeta("player", player);
  const ids = historyIds(600);
  await known(repository, ids[0]);
  await known(repository, ids[4]);
  await repository.createJob({
    ...refreshJob(ids),
    cursor: 1,
    processed: 1,
    remaining: 599,
    added: 1,
  });
  const { core, run, calls, interrupt } = simulatedHistory(ids);
  await assert.rejects(core.stepRefresh(repository, "job-1"), /Continuar/);
  assert.equal((await run(repository, "open")).total, 0);
  const batch = await core.startRefresh(repository, "continue");
  assert.equal(batch.total, 50);
  await core.stepRefresh(repository, batch.id);
  await assert.rejects(core.startRefresh(repository, "open"), /en curso/);
  assert.equal((await repository.activeJob())?.id, batch.id);
  interrupt();
  assert.equal((await run(repository, "open")).total, 0);
  const next = await run(repository, "continue");
  assert.equal(next.total, 50);
  assert.equal(new Set(calls.details).size, 52);
  assert.ok(!calls.details.includes(ids[4]));
  assert.equal((await readHistory(repository, player)).pending.length, 546);
});

test("more than one page of new IDs and a moving anchor preserve the gap until overlap", async (t) => {
  const { repository } = storage(t);
  await repository.setMeta("player", player);
  const ids = historyIds(54);
  const { run, calls } = simulatedHistory(ids);
  await run(repository, "link");
  ids.unshift(...historyIds(64, 10064));
  await run(repository, "open");
  assert.equal((await readHistory(repository, player)).runs.length, 2);
  await run(repository, "continue");
  ids.unshift("EUW1_10065");
  await run(repository, "continue");
  assert.equal((await readHistory(repository, player)).runs.length, 1);
  await run(repository, "older");
  await run(repository, "open");
  assert.equal(new Set(calls.details).size, ids.length);
  assert.equal(calls.details.length, ids.length);
  assert.equal((await readHistory(repository, player)).end, "exhausted");
});

test("sparse local results and duplicate IDs do not prove continuity", async (t) => {
  const { repository } = storage(t);
  await repository.setMeta("player", player);
  const ids = historyIds(6);
  await known(repository, ids[1]);
  await known(repository, ids[4]);
  const { run } = simulatedHistory([ids[0], ...ids]);
  assert.deepEqual((await run(repository, "open")).ids, [ids[0]]);
  assert.deepEqual((await run(repository, "continue")).ids, [
    ids[2],
    ids[3],
    ids[5],
  ]);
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

test("revocation pauses the cursor until manual retry", async (t) => {
  const { repository } = storage(t);
  await repository.createJob(refreshJob(["EUW1_10", "EUW1_11"]));
  let expired = true;
  const core = service(
    fetcher(() => json([])),
    {
      gateway: (_, options) =>
        new RiotGateway(undefined, {
          ...options,
          requestOperation: async (operation) => {
            if (!("matchId" in operation)) return json([]);
            if (operation.matchId === "EUW1_11" && expired)
              return new Response(null, { status: 401 });
            const data = raw(operation.matchId);
            return json(
              operation.kind === "timeline" ? data.timeline : data.match,
            );
          },
        }),
    },
  );
  await assert.rejects(core.stepRefresh(repository, "job-1"), { status: 401 });
  const interrupted = await repository.activeJob();
  assert.equal(interrupted?.status, "pending");
  assert.equal(interrupted?.cursor, 1);
  assert.equal(interrupted?.added, 1);
  assert.equal(interrupted?.errors.length, 0);
  expired = false;

  const resumed = await core.stepRefresh(repository, "job-1");
  assert.equal(resumed.status, "completed");
  assert.equal(resumed.cursor, 2);
  assert.equal(resumed.added, 2);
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

test("an import prepared before refresh publication retries against the confirmed timeline", async (t) => {
  const { db } = storage(t);
  const bucket = new D1PayloadStore(db.asD1());
  const importer = new Repository(db.asD1(), bucket);
  const refresher = new Repository(db.asD1(), bucket);
  const id = "EUW1_10";
  await importer.setMeta("player", player);
  const doc = parseDocument({
    schema_version: 3,
    player,
    matches: [await normalizeRiotMatch(raw(id).match, null, player)],
  });
  const snapshot = Promise.withResolvers<void>();
  const resumeImport = Promise.withResolvers<void>();
  const listMatches = importer.listMatches.bind(importer);
  let firstRead = true;
  t.mock.method(importer, "listMatches", async () => {
    const matches = await listMatches();
    if (firstRead) {
      firstRead = false;
      snapshot.resolve();
      await resumeImport.promise;
    }
    return matches;
  });
  // The old API checked for an active refresh before the import took this snapshot.
  assert.equal(await importer.activeJob(), null);
  const importing = importer.importDocument(doc);
  await snapshot.promise;
  try {
    const core = service(
      fetcher((url) => {
        if (url.pathname.endsWith("/ids")) return json([id]);
        if (url.pathname.includes("/league/v4/")) return json([]);
        const data = raw(id);
        return json(
          url.pathname.endsWith("/timeline") ? data.timeline : data.match,
        );
      }),
    );
    const started = await core.startRefresh(refresher);
    const completed = await core.stepRefresh(refresher, started.id);
    assert.equal(completed.added, 1);
    assert.ok((await refresher.match(id))!.timeline_valid_for_events);
  } finally {
    resumeImport.resolve();
  }
  assert.deepEqual(await importing, { imported: 0, updated: 1, excluded: 0 });
  const saved = (await importer.match(id))!;
  assert.ok(saved.timeline_valid_for_events);
  assert.deepEqual(saved.timeline_provenance, {
    source: "riot_match_v5",
    implementation: "typescript_python_schema_v3_port",
    schema_version: 3,
    timeline_requested: true,
    extractor_version: "web-3.0.0",
  });
});

test("an expired lease cannot publish a match, cursor or completion before another worker appears", async (t) => {
  const { db } = storage(t);
  const repository = new Repository(db.asD1(), new D1PayloadStore(db.asD1()));
  await repository.setMeta("player", player);
  let now = Date.parse("2026-10-29T12:00:00Z");
  let expire = true;
  const core = service(
    fetcher((url) => {
      if (url.pathname.endsWith("/ids")) return json(["EUW1_10"]);
      if (url.pathname.includes("/league/v4/")) return json([]);
      const data = raw("EUW1_10");
      if (!url.pathname.endsWith("/timeline")) return json(data.match);
      if (expire) now += 120_000;
      return json(data.timeline);
    }),
    { now: () => now },
  );
  const started = await core.startRefresh(repository);
  const result = await core.stepRefresh(repository, started.id);
  assert.equal(result.status, "processing");
  assert.equal(result.cursor, 0);
  assert.equal(await repository.match("EUW1_10"), null);
  assert.equal(
    db.sqlite.prepare("SELECT count(*) AS n FROM payload_parts").get()!.n,
    0,
  );
  assert.equal(await repository.meta("updated_at"), null);
  assert.equal(await repository.meta("refresh_coverage"), null);
  assert.deepEqual(await repository.rankHistory(), []);

  expire = false;
  const resumed = await core.stepRefresh(repository, started.id);
  assert.equal(resumed.status, "completed");
  assert.equal(resumed.cursor, 1);
  assert.equal(resumed.added, 1);
  assert.ok((await repository.match("EUW1_10"))?.timeline_valid_for_events);
  assert.deepEqual(await repository.meta("refresh_coverage"), resumed.coverage);
});

test("an interrupted D1 match batch keeps the previous cursor, then resumes only the unfinished match", async (t) => {
  const { db } = storage(t);
  const repository = new Repository(db.asD1(), new D1PayloadStore(db.asD1()));
  await repository.setMeta("player", player);
  let now = Date.parse("2026-10-29T12:00:00Z");
  let interrupt = true;
  const details: string[] = [];
  const core = service(
    fetcher((url) => {
      if (url.pathname.endsWith("/ids")) return json(["EUW1_10", "EUW1_11"]);
      if (url.pathname.includes("/league/v4/")) return json([]);
      const id = url.pathname.split("/")[5],
        data = raw(id);
      if (url.pathname.endsWith("/timeline")) {
        if (id === "EUW1_11" && interrupt) db.failBatchAt = 3;
        return json(data.timeline);
      }
      details.push(id);
      return json(data.match);
    }),
    { now: () => now },
  );
  const started = await core.startRefresh(repository);
  await assert.rejects(
    core.stepRefresh(repository, started.id),
    /batch failure/,
  );
  const saved = (await repository.job(started.id))!;
  assert.equal(saved.cursor, 1);
  assert.equal(saved.added, 1);
  assert.ok((await repository.match("EUW1_10"))?.timeline_valid_for_events);
  assert.equal(await repository.match("EUW1_11"), null);
  assert.equal(
    db.sqlite.prepare("SELECT count(*) AS n FROM payload_parts").get()!.n,
    1,
  );
  assert.equal(await repository.meta("refresh_coverage"), null);
  const firstVersion = (await repository.listMatches())[0].evidence_version;

  now += 120_000;
  interrupt = false;
  const resumed = await core.stepRefresh(repository, started.id);
  assert.equal(resumed.status, "completed");
  assert.equal(resumed.cursor, 2);
  assert.equal(resumed.added, 2);
  assert.deepEqual(details, ["EUW1_10", "EUW1_11", "EUW1_11"]);
  const matches = await repository.listMatches();
  assert.equal(matches.length, 2);
  assert.equal(
    matches.find((item) => item.match_id === "EUW1_10")?.evidence_version,
    firstVersion,
  );
  assert.deepEqual(
    (await repository.meta<typeof resumed.coverage>("refresh_coverage"))
      ?.results,
    {
      saved: 2,
      with_valid_timeline: 2,
      unavailable: 0,
      discarded: 0,
    },
  );
  assert.equal(await repository.meta("updated_at"), resumed.updated_at);
});

test("the acquired lease reads progress that another step committed after the initial job read", async (t) => {
  const { db, bucket, repository } = storage(t);
  const other = new Repository(db.asD1(), bucket.asR2());
  await repository.createJob(refreshJob(["EUW1_10", "EUW1_11", "EUW1_12"]));
  const read = Promise.withResolvers<void>();
  const resume = Promise.withResolvers<void>();
  const readJob = repository.job.bind(repository);
  let first = true;
  t.mock.method(repository, "job", async (id: string) => {
    const job = await readJob(id);
    if (first) {
      first = false;
      read.resolve();
      await resume.promise;
    }
    return job;
  });
  const requests: string[] = [];
  const core = service(
    fetcher((url) => {
      if (url.pathname.includes("/league/v4/")) return json([]);
      const id = url.pathname.split("/")[5];
      if (url.pathname.endsWith("/timeline")) return json(raw(id).timeline);
      requests.push(id);
      return json(raw(id).match);
    }),
  );
  const waiting = core.stepRefresh(repository, "job-1");
  await read.promise;
  try {
    const partial = await core.stepRefresh(other, "job-1");
    assert.equal(partial.cursor, 2);
  } finally {
    resume.resolve();
  }
  const completed = await waiting;
  assert.equal(completed.added, 3);
  assert.deepEqual(requests, ["EUW1_10", "EUW1_11", "EUW1_12"]);
});

test("refresh retries with the timeline and references published by a concurrent import", async (t) => {
  const { db } = storage(t);
  const bucket = new D1PayloadStore(db.asD1());
  const refresher = new Repository(db.asD1(), bucket);
  const importer = new Repository(db.asD1(), bucket);
  const id = "EUW1_10";
  await refresher.setMeta("player", player);
  const data = raw(id);
  const backup = parseDocument({
    schema_version: 3,
    player,
    matches: [await normalizeRiotMatch(data.match, data.timeline, player)],
  });
  const timestamp = "2026-10-29T12:00:00Z";
  const event = backup.matches[0].timeline!.events[0];
  const note = {
    id: "review-in-backup",
    match_id: id,
    event_id: event.event_id,
    goal_id: null,
    timestamp_seconds: event.timestamp_seconds,
    kind: "review" as const,
    body: "Revisé el momento del evento.",
    exercise_applied: true,
    vod_url: null,
    vod_offset_seconds: 0,
    created_at: timestamp,
    updated_at: timestamp,
  };
  const session = {
    id: "session-in-backup",
    title: "Revisión",
    body: "Sesión de prueba.",
    match_ids: [id],
    goal_ids: [],
    created_at: timestamp,
  };
  backup.annotations.push(note);
  backup.sessions.push(session);
  const staged = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const refreshEvidence = refresher.refreshMatchEvidence.bind(refresher);
  let first = true;
  t.mock.method(
    refresher,
    "refreshMatchEvidence",
    async (...args: Parameters<typeof refreshEvidence>) => {
      const outcome = await refreshEvidence(...args);
      if (first) {
        first = false;
        staged.resolve();
        await release.promise;
      }
      return outcome;
    },
  );
  let detailReads = 0;
  const core = service(
    fetcher((url) => {
      if (url.pathname.endsWith("/ids")) return json([id]);
      if (url.pathname.includes("/league/v4/")) return json([]);
      if (url.pathname.endsWith("/timeline")) return json({}, 404);
      detailReads++;
      return json(data.match);
    }),
  );
  const started = await core.startRefresh(refresher);
  const refreshing = core.stepRefresh(refresher, started.id);
  await staged.promise;
  try {
    const imported = await importer.importDocument(backup);
    assert.equal(imported.imported, 1);
  } finally {
    release.resolve();
  }
  const completed = await refreshing;
  assert.equal(completed.status, "completed");
  assert.equal(completed.added, 0);
  assert.equal(detailReads, 1);
  assert.deepEqual(completed.coverage?.results, {
    saved: 1,
    with_valid_timeline: 1,
    unavailable: 0,
    discarded: 0,
  });
  assert.deepEqual(
    (await refresher.match(id))!.timeline,
    backup.matches[0].timeline,
  );
  assert.equal((await refresher.listMatches())[0].review_status, "reviewed");
  assert.deepEqual(await refresher.listAnnotations(), [note]);
  assert.deepEqual(await refresher.listSessions(), [session]);
});

test("unavailable detail, invalid detail and a saved scoreboard without timeline yield distinct coverage", async (t) => {
  const { repository } = storage(t);
  await repository.setMeta("player", player);
  const ids = ["EUW1_10", "EUW1_11", "EUW1_12"];
  const core = service(
    fetcher((url) => {
      if (url.pathname.endsWith("/ids")) return json([...ids].reverse());
      if (url.pathname.includes("/league/v4/")) return json([]);
      const id = url.pathname.split("/")[5];
      if (id === ids[1]) return json({}, 404);
      if (id === ids[2]) return json(raw("EUW1_123").match);
      if (url.pathname.endsWith("/timeline")) return json({}, 404);
      const data = raw(id);
      data.match.info.participants.find(
        (value: { puuid: string }) => value.puuid === player.puuid,
      ).damageDealtToTurrets = 0;
      return json(data.match);
    }),
  );
  const started = await core.startRefresh(repository);
  const partial = await core.stepRefresh(repository, started.id);
  assert.equal(partial.status, "pending");
  const completed = await core.stepRefresh(repository, started.id);
  assert.equal(completed.status, "completed");
  assert.deepEqual(completed.coverage?.results, {
    saved: 1,
    with_valid_timeline: 0,
    unavailable: 1,
    discarded: 1,
  });
  const detail = (await repository.match(ids[0]))!;
  assert.equal(detail.timeline, null);
  assert.equal(detail.metrics.deaths_at_or_after_20, null);
  assert.equal(detail.turret_damage, 0);
  assert.deepEqual(
    await repository.meta("refresh_coverage"),
    completed.coverage,
  );
  assert.equal((await repository.listMatches()).length, 1);
});

test("temporarily unavailable Riot detail pauses at its cursor and stops after the bounded attempts", async (t) => {
  const { repository } = storage(t);
  await repository.setMeta("player", player);
  await repository.createJob(refreshJob(["EUW1_10", "EUW1_11"]));
  const details: string[] = [];
  const core = service(
    fetcher((url) => {
      details.push(url.pathname.split("/")[5]);
      return json({}, 503);
    }),
  );
  for (const status of ["pending", "pending", "failed"]) {
    const result = await core.stepRefresh(repository, "job-1");
    assert.equal(result.status, status);
    assert.equal(result.cursor, 0);
    assert.equal(
      result.retry_after_seconds,
      status === "pending" ? 5 : undefined,
    );
    assert.equal("detail_retries" in publicJob(result), false);
  }
  assert.deepEqual(details, ["EUW1_10", "EUW1_10", "EUW1_10"]);
  assert.deepEqual(await repository.listMatches(), []);
  assert.equal(await repository.meta("refresh_coverage"), null);
});

test("an overlapping import rejects stale discovery and requires a new action", async (t) => {
  const { db, bucket, repository } = storage(t);
  const importer = new Repository(db.asD1(), bucket.asR2());
  await repository.setMeta("player", player);
  const discovered = Promise.withResolvers<void>();
  const resume = Promise.withResolvers<void>();
  const id = "EUW1_10";
  let discoveries = 0;
  let rankCalls = 0;
  const core = service(
    fetcher(async (url) => {
      if (url.pathname.includes("/league/v4/")) {
        rankCalls++;
        return json([]);
      }
      if (++discoveries === 1) {
        discovered.resolve();
        await resume.promise;
        return json([]);
      }
      return json([id]);
    }),
  );
  const refreshing = core.startRefresh(repository);
  await discovered.promise;
  try {
    const data = raw(id);
    await importer.importDocument(
      parseDocument({
        schema_version: 3,
        player,
        matches: [await normalizeRiotMatch(data.match, data.timeline, player)],
      }),
    );
  } finally {
    resume.resolve();
  }
  await assert.rejects(refreshing, /perfil cambió/);
  assert.equal(discoveries, 1);
  const completed = await core.startRefresh(repository);
  assert.equal(completed.status, "completed");
  assert.equal(completed.total, 0);
  assert.equal(completed.coverage?.boundary_found, true);
  assert.equal(discoveries, 2);
  assert.equal(rankCalls, 1);
  assert.deepEqual(
    await repository.meta("refresh_coverage"),
    completed.coverage,
  );
});

test("repeated revision conflicts pause refresh at its cursor and leave imports recoverable", async (t) => {
  const { db } = storage(t);
  const bucket = new D1PayloadStore(db.asD1());
  const repository = new Repository(db.asD1(), bucket);
  const concurrent = new Repository(db.asD1(), bucket);
  const id = "EUW1_10";
  await repository.setMeta("player", player);
  await repository.createJob(refreshJob([id]));
  const evidence = repository.refreshMatchEvidence.bind(repository);
  let changes = 0;
  const changing = t.mock.method(
    repository,
    "refreshMatchEvidence",
    async (...args: Parameters<typeof evidence>) => {
      const observed = await evidence(...args);
      await concurrent.setMeta("static_data", {
        catalog: { version: ++changes },
      });
      return observed;
    },
  );
  const data = raw(id);
  const core = service(
    fetcher((url) => {
      if (url.pathname.includes("/league/v4/")) return json([]);
      return json(
        url.pathname.endsWith("/timeline") ? data.timeline : data.match,
      );
    }),
  );
  const interrupted = await core.stepRefresh(repository, "job-1");
  assert.equal(interrupted.status, "pending");
  assert.equal(interrupted.cursor, 0);
  assert.equal(changes, 3);
  assert.equal(await repository.match(id), null);
  changing.mock.restore();

  const matches = repository.listMatches.bind(repository);
  const contention = t.mock.method(repository, "listMatches", async () => {
    const observed = await matches();
    await concurrent.setMeta("static_data", {
      catalog: { version: ++changes },
    });
    return observed;
  });
  const document = parseDocument({
    schema_version: 3,
    player,
    matches: [await normalizeRiotMatch(data.match, data.timeline, player)],
  });
  await assert.rejects(repository.importDocument(document), { status: 409 });
  assert.equal(changes, 6);
  assert.equal(await repository.match(id), null);
  assert.equal(
    db.sqlite.prepare("SELECT count(*) AS n FROM payload_parts").get()!.n,
    0,
  );
  contention.mock.restore();

  assert.equal((await core.stepRefresh(repository, "job-1")).added, 1);
  assert.equal((await repository.importDocument(document)).updated, 1);
});

test("428 renewal is shared across repair steps, cannot grant a foreign match, preserves scoreboards", async (t) => {
  const { repository } = storage(t);
  await repository.setMeta("player", player);
  const ids = historyIds(4);
  for (const id of ids) await known(repository, id, false);
  let pages = 0,
    reads = 0;
  const core = createRefreshService({
    readKey: async () => "test",
    synchronizeIdentity: async () => {},
    gateway: (_, options) =>
      new RiotGateway(undefined, {
        ...options,
        requestOperation: async (op) => {
          if (op.kind === "history") {
            pages++;
            assert.equal(op.count, 10);
            return json(["EUW1_12"]);
          }
          reads++;
          return json({}, 428);
        },
      }),
  });
  const job = await core.startRefresh(repository, "repair");
  await core.stepRefresh(repository, job.id);
  const done = await core.stepRefresh(repository, job.id);
  assert.equal(pages, 1);
  assert.equal(reads, 4);
  assert.equal(done.coverage?.results?.discarded, 4);
  assert.equal((await repository.listMatches()).length, 4);
  assert.ok(
    (await repository.listMatches()).every((m) => !m.timeline_valid_for_events),
  );
});

test("a training role change cancels pending timeline repairs", async (t) => {
  const { repository } = storage(t);
  await repository.setMeta("player", player);
  await known(repository, "EUW1_42", false);
  const { core, calls } = simulatedHistory([]);
  const job = await core.startRefresh(repository, "repair");
  t.mock.method(repository, "context", async () => ({
    player_profile: { main_role: "MIDDLE" },
  }));
  const done = await core.stepRefresh(repository, job.id);
  assert.equal(done.status, "completed");
  assert.deepEqual(calls.details, []);
});

test("opening a wider page after a signal does not download older matches", async (t) => {
  const { repository } = storage(t);
  await repository.setMeta("player", player);
  const ids = historyIds(60);
  const { run, calls, pageSizes } = simulatedHistory(ids);
  assert.equal((await run(repository, "signal")).total, 10);
  assert.deepEqual(pageSizes, [10]);
  assert.equal(calls.ranks, 0);
  assert.deepEqual(calls.timelines, ids.slice(0, 10));
  assert.equal((await run(repository, "open")).total, 0);
  assert.deepEqual(calls.details, ids.slice(0, 10));
  assert.equal((await readHistory(repository, player)).pending.length, 40);
  assert.equal((await run(repository, "continue")).total, 40);
});

test("unsuccessful timeline requests rotate so match eleven is reachable", async (t) => {
  const { repository } = storage(t);
  await repository.setMeta("player", player);
  for (const id of historyIds(11)) await known(repository, id, false);
  const core = service(
    fetcher(() => json({}, 404)),
    { uuid: () => crypto.randomUUID() },
  );
  let job = await core.startRefresh(repository, "repair");
  while (job.status === "pending")
    job = await core.stepRefresh(repository, job.id);
  const second = await core.startRefresh(repository, "repair");
  assert.equal(new Set([...job.ids, ...second.ids]).size, 11);
});

test("an anchor outside the shifted page requires manual relinking", async (t) => {
  const { repository } = storage(t);
  await repository.setMeta("player", player);
  const ids = historyIds(60);
  const { run } = simulatedHistory(ids);
  await run(repository, "link");
  ids.unshift(...historyIds(60, 10060));
  const shifted = await run(repository, "older");
  assert.match(shifted.message!, /Continuar/);
  assert.equal(shifted.total, 0);
  await run(repository, "continue");
  await run(repository, "continue");
  await run(repository, "older");
  assert.equal((await repository.listMatches()).length, 120);
  assert.equal((await readHistory(repository, player)).end, "exhausted");
});
