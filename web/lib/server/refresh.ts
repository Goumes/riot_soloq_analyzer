import { trainingRole, type TrainingRole } from "../domain/profiles.ts";
import type {
  JsonRecord,
  MatchDetail,
  Player,
  RefreshCoverage,
  RefreshJob,
} from "../domain/types.ts";
import { normalizeRankSnapshot } from "../domain/rank.ts";
import { normalizeMatch, record, ValidationError } from "../domain/importer.ts";
import {
  normalizeRiotMatch,
  riotMatchRole,
} from "../domain/riot-normalizer.ts";
import {
  INGESTION_ATTEMPTS,
  type Repository,
  type StoredJob,
} from "./repository.ts";
import {
  type RiotGateway,
  RiotUnavailableError,
  type RiotGatewayOptions,
} from "./riot.ts";
import { HttpError } from "./http.ts";
import { synchronizeRiotIdentity } from "./riot-identity.ts";

const PAGE_SIZE = 100;
const MAX_HISTORY_MATCHES = 1000;
const MAX_SAVED_TIMELINE_REPAIRS = 10;
const RANK_REQUEST_INTERVAL_MS = 60_000;
const MAX_MATCHES_PER_STEP = 2;
const MAX_DETAIL_ATTEMPTS = 3;
const RIOT_RETRY_SECONDS = 5;
type MatchResult =
  | { kind: "saved"; detail: MatchDetail; diagnostic?: string }
  | { kind: "unavailable" | "discarded"; diagnostic: string };
type MatchGateway = Pick<
  RiotGateway,
  "recent" | "detail" | "timeline" | "rank" | "resolveAccount"
>;
export interface RefreshDependencies {
  readKey: (repo: Repository) => Promise<string>;
  gateway: (key: string, options: RiotGatewayOptions) => MatchGateway | Promise<MatchGateway>;
  synchronizeIdentity: (
    repo: Repository,
    client: MatchGateway,
    key: string,
  ) => Promise<void>;
  now: () => number;
  uuid: () => string;
}

export function publicJob(job: StoredJob): RefreshJob {
  const {
    ids: _,
    cursor: __,
    player: ___,
    lease_until: ____,
    detail_retries: _____,
    ...result
  } = job;
  return result;
}

function coverageMessage(coverage?: RefreshCoverage) {
  if (coverage?.limit_reached)
    return "Cobertura parcial: se revisaron 1000 partidas sin encontrar una partida conocida. Riot puede no conservar todo el intervalo anterior.";
  if (coverage?.boundary_found === false)
    return `Se revisaron las ${coverage.scanned} partidas disponibles sin encontrar solapamiento con el historial guardado.`;
}

function isRiotPause(error: unknown) {
  return (
    error instanceof HttpError && [401, 403, 429].includes(error.status)
  );
}

async function acquireMatch(
  client: MatchGateway,
  player: Player,
  matchId: string,
  role: TrainingRole,
): Promise<MatchResult> {
  let raw: JsonRecord;
  let participant: JsonRecord;
  try {
    raw = record(
      await client.detail(player, matchId),
      "el detalle de la partida",
    );
    if (record(raw.metadata).matchId !== matchId)
      throw new HttpError(
        502,
        "La partida recibida no coincide con el match_id solicitado.",
      );
    const participants = record(raw.info).participants;
    if (!Array.isArray(participants))
      throw new ValidationError("Riot devolvió participantes inválidos.");
    const selected = participants.filter(
      (entry) => entry?.puuid === player.puuid,
    );
    if (selected.length !== 1)
      throw new ValidationError(
        "La partida no contiene un participante único para el jugador.",
      );
    participant = selected[0];
  } catch (error) {
    if (isRiotPause(error) || error instanceof RiotUnavailableError)
      throw error;
    return {
      kind:
        error instanceof HttpError && error.status === 404
          ? "unavailable"
          : "discarded",
      diagnostic:
        error instanceof HttpError || error instanceof ValidationError
          ? error.message
          : "Riot devolvió una partida inválida.",
    };
  }

  let diagnostic: string | undefined;
  const wantTimeline = riotMatchRole(participant) === role;
  if (wantTimeline) {
    try {
      const timeline = await client.timeline(player, matchId);
      if (timeline === null)
        throw new HttpError(404, "Riot no dispone de esta cronología.");
      const detail = normalizeMatch(
        await normalizeRiotMatch(raw, timeline, player),
        player,
      );
      return {
        kind: "saved",
        detail,
        diagnostic: detail.timeline_valid_for_events
          ? undefined
          : "La cronología de Riot no permite calcular indicadores de eventos.",
      };
    } catch (error) {
      if (isRiotPause(error)) throw error;
      diagnostic =
        error instanceof RiotUnavailableError ||
        (error instanceof HttpError && error.status === 404)
          ? "Cronología temporalmente no disponible. Se reintentará al refrescar."
          : "Riot devolvió una cronología inválida. Se conservó el marcador.";
    }
  }

  try {
    const normalized = await normalizeRiotMatch(raw, null, player);
    if (wantTimeline) {
      record(normalized.normalization_provenance).timeline_requested = true;
      normalized.timeline_error = diagnostic;
    }
    return {
      kind: "saved",
      detail: normalizeMatch(normalized, player),
      diagnostic,
    };
  } catch {
    return {
      kind: "discarded",
      diagnostic: "Riot devolvió una partida inválida.",
    };
  }
}

