"use client";
import { useState } from "react";
import type { ChatMessageInput, ReviewPoint } from "@/lib/domain/chat";
import type { MatchDetail } from "@/lib/domain/types";
import { decisionWindow } from "@/lib/domain/decision-review";
import { Button, Field, clock } from "./shared";

export type Decision = NonNullable<ChatMessageInput["decision"]>;

export function DecisionReview({
  match,
  point,
  decision,
  change,
  disabled,
}: {
  match: MatchDetail;
  point: ReviewPoint;
  decision?: Decision;
  change: (value?: Decision) => void;
  disabled: boolean;
}) {
  const [page, setPage] = useState(0);
  const reveal = decision?.phase === "contrast";
  const evidence = decision && decisionWindow(match, point, reveal, page);
  return (
    <>
      <div className="vod-actions">
        <Field label="Contexto de la pregunta">
          <select
            disabled={disabled}
            value={decision?.phase ?? "open"}
            onChange={(e) => {
              setPage(0);
              const phase = e.target.value;
              change(
                phase === "initial" || phase === "contrast"
                  ? { phase, method: decision?.method ?? "direct" }
                  : undefined,
              );
            }}
          >
            <option value="open">Conversación con historial</option>
            <option value="initial">Valorar sin desenlace</option>
            <option value="contrast">Contrastar consecuencias</option>
          </select>
        </Field>
        {decision && (
          <Field label="Cómo quieres aprender">
            <select
              disabled={disabled}
              value={decision.method}
              onChange={(e) =>
                change({
                  ...decision,
                  method: e.target.value as Decision["method"],
                })
              }
            >
              <option value="direct">Respuesta directa</option>
              <option value="explain">Explicación con ejemplo</option>
              <option value="question">Pregúntame primero</option>
              <option value="hint">Dame una pista</option>
              <option value="practice">Practicar la ejecución</option>
            </select>
          </Field>
        )}
      </div>
      {evidence && (
        <details open>
          <summary>Match-V5 · {clock(point.seconds)} · Sin imágenes</summary>
          <p>
            {reveal
              ? "Se incluye la última valoración inicial disponible. Los hechos del mismo segundo tienen orden incierto."
              : "El Coach solo recibirá tu pregunta y los datos anteriores al instante. Incluye tu intención y evita contar el resultado."}
          </p>
          <p>
            {evidence.before
              ? "Última muestra a " +
                clock(evidence.before.timestamp_seconds) +
                " (hace " +
                -evidence.before.offset_seconds +
                " s). La posición pudo cambiar."
              : "Sin muestra previa."}{" "}
            {evidence.coverage !== "verified" &&
              {
                missing: "Falta la cronología.",
                scoreboard: "La cronología contradice el marcador.",
                coverage: "La cronología está incompleta.",
                unverified: "Cronología sin verificar.",
              }[
                evidence.coverage as
                  "missing" | "scoreboard" | "coverage" | "unverified"
              ] + " Puedes contar lo que recuerdas."}
          </p>
          {evidence.selected_unavailable && (
            <p>El evento seleccionado ya no se puede verificar.</p>
          )}
          {!!evidence.pages && (
            <details>
              <summary>
                Eventos en los 90 s previos{reveal && " y posteriores"} · Página{" "}
                {page + 1} de {evidence.pages}
              </summary>
              <p>
                El Coach recibe la primera página. Quedan fuera{" "}
                {evidence.omitted} eventos.
              </p>
              <ul>
                {evidence.events.map((e, i) => (
                  <li key={i}>
                    {clock(e.timestamp_seconds)} ·{" "}
                    {e.type ?? "Evento sin tipo conocido"}{" "}
                    {e.selected && "· Selección"}{" "}
                    {e.phase === "uncertain" && "· Orden incierto"}
                  </li>
                ))}
              </ul>
              <Button disabled={!page} onClick={() => setPage(page - 1)}>
                Página anterior
              </Button>
              <Button
                disabled={page + 1 >= evidence.pages}
                onClick={() => setPage(page + 1)}
              >
                Página siguiente
              </Button>
            </details>
          )}
        </details>
      )}
    </>
  );
}
