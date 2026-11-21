import { trainingRole } from "../domain/profiles.ts";
import type { JsonRecord, Player, RefreshJob } from "../domain/types.ts";
import { normalizeRankSnapshot } from "../domain/rank.ts";
import {
  normalizeMatch,
  preserveMatchEvidence,
  record,
} from "../domain/importer.ts";
import {
  normalizeRiotMatch,
  riotMatchRole,
} from "../domain/riot-normalizer.ts";
import type { Repository, StoredJob } from "./repository.ts";
import { RiotGateway, type RiotGatewayOptions } from "./riot.ts";
import { HttpError } from "./http.ts";
import { synchronizeRiotIdentity } from "./riot-identity.ts";

const PAGE_SIZE = 100;
const MAX_HISTORY_MATCHES = 1000;
const MAX_SAVED_TIMELINE_REPAIRS = 10;
const RANK_REQUEST_INTERVAL_MS = 60_000;
interface RefreshCoverage {
  scanned: number;
  boundary_found: boolean;
  exhausted: boolean;
  limit_reached: boolean;
  max_matches: number;
}
type CoveredJob = StoredJob & { coverage?: RefreshCoverage };
type MatchGateway = Pick<
  RiotGateway,
  "recent" | "detail" | "timeline" | "rank" | "resolveAccount"
>;
export interface RefreshDependencies {
  readKey: (repo: Repository) => Promise<string>;
  gateway: (key: string, options: RiotGatewayOptions) => MatchGateway;
  synchronizeIdentity: (
    repo: Repository,
    client: MatchGateway,
    key: string,
  ) => Promise<void>;
  now: () => number;
  uuid: () => string;
}

export function publicJob(job: StoredJob): RefreshJob {
  const { ids: _, cursor: __, player: ___, lease_until: ____, ...result } = job;
  return result;
}

