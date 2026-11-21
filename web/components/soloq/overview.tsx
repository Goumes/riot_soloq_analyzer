"use client";
import {
  ArrowRight,
  BookOpen,
  MessageSquareText,
  Swords,
  Target,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useWorkspaceState } from "@/lib/client/workspace";
import { goalProgress } from "@/lib/domain/analytics";
import {
  activeTrainingGoals,
  evolutionModel,
  metricTrajectory,
} from "@/lib/domain/evolution";
import { roleLabel } from "@/lib/domain/profiles";
import { reviewDefinition } from "@/lib/domain/training-review";
import type { Goal, MatchSummary } from "@/lib/domain/types";
import { CoachReviewAction } from "./coach-review-action";
import { PlayerBanner } from "./player-banner";
import {
  axisStyle,
  Badge,
  Button,
  chartTooltip,
  date,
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

export function Dashboard({
  data,
  navigate,
  openMatch,
  addAccount,
  refreshHistory,
  historyLoading,
}: ViewProps) {
  const [, setEvolutionGoal] = useWorkspaceState("evolution.goalId", "auto");
  const goals = activeTrainingGoals(data);
  const priority =
    goals.find((goal) => goalProgress(goal, data.matches).review_due) ||
    goals[0];
  const model = evolutionModel(
    data,
    { champion: "all", patch: "all", size: 5, metric: "auto", mode: "median" },
    priority?.id,
  );
  const recent = model.all.slice(0, 10);
  const reviewed = new Set(
    data.annotations
      .filter((note) =>
        recent.some((match) => match.match_id === note.match_id),
      )
      .map((note) => note.match_id),
  ).size;
  const trajectory = metricTrajectory(model.matches, model.selected, 10);
  const chart = trajectory.points;
  const hasGoalMetric =
    priority &&
    reviewDefinition(priority).sections.some(
      (section) => section.kind === "metrics",
    );
  const currentProgress = priority ? goalProgress(priority, model.all) : null;
  const showEvolution = () => {
    setEvolutionGoal(priority?.id || "general");
    navigate("evolution");
  };
  return (
    <div className="dashboard-view">
      {data.player ? (
        <PlayerBanner
          data={data}
          champion={priority?.champion}
          navigate={navigate}
        />
      ) : (
        <Heading
          eyebrow="TU ENTRENAMIENTO DE HOY"
          title="Tu espacio de entrenamiento"
          description="Una decisión para practicar. Datos y reflexiones para revisarla."
        />
      )}
      {!data.player ? (
        <Panel>
          <Empty
            icon={<Target />}
            title="Prepara tu primer entrenamiento"
            description="Añade una cuenta de Riot o importa tu copia de datos. Cada cuenta conserva su propio plan, historial y conversaciones."
            action={
              <div className="evolution-next-actions">
                <Button onClick={addAccount || (() => navigate("data"))}>
                  Añadir cuenta
                </Button>
                <Button variant="secondary" onClick={() => navigate("data")}>
                  Importar mis datos
                </Button>
              </div>
            }
          />
        </Panel>
      ) : (
        <>
          <section
            className="training-next-step"
            aria-label="Tu siguiente paso"
          >
            <div className="training-next-heading">
              <Target size={20} />
              <span>
                {currentProgress?.review_due
                  ? "TU BLOQUE ESTÁ LISTO PARA REVISAR"
                  : priority
                    ? "TU SIGUIENTE PARTIDA"
                    : "ELIGE QUÉ QUIERES ENTRENAR"}
              </span>
              {data.context?.player_profile.target_rank && (
                <Badge>Meta: {data.context.player_profile.target_rank}</Badge>
              )}
            </div>
            <h2>{priority?.focus || "Empieza con una decisión concreta"}</h2>
            <p>
              {priority?.exercise ||
                "Define qué practicarás y cuándo lo revisarás. Las estadísticas te darán contexto; tus notas permitirán valorar la decisión."}
            </p>
            <div className="evolution-next-actions">
              {priority && model.matches.length ? (
                <CoachReviewAction
                  goal={priority}
                  matchIds={
                    currentProgress?.review_batch_match_ids.length
                      ? currentProgress.review_batch_match_ids
                      : model.matches.slice(0, 5).map((match) => match.match_id)
                  }
                  navigate={navigate}
                  label={
                    currentProgress?.review_due
                      ? "Revisar mi bloque"
                      : "Preparar sesión con el coach"
                  }
                />
              ) : (
                <Button onClick={() => navigate("plan")}>
                  <Target size={16} />
                  {priority ? "Ver mi plan" : "Definir mi primer objetivo"}
                </Button>
              )}
              <Button variant="ghost" onClick={() => navigate("evolution")}>
                Ver mi evolución <ArrowRight size={16} />
              </Button>
            </div>
          </section>
          <div className="section-caption">
            <span>CONTEXTO DE TUS ÚLTIMAS PARTIDAS</span>
            <span>
              {recent.length} partidas de {roleLabel(model.role)}
            </span>
          </div>
          <div className="stats-grid dashboard-context-stats">
            <Stat
              label="PARTIDAS JUGADAS"
              value={String(recent.length)}
              note="Últimas diez del rol de entrenamiento"
            />
            <Stat
              label="PARTIDAS CON NOTAS"
              value={String(reviewed)}
              suffix={recent.length ? ` / ${recent.length}` : undefined}
              note="Una nota no confirma por sí sola el ejercicio"
            />
            <Stat
              label="VICTORIAS"
              value={
                recent.length
                  ? number(
                      (recent.filter((match) => match.win).length /
                        recent.length) *
                        100,
                      0,
                    )
                  : "—"
              }
              suffix={recent.length ? "%" : undefined}
              note="Contexto de resultados, no medida de aprendizaje"
            />
          </div>
          <div className="dashboard-columns">
            <Panel>
              <PanelTitle
                title="Tu plan en práctica"
                action={
                  <button
                    className="text-link"
                    onClick={() => navigate("plan")}
                  >
                    Ver plan <ArrowRight size={14} />
                  </button>
                }
              />
              {goals.length ? (
                <div className="dashboard-goals">
                  {goals.slice(0, 2).map((goal) => (
                    <DashboardGoal
                      key={goal.id}
                      goal={goal}
                      matches={model.all}
                      onOpen={() => {
                        setEvolutionGoal(goal.id);
                        navigate("evolution");
                      }}
                    />
                  ))}
                  {goals.length > 2 && (
                    <button
                      className="text-link"
                      onClick={() => navigate("plan")}
                    >
                      Ver los {goals.length} objetivos de este rol
                    </button>
                  )}
                </div>
              ) : (
                <Empty
                  icon={<Target />}
                  title="Todavía no hay un objetivo activo"
                  description="Elige una habilidad y un ejercicio que puedas observar en tus partidas."
                  action={
                    <Button
                      variant="secondary"
                      onClick={() => navigate("plan")}
                    >
                      Crear mi primer objetivo
                    </Button>
                  }
                />
              )}
            </Panel>
            <Panel>
              <PanelTitle
                title={
                  hasGoalMetric
                    ? "Una señal de tu objetivo"
                    : priority
                      ? "Contexto general de tus partidas"
                      : "Un punto de partida"
                }
                subtitle={model.selected.label}
                action={
                  <button className="text-link" onClick={showEvolution}>
                    Explorar <ArrowRight size={14} />
                  </button>
                }
              />
              {trajectory.constant ? (
                <div className="trend-constant">
                  <strong>
                    {number(trajectory.value, 2)}{" "}
                    <small>{model.selected.unit}</small>
                  </strong>
                  <p>
                    El mismo valor en las {trajectory.valid} partidas con datos.
                    No hay una variación que interpretar; puedes consultar cada
                    partida en Evolución.
                  </p>
                </div>
              ) : trajectory.valid >= 2 ? (
                <>
                  <div
                    className="chart-container small"
                    role="img"
                    aria-label={`Últimas partidas: ${model.selected.label}. Consulta los valores y las partidas en Evolución.`}
                  >
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={chart}
                        margin={{ top: 15, right: 8, bottom: 0, left: -15 }}
                        onClick={(state) => {
                          const point = chart.find(
                            (point) =>
                              point.index === Number(state?.activeLabel),
                          );
                          if (point) openMatch(point.match.match_id);
                        }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 5"
                          stroke="#314150"
                          vertical={false}
                        />
                        <XAxis
                          dataKey="index"
                          tick={axisStyle}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          tick={axisStyle}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          {...chartTooltip}
                          formatter={(value) => [
                            value == null
                              ? "Sin dato"
                              : number(Number(value), 2),
                            model.selected.unit,
                          ]}
                          labelFormatter={(index) => {
                            const point = chart.find(
                              (point) => point.index === Number(index),
                            );
                            return point
                              ? `${point.match.champion} · ${date(point.match.game_start_timestamp)}`
                              : "";
                          }}
                        />
                        <Area
                          type="linear"
                          dataKey="value"
                          stroke="#84cdb5"
                          fill="#84cdb514"
                          strokeWidth={2}
                          connectNulls={false}
                          isAnimationActive={false}
                          dot={{ r: 3, fill: "#10232b" }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                  <p className="evolution-context-note">
                    {model.selected.description}
                  </p>
                </>
              ) : (
                <Empty
                  icon={<BookOpen />}
                  title="Aún falta historial para esta señal"
                  description="No dibujamos una tendencia con un solo dato ni sustituimos los datos ausentes por ceros."
                  action={
                    <Button
                      variant="secondary"
                      onClick={() =>
                        navigate(model.all.length ? "evolution" : "data")
                      }
                    >
                      {model.all.length
                        ? "Revisar mis datos"
                        : "Añadir partidas"}
                    </Button>
                  }
                />
              )}
            </Panel>
          </div>
          <Panel>
            <PanelTitle
              title="Tus últimas partidas"
              subtitle="Abre una partida para revisar una decisión y vincularla a tu objetivo."
              action={
                <button
                  className="text-link"
                  onClick={() => navigate("matches")}
                >
                  Ver historial <ArrowRight size={14} />
                </button>
              }
            />
            {recent.length ? (
              <div className="match-list">
                {recent.slice(0, 4).map((match) => (
                  <MatchRow
                    key={match.match_id}
                    match={match}
                    onOpen={openMatch}
                    compact
                  />
                ))}
              </div>
            ) : (
              <Empty
                icon={<Swords />}
                title="Todavía no hay partidas de este rol"
                description="Añade partidas o comprueba el rol del entrenamiento. El historial de otros roles se conserva en Mis partidas."
                action={
                  !data.matches.length &&
                  data.settings.riot_key_configured &&
                  refreshHistory ? (
                    <Button onClick={refreshHistory} disabled={historyLoading}>
                      {historyLoading
                        ? "Actualización en curso"
                        : "Traer mis partidas"}
                    </Button>
                  ) : (
                    <Button
                      onClick={() =>
                        navigate(data.matches.length ? "matches" : "data")
                      }
                    >
                      {data.matches.length
                        ? "Ver mi historial"
                        : "Conectar datos"}
                    </Button>
                  )
                }
              />
            )}
          </Panel>
          {model.reviewMatch && (
            <div className="dashboard-review-link">
              <MessageSquareText size={18} />
              <span>Completa los datos con tu punto de vista.</span>
              <button
                className="text-link"
                onClick={() =>
                  openMatch(model.reviewMatch!.match_id, {
                    tab: "review",
                    ...(priority ? { goalId: priority.id } : {}),
                  })
                }
              >
                Guardar una reflexión <ArrowRight size={14} />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
function DashboardGoal({
  goal,
  matches,
  onOpen,
}: {
  goal: Goal;
  matches: MatchSummary[];
  onOpen: () => void;
}) {
  const progress = goalProgress(goal, matches);
  return (
    <article className="dashboard-goal">
      <div>
        <h3>{goal.focus}</h3>
        <Badge tone={progress.review_due ? "gold" : "muted"}>
          {progress.review_due ? "Revisión pendiente" : "En práctica"}
        </Badge>
      </div>
      <p>{goal.exercise || "Añade un ejercicio concreto en el plan."}</p>
      <div className="dashboard-goal-progress">
        <span>
          {progress.count === null
            ? "Falta fecha de inicio"
            : `${progress.count} partidas jugadas${goal.review_after_games ? ` de ${goal.review_after_games}` : ""}`}
        </span>
        <button className="text-link" onClick={onOpen}>
          Ver evidencias <ArrowRight size={14} />
        </button>
      </div>
      {goal.review_after_games && progress.count !== null && (
        <Progress
          value={((progress.count || 0) / goal.review_after_games) * 100}
        />
      )}
    </article>
  );
}
