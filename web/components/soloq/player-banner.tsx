"use client";
import { useState } from "react";
import { ArrowUpRight, Crosshair, Swords } from "lucide-react";
import { profileIconUrl, riotAssetUrl, useAssetVersion } from "@/lib/client/assets";
import { useWorkspaceState } from "@/lib/client/workspace";
import { playerBanner } from "@/lib/domain/player-banner";
import { roleLabel } from "@/lib/domain/profiles";
import { rankLabel, rankTrajectory } from "@/lib/domain/rank";
import {
  Badge,
  Button,
  Champion,
  RankEmblem,
  date,
  type ViewProps,
} from "./shared";

export function PlayerBanner({
  data,
  champion,
  navigate,
}: Pick<ViewProps, "data" | "navigate"> & { champion?: string }) {
  const identity = playerBanner(data, champion);
  const [failed, setFailed] = useState<string | null>(null);
  const [failedIcon, setFailedIcon] = useState<string | null>(null);
  const [, setEvolutionGoal] = useWorkspaceState("evolution.goalId", "auto");
  const version = useAssetVersion();
  const splash = identity.splash ? riotAssetUrl(new URL(identity.splash).pathname) : null;
  const avatar = profileIconUrl(version, identity.profileIconId);
  const observed = rankTrajectory(data.rank_history, data.player?.platform, {
    queue: "RANKED_SOLO_5x5",
    range: "all",
    season: "all",
  }).latest;
  const name = data.player!.riot_id.split("#")[0];
  const rankTarget = data.context?.player_profile.target_rank;
  return (
    <section className="player-banner" aria-label="Tu perfil de jugador">
      {splash && failed !== splash && (
        <img
          className="player-banner-art"
          src={splash}
          alt=""
          aria-hidden="true"
          decoding="async"
          fetchPriority="high"
          onError={() => setFailed(splash)}
        />
      )}
      <div className="player-banner-content">
        <div className="player-banner-avatar">
          {avatar && avatar !== failedIcon ? (
            <img
              src={avatar}
              alt=""
              className="player-profile-icon"
              onError={() => setFailedIcon(avatar)}
            />
          ) : identity.champion ? (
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
                <Crosshair size={14} aria-hidden="true" /> Meta{" "}
                <strong>{rankTarget}</strong>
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
        <div className="player-banner-actions">
          {observed?.position && (
            <button
              type="button"
              className="player-rank"
              onClick={() => {
                setEvolutionGoal("general");
                navigate("evolution");
              }}
            >
              <RankEmblem tier={observed.position.tier} />
              <span>
                <small>Último Solo/Dúo</small>
                <strong>
                  {rankLabel(observed.position)} ·{" "}
                  {observed.position.leaguePoints} LP
                </strong>
              </span>
              <ArrowUpRight size={14} aria-hidden="true" />
            </button>
          )}
          <Button
            variant="secondary"
            className="player-banner-edit"
            onClick={() => navigate("data")}
          >
            Editar perfil <ArrowUpRight size={15} />
          </Button>
        </div>
      </div>
    </section>
  );
}