/** Runtime credentials are loaded lazily so the deterministic core is testable. */
export function createRefreshService(
  overrides: Partial<RefreshDependencies> = {},
) {
  const dependencies: RefreshDependencies = {
    readKey: async () => {
      const { runtimeSecret } = await import("./resources.ts");
      const { riotKey } = await import("./riot-credentials.ts");
      return riotKey(runtimeSecret("RIOT_API_KEY"));
    },
    gateway: (key, options) => new RiotGateway(key, options),
    synchronizeIdentity: synchronizeRiotIdentity,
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
    const client = dependencies.gateway(key, requestOptions(repo));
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
  async function completeRefresh(
    repo: Repository,
    job: CoveredJob,
    client: MatchGateway,
  ) {
    await Promise.all([
      repo.setMeta("updated_at", timestamp()),
      ...(job.coverage ? [repo.setMeta("refresh_coverage", job.coverage)] : []),
      // Rank is optional for a match refresh. The direct endpoint reports errors.
      // Riot's 429 already persists a shared cooldown in the gateway.
      observeRank(repo, client, job.player).catch(() => {}),
    ]);
  }

  async function startRefresh(repo: Repository) {
    const active = await repo.activeJob();
    if (active) return active;
    const role = trainingRole(await repo.context());
    let player = await repo.player();
    if (!player)
      throw new HttpError(
        400,
        "Importa tu historial antes de actualizar las partidas.",
      );
    const client = await gateway(repo);
    player = (await repo.player())!;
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
    let message: string | undefined;
    if (coverage.limit_reached)
      message =
        "Cobertura parcial: se revisaron 1000 partidas sin encontrar una partida conocida. Riot puede no conservar todo el intervalo anterior.";
    else if (!coverage.boundary_found)
      message = `Se revisaron las ${coverage.scanned} partidas disponibles sin encontrar solapamiento con el historial guardado.`;
    const created = timestamp();
    const job: CoveredJob = {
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
      ...(message ? { message } : {}),
    };
    if (!ids.length) {
      await completeRefresh(repo, job, client);
      return job;
    }
    return repo.createJob(job);
  }

  async function stepRefresh(repo: Repository, id: string) {
    const job = (await repo.job(id)) as CoveredJob | null;
    if (!job) throw new HttpError(404, "La actualización no existe.");
    if (job.status === "completed" || job.status === "failed") return job;
    const lease = await repo.acquireLease(id);
    if (lease === false) return { ...job, status: "processing" as const };
    job.status = "processing";
    const role = trainingRole(await repo.context());
    let client: MatchGateway | undefined;
    try {
      // Key configuration and account synchronization can fail. Keep them here so a
      // claimed lease is always released through the persisted failed job.
      client = await gateway(repo);
      job.player = (await repo.player()) || job.player;
      for (let count = 0; count < 2 && job.cursor < job.ids.length; count++) {
        const matchId = job.ids[job.cursor];
        try {
          const raw = record(await client.detail(job.player, matchId));
          if (record(raw.metadata).matchId !== matchId)
            throw new HttpError(
              502,
              "La partida recibida no coincide con el match_id solicitado.",
            );
          const info = record(raw.info);
          if (!Array.isArray(info.participants))
            throw new HttpError(502, "Riot devolvió participantes inválidos.");
          const participant = (info.participants as JsonRecord[]).find(
            (value) => value.puuid === job.player.puuid,
          );
          if (!participant)
            throw new HttpError(502, "La partida no contiene al jugador.");
          let timeline: unknown = null;
          let timelineError: string | undefined;
          if (riotMatchRole(participant) === role) {
            try {
              timeline = await client.timeline(job.player, matchId);
            } catch (error) {
              if (
                error instanceof HttpError &&
                (error.status === 429 || error.status === 403)
              )
                throw error;
              timelineError =
                "Timeline temporalmente no disponible; se reintentará al refrescar.";
            }
          }
          const normalized = await normalizeRiotMatch(
            raw,
            timeline,
            job.player,
          );
          if (timelineError) normalized.timeline_error = timelineError;
          const previous = await repo.match(matchId);
          const detail = preserveMatchEvidence(
            previous,
            normalizeMatch(normalized, job.player),
          );
          await repo.saveMatch(detail);
          if (!previous) job.added++;
          if (
            !detail.data_quality.eligible_for_coaching ||
            detail.role !== role
          )
            job.skipped++;
          if (timelineError)
            job.errors.push({ match_id: matchId, message: timelineError });
        } catch (error) {
          if (
            error instanceof HttpError &&
            (error.status === 429 || error.status === 403)
          )
            throw error;
          job.errors.push({
            match_id: matchId,
            message:
              error instanceof HttpError
                ? error.message
                : "No se pudo actualizar esta partida; se conservarán los registros anteriores.",
          });
        }
        // A 429/key failure throws before advancing, so resuming retries exactly
        // the interrupted match while preserving every previously saved detail.
        job.cursor++;
        job.processed++;
        job.remaining = job.ids.length - job.cursor;
      }
      job.status = job.remaining ? "pending" : "completed";
      delete job.retry_after_seconds;
      if (
        !job.coverage?.limit_reached &&
        job.coverage?.boundary_found !== false
      )
        delete job.message;
    } catch (error) {
      if (error instanceof HttpError && error.status === 429) {
        job.status = "pending";
        job.retry_after_seconds = error.retryAfter || 5;
        job.message = error.message;
      } else {
        job.status = "failed";
        job.message =
          error instanceof HttpError
            ? error.message
            : "La actualización se ha interrumpido. Puedes reintentarlo sin perder tus datos.";
        job.errors.push({ message: job.message });
      }
    }
    if (!(await repo.saveJob(job, lease))) return (await repo.job(id)) || job;
    // Only the worker that committed its lease may publish completion metadata.
    if (job.status === "completed" && client)
      await completeRefresh(repo, job, client);
    return job;
  }
  return { startRefresh, stepRefresh, refreshRank };
}

const service = createRefreshService();
export const startRefresh = service.startRefresh;
export const stepRefresh = service.stepRefresh;
export const refreshRank = service.refreshRank;
