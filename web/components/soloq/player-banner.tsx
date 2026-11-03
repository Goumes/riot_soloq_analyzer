"use client";
import { useState } from "react";
import { ArrowUpRight, Swords } from "lucide-react";
import { playerBanner } from "@/lib/domain/player-banner";
import { roleLabel } from "@/lib/domain/profiles";
import { Badge, Button, Champion, date, type ViewProps } from "./shared";

export function PlayerBanner({
  data,
  champion,
  navigate,
}: Pick<ViewProps, "data" | "navigate"> & { champion?: string }) {
  const identity = playerBanner(data, champion);
  const [failed, setFailed] = useState<string | null>(null);
  const name = data.player!.riot_id.split("#")[0];
  const rankTarget = data.context?.player_profile.target_rank;
  return (
    <section className="player-banner" aria-label="Tu perfil de jugador">
      {identity.splash && failed !== identity.splash && (
        // eslint-disable-next-line @next/next/no-img-element -- Official Data Dragon splash, used as decorative artwork.
        <img
          className="player-banner-art"
          src={identity.splash}
          alt=""
          aria-hidden="true"
          decoding="async"
          fetchPriority="high"
          onError={() => setFailed(identity.splash)}
        />
      )}
      <div className="player-banner-content">
        <div className="player-banner-avatar">
          {identity.champion ? (
            <Champion name={identity.champion} size={88} />
          ) : (
            <Swords size={38} />
          )}
        </div>
        <div className="player-banner-identity">
          <p className="player-banner-eyebrow">
            TU ESPACIO DE ENTRENAMIENTO
            {identity.profile ? ` · ${identity.profile}` : ""}
          </p>
          <h1>{name}</h1>
          <div className="player-banner-details">
            <Badge>
              <Swords size={13} />
              {roleLabel(identity.role)}
            </Badge>
            <span>{data.player!.riot_id}</span>
            <span>{data.player!.platform.toUpperCase()}</span>
          </div>
          {identity.champion ? (
            <p className="player-banner-champion">
              <strong>{identity.champion}</strong>
              <span>{identity.source}</span>
            </p>
          ) : (
            <p className="player-banner-champion">
              Tu campeón aparecerá al configurar tu perfil o incorporar partidas
              de este rol.
            </p>
          )}
          <div className="player-banner-context">
            {rankTarget && (
              <span>
                Tu meta: <strong>{rankTarget}</strong>
              </span>
            )}
            {identity.latest && (
              <span>
                Última partida de {roleLabel(identity.role)} ·{" "}
                {date(identity.latest)}
              </span>
            )}
          </div>
        </div>
        <Button
          variant="secondary"
          className="player-banner-edit"
          onClick={() => navigate("data")}
        >
          Editar perfil <ArrowUpRight size={15} />
        </Button>
      </div>
    </section>
  );
}
