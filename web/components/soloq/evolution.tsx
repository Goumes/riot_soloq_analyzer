"use client";
import { ContextChat } from "./coach-chat";
import { useEffect, useMemo } from "react";
import { ArrowRight, BarChart3, BookOpen, Target } from "lucide-react";
import { useWorkspaceState } from "@/lib/client/workspace";
import {
  activeTrainingGoals,
  DEFAULT_EVOLUTION_FILTERS,
  evolutionModel,
} from "@/lib/domain/evolution";
import { hasReliableTimeline } from "@/lib/domain/training-metrics";
import { roleLabel } from "@/lib/domain/profiles";
import { reviewDefinition } from "@/lib/domain/training-review";
import type { Workspace } from "@/lib/domain/workspace";
import { CoachReviewAction } from "./coach-review-action";
import { EvolutionEvidence } from "./evolution-evidence";
import { RankTrajectory } from "./rank-trajectory";
import { TrainingEvolution } from "./training-evolution";
import {
  Badge,
  Button,
  date,
  Empty,
  Field,
  Heading,
  number,
  Panel,
  Progress,
  type ViewProps,
} from "./shared";

type Filters = NonNullable<Workspace["evolution.filters"]>;

import { prepareEvolutionScope } from "@/lib/domain/evolution-scope";
export function EvolutionView({
  notify,
  data,
  openMatch,
  navigate,
  refreshHistory,
  historyLoading,
  reload,
}: ViewProps) {
  const [view, setView] = useWorkspaceState("evolution.goalId", "auto");
  const [trainingGoal, setTrainingGoal] = useWorkspaceState(
    "evolution.trainingGoalId",
    "auto",
  );
  const [viewFilters, setViewFilters] = useWorkspaceState(
    "evolution.filtersByView",
    {},
  );
  const goals = activeTrainingGoals(data);
  const personalId = goals.find((g) => g.agreement)?.id;
  const defaultGoal =
    goals.find((goal) => goal.id === trainingGoal) ?? goals[0];
  const viewId =
    view === "general"
      ? view
      : (goals.find((goal) => goal.id === view)?.id ??
        defaultGoal?.id ??
        "general");
  const legacyView = data.workspace["evolution.goalId"];
  const legacyViewId =
    legacyView === "general"
      ? legacyView
      : (goals.find((goal) => goal.id === legacyView)?.id ??
        goals[0]?.id ??
        "general");
  const legacyFilters = data.workspace["evolution.filters"];
  const migrateFilters = legacyFilters && Object.keys(viewFilters).length === 0;
  const filters = Object.hasOwn(viewFilters, viewId)
    ? viewFilters[viewId]
    : (viewId === legacyViewId && migrateFilters && legacyFilters) ||
      DEFAULT_EVOLUTION_FILTERS;
  const model = useMemo(
    () => evolutionModel(data, filters, viewId),
    [data, filters, viewId],
  );
  const { goal, practice, comparison, matches } = model;
  const updateHistory =
    data.player && data.settings.riot_key_configured
      ? refreshHistory
      : undefined;
  useEffect(() => {
    if (migrateFilters && legacyFilters)
      setViewFilters((old) =>
        Object.keys(old).length ? old : { [legacyViewId]: legacyFilters },
      );
  }, [legacyFilters, legacyViewId, migrateFilters, setViewFilters]);
  useEffect(() => {
    if (goal) setTrainingGoal(goal.id);
  }, [goal, setTrainingGoal]);
  const update = (next: Partial<Filters>) =>
    setViewFilters((old) => {
      const current = Object.hasOwn(old, viewId) ? old[viewId] : filters;
      const entries = Object.entries(old).filter(([id]) => id !== viewId);
      return Object.fromEntries([
        ...entries.slice(-99),
        [viewId, { ...current, ...next }],
      ]);
    });
  const showMetrics =
    !goal ||
    reviewDefinition(goal).sections.some(
      (section) => section.kind === "metrics",
    );
  const reviewIds = goal
    ? matches
        .filter((match) => practice?.match_ids.includes(match.match_id))
        .slice(0, 5)
        .map((match) => match.match_id)
    : comparison.currentMatches.map((match) => match.match_id);
  const hypotheses = (goal ? [] : (data.context?.hypotheses ?? []))
    .filter(
      (item) =>
        !["refuted", "retired", "rejected"].includes(String(item.status)) &&
        typeof item.statement === "string",
    )
    .slice(0, 2);
  const scope = prepareEvolutionScope(model, filters);
  const ranked = (
    <RankTrajectory
      key={data.active_profile_id}
      data={data}
      goal={goal ?? defaultGoal}
      navigate={navigate}
      openMatch={openMatch}
      reload={reload}
    />
  );
  return (
    <div className="evolution-view">
      <Heading
        eyebrow="TU PLAN, PUESTO A PRUEBA"
        title="Tu evolución"
        description="Qué estás practicando, qué muestran tus partidas y cuál es el siguiente paso."
      />
      <ContextChat
        {...{ data, notify, reload, navigate, openMatch }}
        context={{
          label: "Evolución · " + (goal?.focus ?? "General"),
          match_ids: scope?.example_ids ?? reviewIds,
          goal_ids: goal ? [goal.id] : [],
          evolution_scope: scope ?? undefined,
        }}
      />
      <div
        className="evolution-view-switch"
        role="group"
        aria-label="Vista de evolución"
      >
        {defaultGoal && (
          <Button
            variant={goal ? "primary" : "secondary"}
            aria-pressed={!!goal}
            onClick={() => setView(defaultGoal.id)}
          >
            Mi entrenamiento
          </Button>
        )}
        <Button
          variant={!goal ? "primary" : "secondary"}
          aria-pressed={!goal}
          onClick={() => setView("general")}
        >
          Visión general
        </Button>
      </div>
      {data.player && !goal?.agreement && (
        <p className="evolution-context-note">
          {personalId ? (
            <button className="text-link" onClick={() => setView(personalId)}>
              Ver mi ejercicio personal y su progreso
            </button>
          ) : (
            <>
              Para seguir tus intentos y reflexiones, crea un objetivo personal
              en Plan o acepta una propuesta del Coach.{" "}
              <button className="text-link" onClick={() => navigate("plan")}>
                Abrir Plan
              </button>
            </>
          )}
        </p>
      )}
      <Panel className="evolution-focus">
        <div className="evolution-focus-heading">
          <Target size={20} />
          <h2>
            {goal ? "¿En qué estás trabajando?" : "Resumen del historial"}
          </h2>
          <Badge>{roleLabel(model.role)}</Badge>
        </div>
        {model.goals.length > 0 && (
          <Field label="Objetivo que quieres revisar">
            <select
              value={goal?.id || "general"}
              onChange={(event) => setView(event.target.value)}
            >
              <option value="general">Visión general de mis partidas</option>
              {model.goals.map((goal) => (
                <option value={goal.id} key={goal.id}>
                  {goal.focus}
                </option>
              ))}
            </select>
          </Field>
        )}
        {goal ? (
          <>
            <h3>{goal.focus}</h3>
            <p className="evolution-exercise">
              {goal.exercise ||
                "Define un ejercicio concreto en tu plan para poder revisar cómo lo aplicas."}
            </p>
            <div className="practice-summary">
              <div>
                <strong>
                  {practice?.count ?? "—"}
                  {goal.review_after_games
                    ? ` / ${goal.review_after_games}`
                    : ""}
                </strong>
                <span>partidas desde el inicio del objetivo</span>
              </div>
              <div>
                <strong>
                  {practice?.count === null ? "—" : (practice?.reviewed ?? 0)}
                </strong>
                <span>partidas con una reflexión vinculada</span>
              </div>
              <div>
                <strong>
                  {practice?.count === null ? "—" : (practice?.applied ?? 0)}
                </strong>
                <span>partidas en las que marcaste que lo probaste</span>
              </div>
            </div>
            {practice?.count !== null && goal.review_after_games && (
              <Progress
                value={((practice?.count || 0) / goal.review_after_games) * 100}
              />
            )}
            <p className="evolution-context-note">
              {practice?.count === null
                ? "Añade la fecha de inicio en tu plan para saber qué partidas cuentan para este objetivo."
                : practice?.review_due
                  ? "Ya has jugado las partidas previstas. Revisa cómo te fue con el ejercicio antes de cambiarlo."
                  : "Después de jugar, apunta si pudiste probar el ejercicio y qué pasó."}
            </p>
            <button className="text-link" onClick={() => navigate("plan")}>
              Ajustar el objetivo y sus indicadores <ArrowRight size={14} />
            </button>
          </>
        ) : (
          <>
            {model.all.length > 0 && (
              <dl className="evolution-overview-stats">
                <div>
                  <dt>Partidas del rol</dt>
                  <dd>{model.all.length}</dd>
                </div>
                <div>
                  <dt>Victorias</dt>
                  <dd>
                    {number(
                      (model.all.filter((match) => match.win).length /
                        model.all.length) *
                        100,
                    )}{" "}
                    %
                  </dd>
                </div>
                <div>
                  <dt>Partidas con notas</dt>
                  <dd>
                    {
                      model.all.filter((match) => (match.note_count ?? 0) > 0)
                        .length
                    }
                  </dd>
                </div>
              </dl>
            )}
            {model.goals.length === 0 && (
              <p className="evolution-context-note">
                Todavía no hay objetivos activos para este rol. Puedes elegir
                una habilidad en el plan.
              </p>
            )}
          </>
        )}
      </Panel>
      {!goal && ranked}
      <div className="evolution-section-title">
        <h2>¿Qué muestran tus partidas?</h2>
        <p>
          {goal
            ? "Revisa lo que estás practicando con tus datos y tus reflexiones. Cada apartado indica qué se puede comprobar."
            : "Compara tus partidas y revisa qué ha cambiado. Tus notas ayudan a entender por qué."}
        </p>
      </div>
      {model.all.length > 0 && (
        <Panel className="evolution-controls">
          {!goal?.champion && model.champions.length > 0 && (
            <Field label="Campeón de evolución">
              <select
                value={model.champion}
                onChange={(event) => update({ champion: event.target.value })}
              >
                <option value="all">Todos los campeones</option>
                {model.champions.map((champion) => (
                  <option key={champion}>{champion}</option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Parche de evolución">
            <select
              value={model.patch}
              onChange={(event) => update({ patch: event.target.value })}
            >
              <option value="all">Todos los parches</option>
              {model.patches.map((patch) => (
                <option key={patch}>{patch}</option>
              ))}
            </select>
          </Field>
          {showMetrics && (
            <Field label="Partidas por bloque">
              <select
                value={filters.size}
                onChange={(event) =>
                  update({ size: Number(event.target.value) as 5 | 10 | 20 })
                }
              >
                {[5, 10, 20].map((size) => (
                  <option value={size} key={size}>
                    {size} partidas
                  </option>
                ))}
              </select>
            </Field>
          )}
          <span className="evolution-filter-summary">
            {matches.length} partidas de {roleLabel(model.role)}
            {goal?.champion ? ` · objetivo con ${goal.champion}` : ""}
          </span>
          {((model.champion !== "all" && !goal?.champion) ||
            model.patch !== "all" ||
            model.filterWasReset) && (
            <button
              className="text-link"
              onClick={() => update({ champion: "all", patch: "all" })}
            >
              Limpiar filtros
            </button>
          )}
          {model.filterWasReset && (
            <p role="status" className="evolution-context-note">
              Un filtro guardado ya no pertenece a este entrenamiento. Mostramos
              los datos disponibles.
            </p>
          )}
        </Panel>
      )}
      {goal ? (
        <TrainingEvolution
          key={`${data.active_profile_id}:${goal.id}`}
          data={data}
          model={model}
          filters={filters}
          update={update}
          openMatch={openMatch}
          navigate={navigate}
          refreshHistory={updateHistory}
          historyLoading={historyLoading}
        />
      ) : !matches.length ? (
        <Panel>
          <Empty
            icon={<BarChart3 />}
            title="No hay partidas para esta selección"
            description={
              model.all.length
                ? "Prueba con otro parche o campeón para ampliar la muestra."
                : `Añade partidas de ${roleLabel(model.role)} para comparar tus indicadores.`
            }
            action={
              <Button
                variant="secondary"
                disabled={
                  !model.all.length && !!updateHistory && historyLoading
                }
                onClick={() =>
                  model.all.length
                    ? update({ champion: "all", patch: "all" })
                    : updateHistory
                      ? updateHistory()
                      : navigate("data")
                }
              >
                {model.all.length
                  ? "Restablecer filtros"
                  : updateHistory
                    ? historyLoading
                      ? "Actualizando historial…"
                      : "Actualizar historial"
                    : "Añadir partidas"}
              </Button>
            }
          />
        </Panel>
      ) : (
        <EvolutionEvidence
          model={model}
          filters={filters}
          update={update}
          openMatch={openMatch}
          navigate={navigate}
        />
      )}
      <Panel className="evolution-next">
        <div className="evolution-focus-heading">
          <BookOpen size={20} />
          <h2>{goal ? "Tu próxima sesión" : "Elige qué practicar"}</h2>
        </div>
        <p>
          {goal
            ? practice?.review_due
              ? "Tu bloque está listo. Revisa una decisión del periodo y elige qué vas a repetir o ajustar."
              : practice?.count === null
                ? "Fija la fecha de inicio para saber qué partidas contarán. Después prueba el ejercicio y guarda una reflexión."
                : "Prueba el ejercicio en la próxima partida y guarda una reflexión sobre una decisión concreta."
            : "Elige algo concreto para practicar. Puedes pedir al coach que te prepare un plan."}
        </p>
        {goal?.success_criterion && (
          <p>
            <strong>Cómo comprobarlo</strong> · {goal.success_criterion}
          </p>
        )}
        <div className="evolution-next-actions">
          {model.reviewMatch && (
            <Button
              id={`review-decision-${goal?.id ?? "general"}-${model.reviewMatch.match_id}`}
              onClick={() =>
                openMatch(model.reviewMatch!.match_id, {
                  tab: "review",
                  ...(goal ? { goalId: goal.id } : {}),
                })
              }
            >
              Revisar una decisión <ArrowRight size={15} />
            </Button>
          )}
          {(matches.length > 0 || goal) && (
            <CoachReviewAction
              goal={goal}
              matchIds={reviewIds}
              navigate={navigate}
              label={
                goal && !reviewIds.length
                  ? "Preparar la próxima sesión"
                  : "Preparar revisión con el coach"
              }
              question={
                goal && !reviewIds.length
                  ? `Ayúdame a preparar mi próxima sesión para «${goal.focus}». Elige una señal observable para revisar cuando tenga partidas del objetivo.`
                  : undefined
              }
            />
          )}
          {!goal && (
            <Button
              variant="secondary"
              onClick={() => navigate(data.player ? "plan" : "data")}
            >
              {data.player ? "Ir a mi plan" : "Conectar una cuenta"}
            </Button>
          )}
        </div>
        {model.plan?.manualReview && (
          <p className="evolution-context-note">
            Este objetivo necesita revisar jugadas. Usa las cifras como contexto
            y explica qué información tenías al decidir.
          </p>
        )}
        {(model.previousSession || hypotheses.length > 0) && (
          <details className="disclosure">
            <summary>Contexto de tus revisiones anteriores</summary>
            {model.previousSession && (
              <p>
                Última revisión guardada:{" "}
                <strong>{model.previousSession.title}</strong> ·{" "}
                {date(model.previousSession.created_at)}. El coach puede
                consultarla al preparar el siguiente bloque.
              </p>
            )}
            {hypotheses.map((item) => (
              <p key={String(item.id)}>
                <Badge>Una idea para comprobar</Badge> {String(item.statement)}
              </p>
            ))}
          </details>
        )}
      </Panel>
      {goal && ranked}
      {matches.length > 0 && (
        <p className="source-note">
          {matches.filter(hasReliableTimeline).length} de {matches.length}{" "}
          partidas de esta selección tienen una cronología comprobada para
          analizar eventos.
        </p>
      )}
    </div>
  );
}
