import type { Player } from "../domain/types.ts";
import { record } from "../domain/importer.ts";
import type { Repository } from "./repository.ts";
import type { RiotGateway } from "./riot.ts";
import { HttpError } from "./http.ts";

/** Riot encrypts PUUIDs per project; changing a key can change the same player's ID. */
export async function synchronizeRiotIdentity(
  repo: Repository,
  client: Pick<RiotGateway, "resolveAccount" | "detail">,
  key: string,
  hostedSync = false,
) {
  const fingerprint = Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)),
    ),
    (value) => value.toString(16).padStart(2, "0"),
  ).join("");
  if ((await repo.meta<string>("riot_identity_key_hash")) === fingerprint)
    return;
  const player = await repo.player();
  if (!player)
    throw new HttpError(
      400,
      "Añade una cuenta antes de actualizar el historial.",
    );
  const resolved = await client.resolveAccount(player.riot_id, player.platform);
  if (resolved.puuid !== player.puuid) {
    const known = (await repo.listMatches()).slice(0, 3);
    let verified = false;
    for (const match of known) {
      let raw;
      try {
        raw = record(await client.detail(hostedSync ? resolved : player, match.match_id));
      } catch (error) {
        if (error instanceof HttpError && (error.status === 404 || (hostedSync && error.status === 409))) continue;
        throw error;
      }
      const participants = record(raw.info).participants;
      const selected = Array.isArray(participants)
        ? participants.find(
            (value) => value?.participantId === match.participant_id,
          )
        : null;
      if (selected?.puuid !== resolved.puuid)
        throw new HttpError(
          409,
          "El identificador actual no corresponde al jugador de tus partidas guardadas. No se ha modificado el entrenamiento.",
        );
      verified = true;
      break;
    }
    if (!verified)
      throw new HttpError(
        409,
        "No hay una partida disponible para comprobar el cambio de identificador con Riot. Conservamos tu perfil y su historial de rango.",
      );
    const next: Player = {
      ...player,
      puuid: resolved.puuid,
      previous_puuids: [
        ...new Set([...(player.previous_puuids || []), player.puuid]),
      ]
        .filter((value) => value !== resolved.puuid)
        .slice(-32),
    };
    await repo.rebindPlayer(next, fingerprint);
  } else await repo.setMeta("riot_identity_key_hash", fingerprint);
}
