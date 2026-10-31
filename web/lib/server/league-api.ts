import { leagueSettingsSchema, type LeagueSettings } from "../domain/league.ts";
import { body, HttpError, json } from "./http.ts";
import { leagueStatus, type LeagueBridge } from "./league-bridge.ts";
import type { Repository } from "./repository.ts";

export interface LeagueDependencies {
  bridge: LeagueBridge;
  installation: Repository;
  account: Repository;
  defaultDirectory?: string;
}
export async function leagueSettings(
  deps: Pick<LeagueDependencies, "installation" | "defaultDirectory">,
): Promise<LeagueSettings> {
  const saved = await deps.installation.meta<LeagueSettings>("league_settings");
  const result = leagueSettingsSchema.safeParse(
    saved || { league_dir: deps.defaultDirectory || null },
  );
  return result.success ? result.data : { league_dir: null };
}
export async function handleLeagueApi(
  request: Request,
  path: string[],
  deps: LeagueDependencies,
) {
  const [resource, section, matchId, operation] = path;
  if (resource !== "league")
    throw new HttpError(404, "Ruta de League no encontrada.");
  if (section === "settings" && path.length === 2 && request.method === "PUT") {
    const result = leagueSettingsSchema.safeParse(await body(request));
    if (!result.success)
      throw new HttpError(
        400,
        "Indica una carpeta local de League válida o deja la detección automática.",
      );
    await deps.installation.setMeta("league_settings", result.data);
    return json(result.data);
  }
  const settings = await leagueSettings(deps);
  if (section === "settings" && path.length === 2 && request.method === "GET")
    return json(settings);
  if (section === "status" && path.length === 2 && request.method === "GET")
    return json(await leagueStatus(deps.bridge, settings.league_dir));
  // The stored match, scoped to the active training account, owns replay context.
  if (
    section === "replays" &&
    path.length === 4 &&
    request.method === "POST" &&
    ["availability", "download", "watch"].includes(operation)
  ) {
    const match = await deps.account.match(matchId);
    if (!match)
      throw new HttpError(
        404,
        "La partida no está disponible en este entrenamiento.",
      );
    const input = await body(request);
    if (
      !input ||
      typeof input !== "object" ||
      Array.isArray(input) ||
      Object.keys(input).length
    )
      throw new HttpError(400, "La solicitud de repetición debe estar vacía.");
    const context =
      operation !== "watch" &&
      typeof match.game_version === "string" &&
      typeof match.queue_id === "number"
        ? {
            game_version: match.game_version,
            queue_id: match.queue_id,
            ...(typeof match.game_end_timestamp === "number"
              ? { game_end: match.game_end_timestamp }
              : {}),
          }
        : undefined;
    return json(
      await deps.bridge.request(
        operation as "availability" | "download" | "watch",
        settings.league_dir,
        matchId,
        context,
      ),
      operation === "availability" ? 200 : 202,
    );
  }
  throw new HttpError(404, "Ruta de League no encontrada.");
}
