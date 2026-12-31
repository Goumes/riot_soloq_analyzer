"use client";
import { ContextChat } from "./coach-chat";
import { Discovery, QuickPractice, TrainingTurn } from "./personal-home";
import { AgreementSummary } from "./agreement-summary";
import {
  ArrowRight,
  MessageSquareText,
  NotebookPen,
  Swords,
  Target,
  Trophy,
} from "lucide-react";
import { useWorkspaceState } from "@/lib/client/workspace";
import { reviewSelection } from "@/lib/domain/personal-progress";
import { goalProgress } from "@/lib/domain/analytics";
import {
  activeTrainingGoals,
  DEFAULT_EVOLUTION_FILTERS,
  evolutionModel,
} from "@/lib/domain/evolution";
import { roleLabel } from "@/lib/domain/profiles";
import { reviewDefinition } from "@/lib/domain/training-review";
import type { Goal, MatchSummary } from "@/lib/domain/types";
import { CoachReviewAction } from "./coach-review-action";
import { PlayerBanner } from "./player-banner";
import {
  date,
  Badge,
  Button,
  Empty,
  Field,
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
  notify,
  data,
  navigate,
  openMatch,
  addAccount,
  refreshHistory,
  historyLoading,
  reload,
}: ViewProps) {
  const [, setEvolutionGoal] = useWorkspaceState("evolution.goalId", "auto");
  const goals = activeTrainingGoals(data);
  const home = { data, navigate, reload, openMatch };
  const [selected, choose] = useWorkspaceState(
    "evolution.trainingGoalId",
    "auto",
  );
  const [reviewedSessions] = useWorkspaceState("training.reviewed", {});
  const priority =
    goals.length === 1 ? goals[0] : goals.find((g) => g.id === selected);
  const model = evolutionModel(data, DEFAULT_EVOLUTION_FILTERS, priority?.id);
  const recent = model.all.slice(0, 10);
  const reviewed = new Set(
    data.annotations
      .filter((note) =>
        recent.some((match) => match.match_id === note.match_id),
      )
      .map((note) => note.match_id),
  ).size;
  const showMetric =
    !priority ||
    reviewDefinition(priority).sections.some(
      (section) => section.kind === "metrics",
    );
  const currentProgress = model.practice;
  const [omitted, setOmitted] = useWorkspaceState("training.omitted", {});
  const report = data.personal_training?.find(
    (r) =>
      r.goalId === priority?.id && r.agreement.id === priority?.agreement?.id,
  );
  const scope = JSON.stringify([priority?.id, priority?.agreement?.id]);
  const reviewedIds = data.sessions
    .filter((s) => priority && s.goal_ids.includes(priority.id))
    .flatMap((s) => s.match_ids);
  if (report)
    reviewedIds.push(...(reviewedSessions[report.agreement.id] ?? []));
  const pending = report
    ? reviewSelection(report.reading, reviewedIds, [])
    : [];
  const reviewIds = report
    ? reviewSelection(report.reading, reviewedIds, omitted[scope] ?? []).slice(
        -30,
      )
    : currentProgress?.review_batch_match_ids.length
      ? currentProgress.review_batch_match_ids
      : (currentProgress?.match_ids.slice(-5) ?? []);
  const { current, currentMatches } = model.comparison;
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
      {data.player && (
        <ContextChat
          {...home}
          notify={notify}
          context={{ label: "Consulta rápida", match_ids: [], goal_ids: [] }}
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
            </div>
            {goals.length > 1 && (
              <Field label="Próxima partida">
                <select
                  value={priority?.id ?? ""}
                  onChange={(e) => choose(e.target.value)}
                >
                  <option value="" disabled>
                    Elige tu ejercicio principal
                  </option>
                  {goals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.focus}
                      {g.exercise &&
                      goals.some(
                        (other) => other !== g && other.focus === g.focus,
                      )
                        ? " · " + g.exercise
                        : ""}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <h2>{priority?.focus || "Empieza con una decisión concreta"}</h2>
            <p>
              {priority?.exercise ||
                "Define qué practicarás y cuándo lo revisarás. Las estadísticas te darán contexto; tus notas permitirán valorar la decisión."}
            </p>
            {!goals.length && <Discovery {...home} />}
            {!report && goals.length > 0 && (
              <p>
                {goals.some((g) => g.agreement)
                  ? "Selecciona un ejercicio personal en Próxima partida para ver tu acuerdo y registrar la práctica."
                  : "Puedes conservar tu plan y crear un objetivo personal para registrar cada intento y revisarlo en Evolución."}{" "}
                <button className="text-link" onClick={() => navigate("plan")}>
                  Abrir Plan
                </button>
              </p>
            )}
            {report && (
              <>
                <p>
                  {report.agreement.terms.situation} ·{" "}
                  {report.agreement.terms.success}
                </p>
                <details>
                  <summary>Mi acuerdo</summary>
                  <AgreementSummary
                    terms={report.agreement.terms}
                    view={home}
                    compact
                  />
                </details>
                <QuickPractice
                  key={report.agreement.id}
                  {...home}
                  report={report}
                />
              </>
            )}
            {report && pending.length > 0 && (
              <details>
                <summary>
                  {reviewIds.length} de {pending.length} partidas pendientes
                  seleccionadas
                </summary>
                {report.partial && (
                  <p>
                    Historial parcial. Solo se revisan las partidas guardadas.
                  </p>
                )}
                {pending.length > 30 && (
                  <p>
                    El turno admite hasta 30 partidas. Desmarca una para elegir
                    otra.
                  </p>
                )}
                {report.reading.observations
                  .filter((o) => pending.includes(o.matchId))
                  .reverse()
                  .map((o) => (
                    <label key={o.matchId} className="checkbox-label">
                      <input
                        type="checkbox"
                        checked={reviewIds.includes(o.matchId)}
                        disabled={
                          reviewIds.length >= 30 &&
                          !reviewIds.includes(o.matchId)
                        }
                        onChange={(event) => {
                          const include = event.currentTarget.checked;
                          setOmitted((previous) => {
                            const next = new Set(
                              pending.filter((id) => !reviewIds.includes(id)),
                            );
                            if (include) next.delete(o.matchId);
                            else next.add(o.matchId);
                            return { ...previous, [scope]: [...next] };
                          });
                        }}
                      />
                      {o.champion} · {date(o.started)} · {o.matchId}
                    </label>
                  ))}
              </details>
            )}
            <div className="evolution-next-actions">
              {report ? (
                <TrainingTurn
                  key={scope}
                  {...home}
                  mode="session"
                  report={report}
                  ids={reviewIds}
                  label="Revisar sesión"
                  content="Revisa solo las partidas elegidas y mi ejercicio. Separa variación, ejecución declarada e incertidumbre. Razona si mantener, ajustar o cerrar y qué practicar primero. Compara los logros anteriores solo si hay evidencia posterior suficiente y enlaza las jugadas. Espera mi confirmación."
                />
              ) : priority && reviewIds.length > 0 ? (
                <CoachReviewAction
                  goal={priority}
                  matchIds={reviewIds}
                  navigate={navigate}
                  label={
                    currentProgress?.review_due
                      ? "Revisar mi bloque"
                      : "Revisar partidas de práctica"
                  }
                />
              ) : (
                <Button onClick={() => navigate("plan")}>
                  <Target size={16} />
                  {priority
                    ? currentProgress?.count === null
                      ? "Fijar el inicio del ejercicio"
                      : "Ver mi plan"
                    : goals.length
                      ? "Ver mi plan"
                      : "Definir mi primer objetivo"}
                </Button>
              )}
              {report && (
                <Button variant="ghost" onClick={() => navigate("plan")}>
                  Ver mi plan
                </Button>
              )}
              <Button variant="ghost" onClick={showEvolution}>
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
              icon={<Swords size={14} />}
              value={String(recent.length)}
              note="Últimas diez del rol de entrenamiento"
            />
            <Stat
              label="PARTIDAS CON NOTAS"
              icon={<NotebookPen size={14} />}
              value={String(reviewed)}
              suffix={recent.length ? ` / ${recent.length}` : undefined}
              note="Una nota no confirma por sí sola el ejercicio"
            />
            <Stat
              label="VICTORIAS"
              icon={<Trophy size={14} />}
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
                      matches={goal.agreement ? data.matches : model.all}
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
                  priority
                    ? "Evidencia de tu objetivo"
                    : "Indicador del historial"
                }
                subtitle={showMetric ? model.selected.label : undefined}
                action={
                  <button className="text-link" onClick={showEvolution}>
                    Ver en Evolución <ArrowRight size={14} />
                  </button>
                }
              />
              {showMetric && current.value !== null ? (
                <div className="trend-constant">
                  <strong>
                    {number(current.value, 2)}{" "}
                    <small>{model.selected.unit}</small>
                  </strong>
                  <p>
                    Bloque reciente · {current.n} de {currentMatches.length}{" "}
                    partidas con datos.
                  </p>
                </div>
              ) : (
                <p className="evolution-context-note">
                  {showMetric
                    ? currentProgress?.count === null
                      ? "Fija una fecha de inicio para separar el ejercicio del historial previo."
                      : "Aún faltan partidas con un dato válido para este bloque."
                    : "Revisa las jugadas y tus reflexiones para valorar cómo aplicaste el ejercicio."}
                </p>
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