function advanceJob(
  job: StoredJob,
  result: MatchResult,
  evidence: Awaited<ReturnType<Repository["refreshMatchEvidence"]>> | undefined,
  role: TrainingRole,
  keepLease: boolean,
): StoredJob {
  const { detail_retries: _, retry_after_seconds: __, ...current } = job;
  const cursor = job.cursor + 1;
  const remaining = job.ids.length - cursor;
  const detail = evidence?.detail;
  const diagnostic = detail?.timeline_valid_for_events
    ? undefined
    : result.diagnostic;
  const results = job.coverage?.results;
  const coverage = job.coverage && {
    ...job.coverage,
    ...(results && {
      results: {
        saved: results.saved + Number(result.kind === "saved"),
        with_valid_timeline:
          results.with_valid_timeline +
          Number(detail?.timeline_valid_for_events === true),
        unavailable:
          results.unavailable + Number(result.kind === "unavailable"),
        discarded: results.discarded + Number(result.kind === "discarded"),
      },
    }),
  };
  return {
    ...current,
    status: !remaining ? "completed" : keepLease ? "processing" : "pending",
    cursor,
    processed: cursor,
    remaining,
    added: job.added + Number(Boolean(evidence && !evidence.previous)),
    skipped:
      job.skipped +
      Number(
        Boolean(
          detail &&
          (!detail.data_quality.eligible_for_coaching || detail.role !== role),
        ),
      ),
    errors: diagnostic
      ? [...job.errors, { match_id: job.ids[job.cursor], message: diagnostic }]
      : job.errors,
    coverage,
    message: coverageMessage(coverage),
  };
}

