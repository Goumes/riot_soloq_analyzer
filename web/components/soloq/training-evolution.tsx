"use client";
import { TrainingOutcome } from "./training-outcome";
import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/client/api";
import {
  evolutionSourceVersion,
  reviewDefinition,
  type TrainingMomentsResult,
} from "@/lib/domain/training-review";
import { matchReferenceLabel, momentTime } from "@/lib/domain/coach-references";
import type { evolutionModel } from "@/lib/domain/evolution";
import type { Workspace } from "@/lib/domain/workspace";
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
  refreshHistory,
  historyLoading,
}: Pick<
  ViewProps,
  "data" | "openMatch" | "navigate" | "refreshHistory" | "historyLoading"
> & {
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
  const relevantById = new Map(
    relevant.map((match) => [match.match_id, match]),
  );
  const linked = data.annotations
    .filter((n) => n.goal_id === goal.id && relevantById.has(n.match_id))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const assessment = goal.coach_assessment;
  const readingSource = useMemo(
    () =>
      assessment
        ? {
            goal,
            matches: data.matches.filter((m) => m.role === model.role),
            annotations: data.annotations,
            role: model.role,
          }
        : null,
    [assessment, goal, data.matches, data.annotations, model.role],
  );
  const [reading, setReading] = useState<{
    source: NonNullable<typeof readingSource>;
    version: string | null;
  } | null>(null);
  const [details, setDetails] = useState<{
    key: string;
    value: TrainingMomentsResult;
    error?: string;
  } | null>(null);
  const [retry, setRetry] = useState(0);
  const momentSection = definition.sections.find((s) => s.kind === "moments");
  const momentMatches = momentSection ? relevant.slice(0, 5) : [];
  const availableMoments = momentMatches.filter(
    (match) => match.timeline_available,
  );
  const sourceKey = availableMoments.length
    ? JSON.stringify(
        availableMoments.map((match) => [
          match.match_id,
          match.evidence_version ?? data.updated_at,
        ]),
      )
    : "";
  const requestKey = JSON.stringify([
    data.active_profile_id,
    goal.id,
    momentSection?.sources,
    sourceKey,
    retry,
  ]);
  useEffect(() => {
    if (!readingSource) return;
    let current = true;
    evolutionSourceVersion(
      readingSource.goal,
      readingSource.matches,
      readingSource.annotations,
      readingSource.role,
    )
      .then((version) => {
        if (current) setReading({ source: readingSource, version });
      })
      .catch(() => {
        if (current) setReading({ source: readingSource, version: null });
      });
    return () => {
      current = false;
    };
  }, [readingSource]);
  useEffect(() => {
    if (!sourceKey) return;
    const abort = new AbortController();
    const records = JSON.parse(sourceKey) as [string, string | null][];
    api<TrainingMomentsResult>(
      "/api/evolution/moments",
      {
        method: "POST",
        signal: abort.signal,
        body: JSON.stringify({
          goal_id: goal.id,
          match_ids: records.map(([id]) => id),
        }),
      },
      data.active_profile_id,
    )
      .then((value) => {
        if (!abort.signal.aborted) setDetails({ key: requestKey, value });
      })
      .catch((error: Error) => {
        if (!abort.signal.aborted)
          setDetails({
            key: requestKey,
            value: { moments: [], reliableTimelines: 0, failed: true },
            error: error.message,
          });
      });
    return () => abort.abort();
  }, [data.active_profile_id, goal.id, requestKey, sourceKey]);
  const loaded = details?.key === requestKey ? details : null;
  const readingCheck = reading?.source === readingSource ? reading : null;
  const stale = assessment?.source_version !== readingCheck?.version;
  const moments = (loaded?.value.moments ?? []).flatMap((moment) => {
    const match = relevantById.get(moment.match_id);
    return match ? [{ ...moment, match }] : [];
  });
  const missingChampion =
    model.all.length > 0 &&
    !!goal.champion &&
    !model.champions.includes(goal.champion);
  return (
    <div className="training-evolution">
      <TrainingOutcome goal={goal} data={data} openMatch={openMatch} />
      {!model.matches.length && (
        <Panel>
          <PanelTitle
            title="Faltan partidas para esta selección"
            subtitle={
              missingChampion
                ? `Este objetivo está vinculado a ${goal.champion}. Importa partidas con ese campeón o ajusta el alcance en tu plan.`
                : model.all.length
                  ? "Prueba con otro parche o campeón para ampliar la muestra."
                  : "Añade partidas del rol que estás entrenando para empezar la revisión."
            }
          />
          <Button
            variant="secondary"
            disabled={!model.all.length && !!refreshHistory && historyLoading}
            onClick={() =>
              missingChampion
                ? navigate("plan")
                : model.all.length
                  ? update({ champion: "all", patch: "all" })
                  : refreshHistory
                    ? refreshHistory()
                    : navigate("data")
            }
          >
            {missingChampion
              ? "Revisar el campeón del objetivo"
              : model.all.length
                ? "Quitar filtros de partidas"
                : refreshHistory
                  ? historyLoading
                    ? "Actualizando historial…"
                    : "Actualizar historial"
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
          {refreshHistory && (
            <Button
              variant="secondary"
              onClick={refreshHistory}
              disabled={historyLoading}
            >
              {historyLoading
                ? "Actualizando historial…"
                : "Actualizar historial"}
            </Button>
          )}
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
            navigate={navigate}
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
                        id={`review-reflection-${goal.id}-${note.id}`}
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
                        {matchReferenceLabel(relevantById.get(note.match_id)!)}{" "}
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
            {!momentMatches.length ? (
              <p>
                {model.practice?.count === null
                  ? "Fija la fecha de inicio en el plan para identificar las partidas en las que practicaste el ejercicio."
                  : "Las jugadas aparecerán al incorporar partidas de esta selección posteriores al inicio del objetivo."}
              </p>
            ) : !sourceKey ? (
              <>
                <p>
                  Estas partidas no tienen cronología guardada. Actualizar el
                  historial puede incorporar eventos disponibles de Riot.
                  También puedes guardar una reflexión en el detalle de la
                  partida.
                </p>
                {refreshHistory && (
                  <Button
                    variant="secondary"
                    onClick={refreshHistory}
                    disabled={historyLoading}
                  >
                    {historyLoading
                      ? "Actualizando historial…"
                      : "Actualizar historial"}
                  </Button>
                )}
              </>
            ) : !loaded ? (
              <p role="status">
                Buscando momentos en tus últimas partidas del ejercicio…
              </p>
            ) : (
              <>
                {loaded.value.failed && (
                  <div role="alert">
                    <p>
                      {loaded.error || "No pudimos cargar algunas cronologías."}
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
                  {moments.map((moment) => (
                    <button
                      id={`review-moment-${goal.id}-${moment.reference_id}`}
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
                        {moment.label} · {momentTime(moment.seconds)}
                      </strong>
                      <span>{matchReferenceLabel(moment.match)}</span>
                      <small>Ver los eventos y sus límites</small>
                    </button>
                  ))}
                </div>
                {!moments.length && !loaded.value.failed && (
                  <p>
                    {loaded.value.reliableTimelines
                      ? "No encontramos momentos de este tipo en las cronologías comprobadas. Puedes guardar una reflexión tras revisar una repetición."
                      : "Falta una cronología comprobada en esta muestra. Actualiza el historial para incorporar los eventos que Riot tenga disponibles."}
                  </p>
                )}
              </>
            )}
            {moments.length > 0 && (
              <p className="source-note">
                Mostramos hasta seis momentos de las últimas cinco partidas del
                ejercicio. Revisa la partida para recuperar el contexto de la
                decisión.
              </p>
            )}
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
            {!readingCheck ? (
              <p role="status">Comprobando los datos de esta lectura…</p>
            ) : (
              <Badge>
                {readingCheck.version === null
                  ? "No pudimos comprobar si la lectura sigue vigente"
                  : stale
                    ? "Hay datos o un objetivo distintos desde esta lectura"
                    : "Lectura sobre tus datos actuales"}
              </Badge>
            )}
            <p className="muted">Guardada el {date(assessment.created_at)}</p>
            {!readingCheck || stale ? (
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
                    id={`review-reading-${goal.id}-${id}`}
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
      </Panel>
    </div>
  );
}
