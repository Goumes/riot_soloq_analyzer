import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const web = resolve(process.argv[2] ?? "web");
const { Log, LogLevel, Miniflare, Response } = await import(
  pathToFileURL(join(web, "node_modules/miniflare/dist/src/index.js"))
);
const { exportJWK, generateKeyPair, SignJWT } = await import(
  pathToFileURL(join(web, "node_modules/jose/dist/webapi/index.js"))
);
const { normalizeMatch } = await import(
  pathToFileURL(join(web, "lib/domain/importer.ts"))
);
const { normalizeRiotMatch } = await import(
  pathToFileURL(join(web, "lib/domain/riot-normalizer.ts"))
);
const config = JSON.parse(
  await readFile(join(web, "dist/server/wrangler.json"), "utf8"),
);
const team = "https://soloq-synthetic.cloudflareaccess.com";
const origin = "https://soloq-synthetic.test";
const audience = "a".repeat(64);
const { privateKey, publicKey } = await generateKeyPair("RS256");
const keys = [{ ...(await exportJWK(publicKey)), kid: "synthetic" }];
// Deterministic test key in the expected shape. It is never sent over the network.
const secret = ["RGAPI", "0".repeat(36)].join("-");
const providerMarker = "synthetic-upstream-private-marker";
const providerURL =
  "https://europe.api.riotgames.com/riot/account/v1/accounts/by-riot-id/Shared/TEST";
const sentinels = [
  secret,
  "private-fixture-a",
  "private-fixture-b",
  "test-a@soloq.test",
  "test-b@soloq.test",
  providerMarker,
];
const logs = [];

class CaptureLog extends Log {
  log(message) {
    logs.push(message);
  }
}

async function token(subject, options = {}) {
  const { audience: aud = audience, expiration = "5m" } = options;
  return new SignJWT({ type: "app", email: `${subject}@soloq.test` })
    .setProtectedHeader({ alg: "RS256", kid: "synthetic" })
    .setIssuer(team)
    .setAudience(aud)
    .setIssuedAt()
    .setSubject(subject)
    .setExpirationTime(expiration)
    .sign(privateKey);
}

const outbound = [];
let evidence;
const app = new Miniflare({
  name: "soloq-security",
  modules: true,
  scriptPath: join(web, "dist/server", config.main),
  modulesRoot: join(web, "dist/server"),
  modulesRules: config.rules.map(({ type, globs }) => ({
    type,
    include: globs,
  })),
  compatibilityDate: config.compatibility_date,
  compatibilityFlags: config.compatibility_flags,
  bindings: {
    SOLOQ_ACCESS_TEAM: team,
    SOLOQ_ACCESS_AUDIENCE: audience,
    SOLOQ_LOCAL_DEV: "",
    RIOT_API_KEY: secret,
  },
  d1Databases: { DB: "synthetic-db" },
  assets: {
    workerName: "soloq-security",
    binding: config.assets.binding,
    directory: join(web, "dist/server", config.assets.directory),
    routerConfig: {
      has_user_worker: true,
      invoke_user_worker_ahead_of_assets: true,
    },
  },
  outboundService(request) {
    outbound.push(request.url);
    if (request.url === providerURL) {
      assert.equal(request.method, "GET");
      assert.equal(request.headers.get("x-riot-token"), secret);
      return Response.json(
        { detail: `Synthetic provider rejection ${providerMarker} ${secret}` },
        { status: 403 },
      );
    }
    assert.equal(request.url, team + "/cdn-cgi/access/certs");
    return Response.json({ keys });
  },
  log: new CaptureLog(LogLevel.INFO),
  handleRuntimeStdio(stdout, stderr) {
    for (const stream of [stdout, stderr]) {
      stream.on("data", (chunk) => logs.push(chunk.toString("utf8")));
    }
  },
});

