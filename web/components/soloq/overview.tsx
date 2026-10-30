"use client";
import { trainingRole, roleLabel } from "@/lib/domain/profiles";
import { championArtwork } from "@/lib/client/assets";
import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Crosshair,
  Layers3,
  MessageSquareText,
  Shield,
  Sparkles,
  Swords,
  Target,
  TrendingUp,
} from "lucide-react";
import { goalProgress } from "@/lib/domain/analytics";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  average,
  Badge,
  Button,
  chartTooltip,
  axisStyle,
  eligible,
  Empty,
  Heading,
  MatchRow,
  number,
  Panel,
  PanelTitle,
  Progress,
  Stat,
  type ViewProps,
} from "./shared";
import type { Goal, MatchSummary } from "@/lib/domain/types";

export function goalCount(goal: Goal, matches: MatchSummary[]) {
  return goalProgress(goal, matches).count;
}
export function Dashboard(props: ViewProps) {
  const { data, navigate, openMatch } = props;
  const matches = eligible(data.matches, trainingRole(data.context));
  const recent = matches.slice(0, 10);
  const artwork =
    championArtwork(data.context?.player_profile.primary_champion) ||
    championArtwork(recent[0]?.champion);
  const [failedArtwork, setFailedArtwork] = useState<string | null>(null);
  const goals =
    data.context?.active_goals.filter((g) => g.status === "active") || [];
  const winrate = recent.length
    ? (100 * recent.filter((m) => m.win).length) / recent.length
    : null;
  const player = data.player?.riot_id?.split("#")[0] || "jugador";
  const target =
    data.context?.player_profile.target_rank || "tu siguiente nivel";
  const chart = recent
    .slice()
    .reverse()
    .map((m, i) => ({
      partida: `${i + 1}`,
      cs: m.cs_per_min,
      champion: m.champion,
    }));
  const reviewed = recent.filter((m) =>
    data.annotations.some((a) => a.match_id === m.match_id),
  ).length;
  return (
    <>
      <Heading
        eyebrow="TU PROGRESO EMPIEZA AQUÍ"
        title={`Vamos a por más, ${player}.`}
        description="Una intención para cada partida. Un aprendizaje para la siguiente."
        action={
          <Button variant="secondary" onClick={() => navigate("coach")}>
            <MessageSquareText size={16} />
            Preparar sesión con el coach
            <ArrowUpRight size={15} />
          </Button>
        }
      />
      <section className="training-hero">
        <div className="hero-grid" />
        <div className="hero-content">
          <div className="hero-kicker">
            <span className="live-dot" /> TU CAMINO A{" "}
            {String(target).toUpperCase()}
          </div>
          <h2>
            Juega con intención.
            <br />
            <span>Mejora con cada decisión.</span>
          </h2>
          <p>
            {goals.length
              ? `Tienes ${goals.length} focos activos. Concéntrate en una decisión, observa qué ocurre y revísala con tu coach.`
              : "Define tu primer foco de entrenamiento y convierte tus partidas en un plan de mejora."}
          </p>
          <div className="hero-actions">
            <Button onClick={() => navigate("plan")}>
              <Target size={16} />
              Ver mi plan de entrenamiento
              <ArrowRight size={16} />
            </Button>
            <span>
              <Shield size={14} />
              SoloQ · {roleLabel(trainingRole(data.context))}
            </span>
          </div>
        </div>
        <div className="hero-art" aria-hidden="true">
          {/* Riot hosts this decorative artwork; the local app has no image optimization service. */}
          {artwork && failedArtwork !== artwork && (
            // eslint-disable-next-line @next/next/no-img-element -- Riot hosts this artwork directly.
            <img
              src={artwork}
              alt=""
              onError={() => setFailedArtwork(artwork)}
            />
          )}
          <div className="hero-art-overlay" />
          <div className="hero-rank">
            <div className="rank-orbit">
              <Swords size={32} />
            </div>
            <span>OBJETIVO PERSONAL</span>
            <strong>{String(target)}</strong>
            <small>El siguiente paso lo entrenas hoy</small>
          </div>
        </div>
      </section>
      <div className="section-caption">
        <span>
          <span className="live-dot mint" /> TU BLOQUE ACTUAL
        </span>
        <span>
          Últimas {recent.length} partidas{" "}
          {roleLabel(trainingRole(data.context))}{" "}
          <span className="subtle">· SoloQ</span>
        </span>
      </div>
      <div className="stats-grid">
        <Stat
          label="VICTORIAS"
          value={number(winrate, 0)}
          suffix="%"
          note={`${recent.filter((m) => m.win).length} de ${recent.length} partidas`}
        />
        <Stat
          label="FARM POR MINUTO"
          value={number(average(recent, (m) => m.cs_per_min))}
          note="CS / min · media del bloque"
        />
        <Stat
          label="DAÑO POR MINUTO"
          value={number(
            average(recent, (m) => m.damage_per_min),
            0,
          )}
          note="Daño a campeones · media"
        />
        <Stat
          label="PARTIDAS REVISADAS"
          value={String(reviewed)}
          suffix={`/ ${recent.length}`}
          note="Con reflexión o nota guardada"
        />
      </div>
      <div className="dashboard-columns">
        <Panel className="training-panel">
          <PanelTitle
            title="Tu foco de entrenamiento"
            subtitle="Menos objetivos. Más intención."
            action={
              <button className="text-link" onClick={() => navigate("plan")}>
                Ver plan
                <ArrowRight size={14} />
              </button>
            }
          />
          {goals.length ? (
            <div className="focus-list">
              {goals.slice(0, 2).map((goal, index) => {
                const count = goalCount(goal, matches);
                const total = goal.review_after_games || 5;
                return (
                  <div className="focus-card" key={goal.id}>
                    <div className={`focus-icon ${index === 1 ? "blue" : ""}`}>
                      {index === 0 ? (
                        <Shield size={19} />
                      ) : (
                        <Crosshair size={19} />
                      )}
                    </div>
                    <div className="focus-body">
                      <div className="focus-meta">
                        <span>FOCO {String(index + 1).padStart(2, "0")}</span>
                        <Badge
                          tone={
                            count !== null && count >= total ? "gold" : "mint"
                          }
                        >
                          {count !== null && count >= total
                            ? "Listo para revisar"
                            : "En entrenamiento"}
                        </Badge>
                      </div>
                      <h3>{goal.focus}</h3>
                      <p>
                        {goal.exercise ||
                          "Define un ejercicio concreto para aplicar en tus próximas partidas."}
                      </p>
                      <div className="focus-footer">
                        <span>
                          {goal.champion || "Todos los campeones"} <i>·</i>{" "}
                          {count ?? "—"} de {total} partidas
                        </span>
                        <button
                          className="icon-link"
                          onClick={() => navigate("plan")}
                          aria-label={`Abrir objetivo ${goal.focus}`}
                        >
                          <ArrowUpRight size={17} />
                        </button>
                      </div>
                      <Progress
                        value={count === null ? 0 : (100 * count) / total}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <Empty
              icon={<Target />}
              title="Un objetivo marca el comienzo"
              description="Elige una habilidad y una decisión que quieras practicar."
              action={
                <Button onClick={() => navigate("plan")}>
                  Crear mi primer objetivo
                </Button>
              }
            />
          )}
          <div className="practice-tip">
            <Sparkles size={16} />
            <p>
              <strong>Antes de entrar en cola</strong> Elige un foco. Después de
              jugar, guarda una decisión que quieras revisar.
            </p>
          </div>
        </Panel>
        <Panel className="rhythm-panel">
          <PanelTitle
            title="La constancia se construye"
            subtitle="Tu economía en las últimas partidas"
            action={
              <span className="chart-key">
                <i />
                CS / min
              </span>
            }
          />
          <div className="mini-chart-head">
            <strong>
              {number(average(recent, (m) => m.cs_per_min))}
              <small> CS / min</small>
            </strong>
            <Badge>Últimas {recent.length}</Badge>
          </div>
          {chart.length ? (
            <div className="chart-container small">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={chart}
                  margin={{ top: 20, right: 8, bottom: 0, left: -25 }}
                >
                  <defs>
                    <linearGradient id="csGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="0%"
                        stopColor="#6fc5ad"
                        stopOpacity={0.22}
                      />
                      <stop offset="100%" stopColor="#6fc5ad" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 5"
                    stroke="#26313d"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="partida"
                    tick={axisStyle}
                    axisLine={false}
                    tickLine={false}
                    dy={8}
                  />
                  <YAxis tick={axisStyle} axisLine={false} tickLine={false} />
                  <Tooltip
                    {...chartTooltip}
                    formatter={(value) => [
                      number(Number(value), 2),
                      "CS / min",
                    ]}
                    labelFormatter={(label) => `Partida ${label}`}
                  />
                  <Area
                    type="monotone"
                    dataKey="cs"
                    stroke="#7cd3b8"
                    strokeWidth={2.3}
                    fill="url(#csGradient)"
                    dot={{
                      r: 3,
                      fill: "#0d1822",
                      stroke: "#7cd3b8",
                      strokeWidth: 2,
                    }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="chart-empty">
              Importa partidas para ver tu evolución.
            </div>
          )}
          <div className="chart-footnote">
            <TrendingUp size={15} />
            <p>
              Busca consistencia, no una partida perfecta.
              <br />
              <span>
                Cada punto representa una partida, en orden cronológico.
              </span>
            </p>
          </div>
        </Panel>
      </div>
      <div className="dashboard-bottom">
        <Panel className="recent-panel">
          <PanelTitle
            title="Tus últimas partidas"
            subtitle="El siguiente aprendizaje puede estar aquí."
            action={
              <button className="text-link" onClick={() => navigate("matches")}>
                Ver historial
                <ArrowRight size={14} />
              </button>
            }
          />
          {recent.length ? (
            <div className="match-list">
              {recent.slice(0, 4).map((m) => (
                <MatchRow
                  key={m.match_id}
                  match={m}
                  onOpen={openMatch}
                  compact
                />
              ))}
            </div>
          ) : (
            <Empty
              icon={<Swords />}
              title="Tu historial comienza aquí"
              description="Importa un JSON del analizador o conecta Riot para traer tus últimas partidas."
              action={
                <Button onClick={() => navigate("data")}>Conectar datos</Button>
              }
            />
          )}
        </Panel>
        <Panel className="coach-prompt">
          <div className="coach-spark">
            <Sparkles size={23} />
          </div>
          <span className="eyebrow">TU COMPAÑERO DE REVISIÓN</span>
          <h2>
            Una buena pregunta
            <br />
            cambia la siguiente partida.
          </h2>
          <p>
            Comparte tus objetivos, momentos clave y reflexiones con tu coach de
            IA. Mantén el contexto entre sesiones.
          </p>
          <Button variant="secondary" onClick={() => navigate("coach")}>
            Preparar contexto para el coach
            <ArrowUpRight size={16} />
          </Button>
          <div className="coach-prompt-footer">
            <span className="live-dot mint" />
            {data.sessions.length} sesiones guardadas <i>·</i> Contexto
            persistente
          </div>
        </Panel>
      </div>
      <div className="source-note">
        <Layers3 size={13} />
        <span>
          {matches.length} partidas {roleLabel(trainingRole(data.context))}{" "}
          elegibles · {data.matches.filter((m) => m.timeline_available).length}{" "}
          con timeline · Las observaciones necesitan contexto antes de
          convertirse en conclusiones.
        </span>
      </div>
    </>
  );
}
