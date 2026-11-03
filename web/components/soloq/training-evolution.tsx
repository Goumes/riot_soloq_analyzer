"use client";
import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/client/api";
import {
  currentReviewDefinition,
  evolutionSourceVersion,
  reviewDefinition,
  trainingMoments,
} from "@/lib/domain/training-review";
import { matchReferenceLabel } from "@/lib/domain/coach-references";
import type { evolutionModel } from "@/lib/domain/evolution";
import type { MatchDetail } from "@/lib/domain/types";
import type { Workspace } from "@/lib/domain/workspace";
import { CoachReviewAction } from "./coach-review-action";
import { EvolutionEvidence } from "./evolution-evidence";
import {
  Badge,
  Button,
  date,
  Panel,
  PanelTitle,
  type ViewProps,
} from "./shared";

type Model = ReturnType<typeof evolutionModel>;
export function TrainingEvolution({
  data,
  model,
  filters,
  update,
  openMatch,
  navigate,
}: Pick<ViewProps, "data" | "openMatch" | "navigate"> & {
  model: Model;
  filters: NonNullable<Workspace["evolution.filters"]>;
  update: (value: Partial<NonNullable<Workspace["evolution.filters"]>>) => void;
}) {
  const goal = model.goal!;
  const definition = useMemo(() => reviewDefinition(goal), [goal]);
  const practiceIds = useMemo(
    () => new Set(model.practice?.match_ids ?? []),
    [model.practice],
  );
  const relevant = model.matches.filter((m) => practiceIds.has(m.match_id));
  const linked = data.annotations
    .filter(
      (n) =>
        n.goal_id === goal.id &&
        relevant.some((m) => m.match_id === n.match_id),
    )
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const [readingVersion, setReadingVersion] = useState("");
  const [details, setDetails] = useState<{
    key: string;
    matches: MatchDetail[];
    failed: boolean;
  } | null>(null);
  const [retry, setRetry] = useState(0);
  const momentSection = definition.sections.find((s) => s.kind === "moments");
  const idsKey = momentSection
    ? relevant
        .slice(0, 5)
        .map((m) => m.match_id)
        .join(",")
    : "";
  const requestKey = `${goal.id}:${idsKey}:${data.updated_at ?? ""}:${retry}`;
  useEffect(() => {
    let current = true;
    evolutionSourceVersion(
      goal,
      data.matches.filter((m) => m.role === model.role),
      data.annotations,
      model.role,
    )
      .then((version) => {
        if (current) setReadingVersion(version);
      })
      .catch(() => {
        if (current) setReadingVersion("");
      });
    return () => {
      current = false;
    };
  }, [goal, data.matches, data.annotations, model.role]);
  useEffect(() => {
    if (!idsKey) return;
    const abort = new AbortController();
    Promise.allSettled(
      idsKey.split(",").map((id) =>
        api<MatchDetail>(`/api/matches/${encodeURIComponent(id)}`, {
          signal: abort.signal,
        }),
      ),
    ).then((results) => {
      if (!abort.signal.aborted)
        setDetails({
          key: requestKey,
          matches: results.flatMap((r) =>
            r.status === "fulfilled" ? [r.value] : [],
          ),
          failed: results.some((r) => r.status === "rejected"),
        });
    });
    return () => abort.abort();
  }, [idsKey, requestKey]);
  const loaded = details?.key === requestKey ? details : null;
  const assessment = goal.coach_assessment;
  const stale =
    !readingVersion || assessment?.source_version !== readingVersion;
  const missingChampion =
    model.all.length > 0 &&
    !!goal.champion &&
    !model.champions.includes(goal.champion);
  return (
    <div className="training-evolution">
      {!model.matches.length && (
        <Panel>
          <PanelTitle
            title="Faltan partidas para esta selección"
            subtitle="El ejercicio y tus notas siguen guardados. No rellenamos esta revisión con partidas de otro rol."
          />
          <Button
            variant="secondary"
            onClick={() =>
              missingChampion
                ? navigate("plan")
                : model.all.length
                  ? update({ champion: "all", patch: "all" })
                  : navigate("data")
            }
          >
            {missingChampion
              ? "Revisar el campeón del objetivo"
              : model.all.length
                ? "Quitar filtros de partidas"
                : "Añadir partidas"}
          </Button>
        </Panel>
      )}
      {model.practice?.count === 0 && model.matches.length > 0 && (
        <Panel>
          <p>
            Aún no hay partidas posteriores al inicio de este objetivo. Prueba
            el ejercicio en tus próximas partidas y actualiza el historial para
            revisarlas aquí.
          </p>
          <Button variant="secondary" onClick={() => navigate("matches")}>
            Ir a mis partidas
          </Button>
        </Panel>
      )}
      {!currentReviewDefinition(goal) && (
        <Panel>
          <p>
            Esta revisión parte de tu ejercicio y de los indicadores de tu plan.
            Puedes pedir al coach que elija qué destacar para este
            entrenamiento.
          </p>
        </Panel>
      )}
      {definition.sections.map((section) =>
        section.kind === "metrics" ? (
          <EvolutionEvidence
            key={section.kind}
            model={model}
            filters={filters}
            update={update}
            openMatch={openMatch}
            title={section.title}
            explanation={section.explanation}
          />
        ) : section.kind === "reflections" ? (
          <Panel key={section.kind} className="training-reflections">
            <PanelTitle
              title={section.title}
              subtitle={
                section.explanation ||
                "Tus reflexiones cuentan lo que intentaste. La aplicación no puede comprobar por sí sola si una decisión fue buena."
              }
            />
            <ul className="training-questions">
              {section.questions.map((question) => (
                <li key={question}>{question}</li>
              ))}
            </ul>
            <p className="evolution-context-note">
              {relevant.length} partidas del objetivo en esta selección ·{" "}
              {new Set(linked.map((n) => n.match_id)).size} con notas tuyas
            </p>
            {linked.length ? (
              <>
                <div className="training-notes">
                  {linked.slice(0, 3).map((note) => (
                    <article key={note.id}>
                      <Badge>Reflexión del jugador</Badge>
                      <p>{note.body}</p>
                      {note.decision && (
                        <p>Lo que decidiste: {note.decision}</p>
                      )}
                      {note.alternative && (
                        <p>Otra opción que consideraste: {note.alternative}</p>
                      )}
                      <button
                        className="text-link"
                        onClick={() =>
                          openMatch(note.match_id, {
                            tab: "review",
                            goalId: goal.id,
                            ...(note.timestamp_seconds != null
                              ? { time: note.timestamp_seconds }
                              : {}),
                          })
                        }
                      >
                        {matchReferenceLabel(
                          data.matches.find(
                            (m) => m.match_id === note.match_id,
                          )!,
                        )}{" "}
                        · {date(note.created_at)}
                      </button>
                    </article>
                  ))}
                </div>
                {linked.length > 3 && (
                  <p>
                    Hay {linked.length - 3} notas más; puedes verlas al abrir
                    sus partidas.
                  </p>
                )}
              </>
            ) : (
              <p>
                Aún no has guardado reflexiones de este ejercicio en estas
                partidas. Anota qué viste antes de decidir, qué hiciste y qué
                ocurrió. Si no pudiste probarlo, cuéntalo también.
              </p>
            )}
            {relevant[0] && (
              <Button
                variant="secondary"
                onClick={() =>
                  openMatch(relevant[0].match_id, {
                    tab: "review",
                    goalId: goal.id,
                  })
                }
              >
                Añadir una reflexión
              </Button>
            )}
          </Panel>
        ) : (
          <Panel key={section.kind}>
            <PanelTitle
              title={section.title}
              subtitle={
                section.explanation ||
                "Son momentos registrados que pueden ayudarte a revisar. No demuestran que una pelea fuera mala ni una muerte evitable."
              }
            />
            {!idsKey ? (
              <p>
                Aún no hay partidas del objetivo en esta selección. Las jugadas
                aparecerán al incorporar partidas posteriores a su inicio.
              </p>
            ) : !loaded ? (
              <p role="status">
                Buscando momentos en tus últimas partidas del ejercicio…
              </p>
            ) : (
              <>
                {loaded.failed && (
                  <div role="alert">
                    <p>
                      No pudimos cargar algunas cronologías. Tus notas y el
                      resto de la revisión siguen disponibles.
                    </p>
                    <Button
                      variant="secondary"
                      onClick={() => setRetry((value) => value + 1)}
                    >
                      Reintentar
                    </Button>
                  </div>
                )}
                <div className="training-moments">
                  {loaded.matches
                    .flatMap((detail) =>
                      trainingMoments(detail, section.sources).map(
                        (moment) => ({ ...moment, detail }),
                      ),
                    )
                    .slice(0, 6)
                    .map((moment) => (
                      <button
                        className="training-moment"
                        key={moment.reference_id}
                        onClick={() =>
                          openMatch(moment.match_id, {
                            tab: "timeline",
                            goalId: goal.id,
                            time: moment.seconds,
                          })
                        }
                      >
                        <strong>
                          {moment.label} · {Math.floor(moment.seconds / 60)}:
                          {String(Math.floor(moment.seconds % 60)).padStart(
                            2,
                            "0",
                          )}
                        </strong>
                        <span>{matchReferenceLabel(moment.detail)}</span>
                        <small>Ver los eventos y sus límites</small>
                      </button>
                    ))}
                </div>
                {!loaded.matches.some(
                  (detail) => trainingMoments(detail, section.sources).length,
                ) && (
                  <p>
                    No hay momentos de este tipo con cronología comprobada en
                    las últimas cinco partidas del ejercicio. Puedes revisar una
                    repetición y guardar tu propia reflexión.
                  </p>
                )}
              </>
            )}
            <p className="source-note">
              Mostramos hasta seis momentos de las últimas cinco partidas del
              ejercicio. La cronología no muestra toda la información que
              tenías, las órdenes que diste ni tu intención. Usa estos enlaces
              para investigar, no como una lista automática de errores.
            </p>
          </Panel>
        ),
      )}
      <Panel className="training-assessment">
        <PanelTitle
          title="Lo que ha observado tu coach"
          subtitle="Lectura del objetivo completo, guardada durante la conversación. Conserva su fecha y no cambia al filtrar el gráfico."
        />
        {assessment ? (
          <>
            <Badge>
              {stale
                ? "Hay datos o un objetivo distintos desde esta lectura"
                : "Lectura sobre tus datos actuales"}
            </Badge>
            <p className="muted">Guardada el {date(assessment.created_at)}</p>
            {stale ? (
              <details className="disclosure">
                <summary>Ver la lectura anterior</summary>
                <p>{assessment.summary}</p>
                <p>{assessment.recommendation}</p>
              </details>
            ) : (
              <>
                <p>{assessment.summary}</p>
                <p>
                  <strong>Para probar ahora:</strong>{" "}
                  {assessment.recommendation}
                </p>
              </>
            )}
            <div className="training-reading-matches">
              {assessment.match_ids.map((id) => {
                const match = data.matches.find((m) => m.match_id === id);
                return match ? (
                  <button
                    className="text-link"
                    key={id}
                    onClick={() =>
                      openMatch(id, { tab: "review", goalId: goal.id })
                    }
                  >
                    {matchReferenceLabel(match)}
                  </button>
                ) : null;
              })}
            </div>
          </>
        ) : (
          <p>
            El coach todavía no ha guardado una lectura para este objetivo.
            Puedes prepararla con tus partidas y notas; abrir esta página no
            inicia ninguna consulta de IA.
          </p>
        )}
        <CoachReviewAction
          goal={goal}
          matchIds={relevant.slice(0, 5).map((m) => m.match_id)}
          navigate={navigate}
          label={
            assessment
              ? "Preparar una nueva lectura"
              : "Preparar lectura con el coach"
          }
        />
      </Panel>
    </div>
  );
}