const routes = new Set();
const jwtValues = [];
const counts = {
  identity: 0,
  origin: 0,
  profile: 0,
  data: 0,
  providerErrors: 0,
  cache: 0,
  errors: 0,
};
async function request(
  path,
  { status = 200, method = "GET", auth, profile, source, body, check } = {},
) {
  const headers = {};
  if (auth) headers["cf-access-jwt-assertion"] = auth;
  if (profile) headers["x-soloq-profile"] = profile;
  if (source !== undefined) headers.origin = source;
  if (body !== undefined) headers["content-type"] = "application/json";
  const response = await app.dispatchFetch(origin + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const result = await response.text();
  assert.equal(response.status, status, `${method} ${path}`);
  for (const value of [secret, ...jwtValues, ...sentinels.slice(3)]) {
    assert.ok(
      !result.includes(value),
      `${path}: private credential or identity in response`,
    );
  }
  assert.match(
    response.headers.get("cache-control") ?? "",
    /\bno-store\b/,
    path,
  );
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  counts.cache++;
  if (check) counts[check]++;
  if (status >= 400) {
    for (const sentinel of sentinels)
      assert.ok(!result.includes(sentinel), path);
    counts.errors++;
  }
  if (/json/.test(response.headers.get("content-type") ?? ""))
    return JSON.parse(result);
  return { headers: response.headers, result };
}

try {
  const db = await app.getD1Database("DB");
  for (const filename of (await readdir(join(web, "drizzle")))
    .filter((file) => /^\d.*\.sql$/.test(file))
    .sort()) {
    const migration = await readFile(join(web, "drizzle", filename), "utf8");
    for (const query of migration
      .split("--> statement-breakpoint")
      .map((value) => value.trim())
      .filter(Boolean)) {
      await db.prepare(query).run();
    }
  }

  const [a, b, expired, wrongAudience] = await Promise.all([
    token("test-a"),
    token("test-b"),
    token("test-a", { expiration: "1 second ago" }),
    token("test-a", { audience: "b".repeat(64) }),
  ]);
  jwtValues.push(a, b, expired, wrongAudience);
  for (const auth of [undefined, expired, wrongAudience]) {
    await request("/", { auth, status: 401, check: "identity" });
    await request("/api/bootstrap", { auth, status: 401, check: "identity" });
  }
  const html = await request("/", { auth: a, check: "identity" });
  assert.match(html.headers.get("cache-control"), /\bprivate\b/);
  assert.match(
    html.headers.get("content-security-policy"),
    /frame-ancestors 'none'/,
  );
  assert.equal(html.headers.get("referrer-policy"), "no-referrer");
  assert.doesNotMatch(html.result, /test-a@soloq\.test|test-b@soloq\.test/);
  await request("/api/health");
  assert.deepEqual(await request("/api/profiles", { auth: a }), []);
  assert.deepEqual(await request("/api/profiles", { auth: b }), []);

  const fixture = JSON.parse(
    await readFile(join(web, "tests/fixtures/riot-parity.json"), "utf8"),
  );
  const player = {
    riot_id: "Shared#TEST",
    puuid: fixture.puuid,
    platform: "euw1",
    regional_routing: "europe",
  };
  const sharedMatch = await normalizeRiotMatch(
    fixture.raw_match,
    fixture.raw_timeline,
    player,
  );
  const matchId = sharedMatch.match_id;
  async function create(auth, label) {
    const result = await request("/api/profiles", {
      auth,
      source: origin,
      method: "POST",
      status: 201,
      body: {
        label,
        role: "BOTTOM",
        document: {
          schema_version: 3,
          player,
          matches: [
            normalizeMatch({ ...sharedMatch, win: auth === a }, player),
          ],
        },
      },
      check: "data",
    });
    return { auth, profile: result.id, source: origin };
  }

  const profileA = await create(a, sentinels[1]);
  const profileB = await create(b, sentinels[2]);
  assert.notEqual(profileA.profile, profileB.profile);
  const profileAList = await request("/api/profiles", {
    auth: a,
    check: "profile",
  });
  const profileBList = await request("/api/profiles", {
    auth: b,
    check: "profile",
  });
  assert.deepEqual(
    profileAList.map(({ id }) => id),
    [profileA.profile],
  );
  assert.deepEqual(
    profileBList.map(({ id }) => id),
    [profileB.profile],
  );
  for (const who of [profileA, profileB]) {
    await request("/api/profiles/selection", {
      ...who,
      method: "POST",
      body: { id: who.profile },
      check: "profile",
    });
  }
  for (const source of [undefined, "https://other.test", "null"]) {
    await request("/api/workspace", {
      ...profileA,
      source,
      method: "PATCH",
      status: 403,
      body: { key: "coach.chatDraft", value: "private-fixture-a" },
      check: "origin",
    });
  }
  await request("/api/profiles/selection", {
    ...profileB,
    method: "POST",
    status: 404,
    body: { id: profileA.profile },
    check: "profile",
  });
  async function workspace(who, label) {
    await request("/api/workspace", {
      ...who,
      method: "PATCH",
      body: { key: "coach.chatDraft", value: label },
      check: "data",
    });
    assert.equal(
      (await request("/api/workspace", { auth: who.auth, check: "data" }))[
        "coach.chatDraft"
      ],
      label,
    );
  }
  await workspace(profileA, sentinels[1]);
  await workspace(profileB, sentinels[2]);
  const bootstrap = await request("/api/bootstrap", { auth: a, check: "data" });
  assert.equal(bootstrap.settings.hosted, true);
  assert.equal(bootstrap.active_profile_id, profileA.profile);
  assert.equal(bootstrap.matches[0].match_id, matchId);
  assert.ok(!JSON.stringify(bootstrap).includes(sentinels[2]));

  const threadA = await request("/api/coach/threads", {
    ...profileA,
    method: "POST",
    status: 201,
    body: { title: sentinels[1], match_ids: [matchId] },
    check: "data",
  });
  assert.equal(threadA.title, sentinels[1]);

  const requests = [
    ["PATCH", `/api/profiles/${profileA.profile}`],
    ["GET", "/api/workspace"],
    ["PATCH", "/api/workspace"],
    ["GET", "/api/bootstrap"],
    ["GET", `/api/matches/${matchId}`],
    ["POST", "/api/import"],
    ["GET", "/api/context"],
    ["PUT", "/api/context"],
    ["POST", "/api/goals"],
    ["PATCH", "/api/goals/synthetic-goal"],
    ["GET", "/api/annotations"],
    ["POST", "/api/annotations"],
    ["PATCH", "/api/annotations/synthetic-note"],
    ["DELETE", "/api/annotations/synthetic-note"],
    ["GET", "/api/sessions"],
    ["POST", "/api/sessions"],
    ["POST", "/api/coach/packet"],
    ["POST", "/api/evolution/moments"],
    ["POST", "/api/settings/riot-check"],
    ["POST", "/api/refresh"],
    ["POST", "/api/rank/refresh"],
    ["POST", "/api/refresh/synthetic-job/step"],
    ["GET", "/api/refresh/synthetic-job"],
    ["GET", "/api/export"],
    ["GET", "/api/coach/threads"],
    ["GET", `/api/coach/threads/${threadA.id}`],
    ["POST", `/api/coach/threads/${threadA.id}/messages`],
  ];
  for (const [method, path] of requests) {
    const body = ["POST", "PUT", "PATCH"].includes(method) ? {} : undefined;
    await request(path, {
      method,
      source: origin,
      body,
      status: 401,
      check: "identity",
    });
    await request(path, {
      method,
      source: origin,
      auth: b,
      profile: profileA.profile,
      body,
      status: 404,
      check: "profile",
    });
    routes.add(
      path
        .replace(profileA.profile, ":profile")
        .replace(threadA.id, ":thread")
        .replace(matchId, ":match"),
    );
  }
  await request(`/api/coach/threads/${threadA.id}`, {
    ...profileB,
    status: 404,
    check: "data",
  });
  assert.equal(
    (await request(`/api/matches/${matchId}`, { ...profileA, check: "data" }))
      .win,
    true,
  );
  assert.equal(
    (await request(`/api/matches/${matchId}`, { ...profileB, check: "data" }))
      .win,
    false,
  );

  for (const [who, own, other] of [
    [profileA, sentinels[1], sentinels[2]],
    [profileB, sentinels[2], sentinels[1]],
  ]) {
    const backup = await request("/api/export", {
      auth: who.auth,
      check: "data",
    });
    assert.equal(backup.matches[0].match_id, matchId);
    assert.equal(backup.web_workspace["coach.chatDraft"], own);
    assert.ok(!JSON.stringify(backup).includes(other));
    assert.ok(!JSON.stringify(backup).includes(secret));
    assert.match(JSON.stringify(backup), new RegExp(own));
  }

  const providerFailure = await request("/api/settings/riot-check", {
    ...profileA,
    method: "POST",
    body: {},
    status: 403,
    check: "providerErrors",
  });
  assert.match(providerFailure.error, /Riot ha rechazado/);
  assert.equal(outbound.filter((url) => url === providerURL).length, 1);

  await db.prepare("DROP TABLE payload_parts").run();
  const fail = await request(`/api/matches/${matchId}`, {
    ...profileA,
    status: 500,
  });
  assert.match(fail.error, /No se pudo completar la operación/);
  assert.doesNotMatch(fail.error, /payload_parts/);
  assert.ok(outbound.length > 0);
  assert.deepEqual([...new Set(outbound)].sort(), [
    providerURL,
    team + "/cdn-cgi/access/certs",
  ].sort());
  evidence = {
    commit: process.env.SOLOQ_SECURITY_REVISION ?? null,
    routes: [...routes],
    requests: counts,
    syntheticJWKS: true,
    externalNetworkCalls: 0,
  };
} catch (error) {
  if (error?.code === "ERR_RUNTIME_FAILURE") console.error(logs.join(""));
  throw error;
} finally {
  await app.dispose();
}

const workerLog = logs.join("\n");
assert.match(workerLog, /Application request failed\s+Error/);
for (const sentinel of [...sentinels, ...jwtValues, "payload_parts"])
  assert.ok(!workerLog.includes(sentinel), "Unexpected data in Worker logs");
console.log(JSON.stringify(evidence, null, 2));
