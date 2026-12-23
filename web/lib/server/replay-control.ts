import { connectionStatus } from "../domain/replay-control.ts";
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

export async function diagnoseReplay(
  request: Request,
  repo: Repository,
  id: string,
  check: (signal: AbortSignal) => Promise<unknown>,
) {
  await finishedMatch(repo, id);
  request.signal.throwIfAborted();
  const result = connectionStatus.safeParse(await check(request.signal));
  return json({ status: result.success ? result.data : "unavailable" });
}
