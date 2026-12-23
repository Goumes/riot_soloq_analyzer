import { z } from "zod";
import {
  connectionStatus,
  preparationStatus,
} from "../domain/replay-control.ts";
import {
  replayCommand,
  type ReplayCommand,
  type ReplayState,
} from "../domain/replay-control.ts";
import { body, HttpError, json } from "./http.ts";
import type { Repository } from "./repository.ts";

export interface ReplayRuntime {
  execute(
    target: { profile: string; match: string; duration: number },
    command: ReplayCommand,
    signal: AbortSignal,
  ): Promise<ReplayState | null>;
  readonly generation: number;
  reset(): void;
}

export async function controlReplay(
  request: Request,
  repo: Repository,
  id: string,
  runtime: ReplayRuntime,
  generation: number | undefined,
) {
  const input = replayCommand.safeParse(await body(request, 1024));
  if (!input.success)
    throw new HttpError(400, "Control de reproducción inválido.");
  const match = await finishedMatch(repo, id);
  if (
    input.data.action === "seek" &&
    input.data.time > match.game_duration_seconds
  )
    throw new HttpError(400, "El instante queda fuera de la partida.");
  if (generation !== runtime.generation)
    throw new HttpError(409, "La sesión de reproducción cambió.");
  try {
    return json(
      await runtime.execute(
        {
          profile: repo.profileId,
          match: id,
          duration: match.game_duration_seconds,
        },
        input.data,
        request.signal,
      ),
    );
  } catch {
    throw new HttpError(
      409,
      "No se pudo verificar la repetición. Comprueba la partida y la conexión o continúa manualmente.",
    );
  }
}

async function finishedMatch(repo: Repository, id: string) {
  const match = await repo.match(id);
  if (
    !match ||
    match.match_id !== id ||
    !Number.isSafeInteger(match.game_start_timestamp) ||
    match.game_start_timestamp <= 0 ||
    !Number.isFinite(match.game_duration_seconds) ||
    match.game_duration_seconds <= 0 ||
    match.game_start_timestamp + match.game_duration_seconds * 1000 > Date.now()
  )
    throw new HttpError(409, "Selecciona una partida terminada de tu perfil.");
  return match;
}

const preparation = z
  .object({
    action: z.enum(["start", "finish", "launch"]),
    token: z.string().uuid(),
  })
  .strict();

export interface ReplaySettings {
  readonly generation: number;
  execute(
    target: {
      profile: string;
      match: string;
      platform?: string;
      riotId?: string;
      version?: unknown;
      gameType?: unknown;
      queue?: unknown;
      end?: unknown;
    },
    command: z.infer<typeof preparation>,
    signal: AbortSignal,
    generation: number,
  ): Promise<unknown>;
  reset(): Promise<unknown>;
}

export async function prepareReplay(
  request: Request,
  repo: Repository,
  id: string,
  runtime: {
    diagnostic?: (
      signal: AbortSignal,
      target: { profile: string; match: string },
    ) => Promise<unknown>;
    settings?: ReplaySettings;
    generation?: number;
  },
) {
  const data = await body(request, 128);
  const input = preparation.safeParse(data);
  const { diagnostic, settings, generation } = runtime;
  if (
    diagnostic ? !z.object({}).strict().safeParse(data).success : !input.success
  )
    throw new HttpError(400, "Solicitud de preparación inválida.");
  if (!input.success || input.data.action !== "finish") {
    await finishedMatch(repo, id);
    request.signal.throwIfAborted();
  }
  if (diagnostic) {
    if (settings && settings.generation !== generation)
      throw new HttpError(409, "La sesión de revisión cambió.");
    const result = connectionStatus.safeParse(
      await diagnostic(request.signal, { profile: repo.profileId, match: id }),
    );
    if (settings && settings.generation !== generation)
      throw new HttpError(409, "La sesión de revisión cambió.");
    return json({ status: result.success ? result.data : "unavailable" });
  }
  if (
    !settings ||
    !input.success ||
    generation === undefined ||
    generation !== settings.generation
  )
    throw new HttpError(409, "La sesión de revisión cambió.");
  const target = { profile: repo.profileId, match: id };
  if (input.data.action === "launch") {
    const [player, match] = await Promise.all([repo.player(), repo.match(id)]);
    if (
      !player ||
      !match ||
      match.match_id !== id ||
      !id.startsWith(player.platform.toUpperCase() + "_") ||
      generation !== settings.generation
    )
      throw new HttpError(409, "No se pudo confirmar la cuenta y la partida.");
    request.signal.throwIfAborted();
    Object.assign(target, {
      platform: player.platform,
      riotId: player.riot_id,
      version: match.game_version,
      gameType: match.game_type,
      queue: match.queue_id,
      end: match.game_end_timestamp,
    });
  }
  const result = preparationStatus.safeParse(
    await settings.execute(target, input.data, request.signal, generation),
  );
  return json({ status: result.success ? result.data : "unavailable" });
}