/** Runtime credentials are loaded lazily so the deterministic core is testable. */
export function createRefreshService(
  overrides: Partial<RefreshDependencies> = {},
) {
  const dependencies: RefreshDependencies = {
    readKey: async () => {
      return (await import("./riot-sync-runtime.ts")).riotRuntimeIdentity();
    },
    gateway: async (key, options) => (await import("./riot-sync-runtime.ts")).riotRuntimeGateway(key, options),
    synchronizeIdentity: async (repo, client, key) => {
      const { desktopRiotSync } = await import("./riot-sync-runtime.ts");
      await synchronizeRiotIdentity(repo, client, key, Boolean(desktopRiotSync()));
    },
    now: Date.now,
    uuid: () => crypto.randomUUID(),
    ...overrides,
  };
  const timestamp = () => new Date(dependencies.now()).toISOString();
  async function checkRiotCooldown(repo: Repository) {
    const notBefore = await repo.meta<number>("riot_not_before");
    if (
      typeof notBefore === "number" &&
      Number.isFinite(notBefore) &&
      notBefore > dependencies.now()
    ) {
      throw new HttpError(
        429,
        "Riot ha pedido esperar antes de continuar.",
        Math.max(1, Math.ceil((notBefore - dependencies.now()) / 1000)),
      );
    }
  }
  function requestOptions(repo: Repository): RiotGatewayOptions {
    return {
      now: dependencies.now,
      beforeRequest: () => checkRiotCooldown(repo),
      rateLimited: (notBefore) => repo.extendRiotCooldown(notBefore),
    };
  }
  async function gateway(repo: Repository) {
    const key = await dependencies.readKey(repo);
    const client = await dependencies.gateway(key, requestOptions(repo));
    await dependencies.synchronizeIdentity(repo, client, key);
    return client;
  }
  async function observeRank(
    repo: Repository,
    client: MatchGateway,
    player: Player,
  ) {
    await checkRiotCooldown(repo);
    const started = dependencies.now();
    const claimedUntil = started + RANK_REQUEST_INTERVAL_MS;
    if (!(await repo.claimRankRequest(started, claimedUntil))) {
      await checkRiotCooldown(repo);
      const notBefore = (await repo.meta<number>("rank_not_before")) ?? started;
      throw new HttpError(
        429,
        "Acabamos de consultar este rango. Espera un momento para volver a actualizarlo.",
        Math.max(1, Math.ceil((notBefore - dependencies.now()) / 1000)),
      );
    }
    let response: unknown;
    try {
      response = await client.rank(player);
    } catch (error) {
      if (error instanceof HttpError && error.status === 429)
        await repo.releaseRankRequest(claimedUntil);
      throw error;
    }
    const observation = normalizeRankSnapshot(response, timestamp());
    if (!observation)
      throw new HttpError(
        502,
        "Riot no devolvió una observación de rango válida.",
      );
    await repo.saveRankObservation(observation);
  }
  async function refreshRank(repo: Repository) {
    const player = await repo.player();
    if (!player)
      throw new HttpError(400, "Añade una cuenta para consultar su rango.");
    const client = await gateway(repo);
    await observeRank(repo, client, (await repo.player()) ?? player);
    return repo.rankHistory();
  }
  async function discover(
    repo: Repository,
    client: MatchGateway,
    player: Player,
    role: TrainingRole,
  ): Promise<StoredJob> {
    const known = new Map(
      (await repo.listMatches()).map((match) => [match.match_id, match]),
    );
    const pending = new Set<string>();
    const coverage: RefreshCoverage = {
      scanned: 0,
      boundary_found: false,
      exhausted: false,
      limit_reached: false,
      max_matches: MAX_HISTORY_MATCHES,
      results: {
        saved: 0,
        with_valid_timeline: 0,
        unavailable: 0,
        discarded: 0,
      },
    };
    for (let start = 0; start < MAX_HISTORY_MATCHES; start += PAGE_SIZE) {
      const page = await client.recent(player, PAGE_SIZE, start);
      coverage.scanned += page.length;
      const boundary = page.findIndex((id) => known.has(id));
      for (let index = 0; index < page.length; index++) {
        const id = page[index],
          previous = known.get(id);
        if (!previous && (boundary < 0 || index < boundary)) pending.add(id);
        // A missing or unusable timeline is repairable beyond the first known ID
        // in this page. Other old, unknown matches are not considered new.
        if (
          previous?.role === role &&
          previous.data_quality.eligible_for_coaching &&
          !previous.timeline_valid_for_events
        )
          pending.add(id);
      }
      if (boundary >= 0) {
        coverage.boundary_found = true;
        break;
      }
      if (page.length < PAGE_SIZE) {
        coverage.exhausted = true;
        break;
      }
    }
    // A role change can make an older saved match relevant again even when
    // the first known ID is on Riot's latest page. Spend a bounded number of
    // requests on those saved matches after importing the new ones.
    const repairs = [...known.values()]
      .filter(
        (match) =>
          match.role === role &&
          match.data_quality.eligible_for_coaching &&
          !match.timeline_valid_for_events &&
          !pending.has(match.match_id),
      )
      .slice(0, MAX_SAVED_TIMELINE_REPAIRS)
      .map((match) => match.match_id);
    const ids = [...pending].reverse().concat(repairs);
    coverage.limit_reached = !coverage.boundary_found && !coverage.exhausted;
    const created = timestamp();
    return {
      id: dependencies.uuid(),
      status: ids.length ? "pending" : "completed",
      total: ids.length,
      processed: 0,
      added: 0,
      skipped: 0,
      errors: [],
      remaining: ids.length,
      created_at: created,
      updated_at: created,
      ids,
      cursor: 0,
      player,
      coverage,
      message: coverageMessage(coverage),
    };
  }

  async function startRefresh(repo: Repository) {
    const active = await repo.activeJob();
    if (active) return active;
    const player = await repo.player();
    if (!player)
      throw new HttpError(
        400,
        "Importa tu historial antes de actualizar las partidas.",
      );
    const client = await gateway(repo);
    for (let attempt = 0; attempt < INGESTION_ATTEMPTS; attempt++) {
      const revision = await repo.ingestionRevision();
      const running = await repo.activeJob();
      if (running) return running;
      const current = (await repo.player()) ?? player;
      const role = trainingRole(await repo.context());
      const job = await discover(repo, client, current, role);
      if (await repo.publishRefreshJob(job, revision)) {
        // Rank is optional. Its failure cannot undo confirmed match coverage.
        if (job.status === "completed")
          await observeRank(repo, client, current).catch(() => {});
        return job;
      }
    }
    throw new HttpError(
      409,
      "El perfil cambió durante la búsqueda. Vuelve a actualizar.",
    );
  }

  async function stepRefresh(repo: Repository, id: string) {
    async function readJob() {
      const current = await repo.job(id);
      if (!current) throw new HttpError(404, "La actualización no existe.");
      return current;
    }
    let job = await readJob();
    if (job.status === "completed" || job.status === "failed") return job;
    const acquired = await repo.acquireLease(id, dependencies.now());
    if (acquired === false) return readJob();
    const lease = acquired;
    // Another execution may have advanced the job between the read and claim.
    job = await readJob();
    if (job.status === "completed" || job.status === "failed") return job;

    async function pause(current: StoredJob, error: unknown) {
      const message =
        error instanceof HttpError
          ? error.message
          : "La actualización se ha interrumpido. Puedes reintentarlo sin perder tus datos.";
      const next: StoredJob = {
        ...current,
        retry_after_seconds: undefined,
        message,
      };
      if (error instanceof HttpError && error.status === 429) {
        next.status = "pending";
        next.retry_after_seconds = error.retryAfter ?? RIOT_RETRY_SECONDS;
      } else if (error instanceof HttpError && error.status === 401) {
        next.status = "pending";
        await settle(next);
        throw error;
      } else if (
        error instanceof RiotUnavailableError &&
        current.cursor < current.ids.length
      ) {
        next.detail_retries = (current.detail_retries ?? 0) + 1;
        next.status =
          next.detail_retries < MAX_DETAIL_ATTEMPTS ? "pending" : "failed";
        if (next.status === "pending")
          next.retry_after_seconds = RIOT_RETRY_SECONDS;
      } else {
        next.status = "failed";
      }
      if (next.status === "failed")
        next.errors = [...current.errors, { message }];
      return settle(next);
    }
    async function settle(next: StoredJob) {
      if (!(await repo.saveJob(next, lease, dependencies.now())))
        return readJob();
      return next;
    }
    const deferPublication = () =>
      settle({
        ...job,
        status: "pending",
        retry_after_seconds: 1,
        message:
          "El perfil cambió durante la actualización. Se retomará desde el último avance guardado.",
      });

    let client: MatchGateway;
    try {
      client = await gateway(repo);
    } catch (error) {
      return pause(job, error);
    }

    for (let count = 0; count < MAX_MATCHES_PER_STEP; count++) {
      if (dependencies.now() >= lease) return readJob();
      const revision = await repo.ingestionRevision();
      const role = trainingRole(await repo.context());
      const player = (await repo.player()) ?? job.player;
      const matchId = job.ids[job.cursor];
      if (!matchId) {
        // Jobs written before progress and match data shared a transaction can
        // already be at their final cursor while still awaiting completion.
        const completed: StoredJob = {
          ...job,
          player,
          status: "completed",
          retry_after_seconds: undefined,
        };
        if (
          !(await repo.publishRefreshResult(
            revision,
            completed,
            lease,
            dependencies.now,
          ))
        )
          return deferPublication();
        await observeRank(repo, client, player).catch(() => {});
        return completed;
      }
      let result: MatchResult;
      try {
        result = await acquireMatch(client, player, matchId, role);
      } catch (error) {
        return pause(job, error);
      }
      let confirmed: StoredJob | undefined;
      for (let attempt = 0; attempt < INGESTION_ATTEMPTS; attempt++) {
        if (dependencies.now() >= lease) return readJob();
        const expected =
          attempt === 0 ? revision : await repo.ingestionRevision();
        if (attempt > 0) {
          const latest = (await repo.player()) ?? player;
          if (
            latest.puuid !== player.puuid ||
            latest.platform !== player.platform ||
            trainingRole(await repo.context()) !== role
          )
            return deferPublication();
        }
        const evidence =
          result.kind === "saved"
            ? await repo.refreshMatchEvidence(result.detail)
            : undefined;
        const next = advanceJob(
          { ...job, player },
          result,
          evidence,
          role,
          count + 1 < MAX_MATCHES_PER_STEP,
        );
        if (
          await repo.publishRefreshResult(
            expected,
            next,
            lease,
            dependencies.now,
            evidence?.detail,
          )
        ) {
          confirmed = next;
          break;
        }
      }
      if (!confirmed) return deferPublication();
      job = confirmed;
      if (job.status === "completed") {
        await observeRank(repo, client, player).catch(() => {});
        return job;
      }
      if (job.status === "pending") return job;
    }
    return job;
  }
  return { startRefresh, stepRefresh, refreshRank };
}

const service = createRefreshService();
export const startRefresh = service.startRefresh;
export const stepRefresh = service.stepRefresh;
export const refreshRank = service.refreshRank;
