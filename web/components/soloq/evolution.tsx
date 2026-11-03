"use client";
import { useMemo } from "react";
import { ArrowRight, BarChart3, BookOpen, Target } from "lucide-react";
import { useWorkspaceState } from "@/lib/client/workspace";
import { evolutionModel } from "@/lib/domain/evolution";
import { hasReliableTimeline } from "@/lib/domain/training-metrics";
import { roleLabel } from "@/lib/domain/profiles";
import { CoachReviewAction } from "./coach-review-action";
import { EvolutionEvidence } from "./evolution-evidence";
import { TrainingEvolution } from "./training-evolution";
import {
  Badge,
  Button,
  date,
  Empty,
  Field,
  Heading,
  Panel,
  Progress,
  type ViewProps,
} from "./shared";

export function EvolutionView({ data, openMatch, navigate }: ViewProps) {
  const [filters, setFilters] = useWorkspaceState("evolution.filters", {
    champion: "all",
    patch: "all",
    size: 5,
    metric: "auto",
    mode: "median",
  });
  const [goalId, setGoalId] = useWorkspaceState("evolution.goalId", "auto");
  const model = useMemo(
    () => evolutionModel(data, filters, goalId),
    [data, filters, goalId],
  );
  const { goal, practice, comparison, matches } = model;
  const update = (next: Partial<typeof filters>) =>
    setFilters((old) => ({ ...old, ...next }));
  const missingGoalChampion =
    !!goal?.champion && !model.champions.includes(goal.champion);
  const reviewIds = (
    comparison.currentMatches.length
      ? comparison.currentMatches
      : comparison.previousMatches
  ).map((match) => match.match_id);
  const hypotheses = (data.context?.hypotheses ?? [])
    .filter(
      (item) =>
        !["refuted", "retired", "rejected"].includes(String(item.status)) &&
        typeof item.statement === "string",
    )
    .slice(0, 2);
  return (
    <div className="evolution-view">
      <Heading
        eyebrow="TU PLAN, PUESTO A PRUEBA"
        title="Tu evolución"
        description="Qué estás practicando, qué muestran tus partidas y cuál es el siguiente paso."
      />
      <div
        className="evolution-view-switch"
        role="group"
        aria-label="Vista de evolución"
      >
        {model.goals.length > 0 && (
          <Button
            variant={goal ? "primary" : "secondary"}
            aria-pressed={!!goal}
            onClick={() => {
              setGoalId(model.goals[0].id);
              update({ metric: "auto" });
            }}
          >
            Mi entrenamiento
          </Button>
        )}
        <Button
          variant={!goal ? "primary" : "secondary"}
          aria-pressed={!goal}
          onClick={() => {
            setGoalId("general");
            update({ metric: "auto" });
          }}
        >
          Visión general
        </Button>
      </div>
      <Panel className="evolution-focus">
        <div className="evolution-focus-heading">
          <Target size={20} />
          <h2>¿En qué estás trabajando?</h2>
          <Badge>{roleLabel(model.role)}</Badge>
        </div>
        {model.goals.length > 0 && (
          <Field label="Objetivo que quieres revisar">
            <select
              value={goal?.id || "general"}
              onChange={(event) => {
                setGoalId(event.target.value);
                update({ metric: "auto" });
              }}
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
          <div className="evolution-general">
            <p>
              {model.goals.length
                ? "Consulta el contexto general o elige uno de tus objetivos para centrar la revisión."
                : "Todavía no hay objetivos activos para este rol. Puedes explorar tus datos y elegir una habilidad en el plan."}
            </p>
            <Button
              variant="secondary"
              onClick={() => navigate(data.player ? "plan" : "data")}
            >
              {data.player
                ? "Definir mi siguiente objetivo"
                : "Conectar mis datos"}
            </Button>
          </div>
        )}
      </Panel>
      <div className="evolution-section-title">
        <h2>¿Qué muestran tus partidas?</h2>
        <p>
          {goal
            ? "Revisa lo que estás practicando con tus datos y tus reflexiones. Cada apartado indica qué se puede comprobar."
            : "Compara tus partidas y revisa qué ha cambiado. Tus notas ayudan a entender por qué."}
        </p>
      </div>
      <Panel className="evolution-controls">
        <Field label="Campeón de evolución">
          <select
            value={model.champion}
            disabled={!!goal?.champion}
            onChange={(event) => update({ champion: event.target.value })}
          >
            <option value="all">Todos los campeones</option>
            {[
              ...new Set([
                ...model.champions,
                ...(goal?.champion ? [goal.champion] : []),
              ]),
            ].map((champion) => (
              <option key={champion}>{champion}</option>
            ))}
          </select>
        </Field>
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
        <span className="evolution-filter-summary">
          {matches.length} partidas de {roleLabel(model.role)}
          {goal?.champion ? ` · objetivo con ${goal.champion}` : ""}
        </span>
        {((model.champion !== "all" && !goal?.champion) ||
          model.patch !== "all") && (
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
      {goal ? (
        <TrainingEvolution
          data={data}
          model={model}
          filters={filters}
          update={update}
          openMatch={openMatch}
          navigate={navigate}
        />
      ) : !matches.length ? (
        <Panel>
          <Empty
            icon={<BarChart3 />}
            title="No hay partidas para esta selección"
            description={
              model.all.length
                ? "Prueba con otro parche o revisa el campeón del objetivo. No se mezclan partidas de otros roles para rellenar el gráfico."
                : "Añade partidas del rol que estás entrenando. Tus objetivos y reflexiones permanecerán guardados."
            }
            action={
              <Button
                variant="secondary"
                onClick={() =>
                  missingGoalChampion
                    ? navigate("plan")
                    : model.all.length
                      ? update({ champion: "all", patch: "all" })
                      : navigate("data")
                }
              >
                {missingGoalChampion
                  ? "Revisar el campeón del objetivo"
                  : model.all.length
                    ? "Restablecer filtros"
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
        />
      )}
      <Panel className="evolution-next">
        <div className="evolution-focus-heading">
          <BookOpen size={20} />
          <h2>¿Qué haces a continuación?</h2>
        </div>
        <p>
          {goal
            ? practice?.review_due
              ? "Antes de cambiar de ejercicio, abre una partida y revisa qué intentaste hacer y cómo salió."
              : "Prueba el ejercicio en tu próxima partida. Después apunta qué viste, qué hiciste y cómo salió."
            : "Elige algo concreto para practicar. Puedes pedir al coach que te prepare un plan."}
        </p>
        <div className="evolution-next-actions">
          {model.reviewMatch && (
            <Button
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
              label="Preparar revisión con el coach"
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
            Este objetivo necesita revisar jugadas. Sus cifras son señales de
            contexto; no verifican por sí solas que hayas colocado bien un
            guardián, gestionado una oleada o elegido una buena posición.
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
      <p className="source-note">
        {matches.filter(hasReliableTimeline).length} de {matches.length}{" "}
        partidas tienen una cronología comprobada para analizar eventos. Los
        filtros afectan a los gráficos; el bloque del objetivo conserva su fecha
        de inicio y sus propias partidas.
      </p>
    </div>
  );
}
