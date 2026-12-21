"use client";
import { useState } from "react";
import type { ChatThread } from "@/lib/domain/chat";
import { prepareGuide, type ReviewGuide } from "@/lib/domain/replay-review";
import type { MatchDetail } from "@/lib/domain/types";
import { Button, Field, clock } from "./shared";

export function Guide({
  match,
  guide,
  active,
  save,
  open,
  resume,
  busy,
}: {
  match: MatchDetail;
  guide?: ReviewGuide;
  active?: ChatThread;
  save: (value: ReviewGuide) => void;
  open: (i: number) => void;
  resume: (id: string) => void;
  busy: boolean;
}) {
  const [focus, setFocus] = useState<ReviewGuide["focus"]>(
    guide?.focus ?? "all",
  );
  return (
    <section aria-label="Guía de decisiones">
      <div className="vod-actions">
        <Field label="Foco de la guía">
          <select
            value={focus}
            disabled={busy}
            onChange={(e) => setFocus(e.target.value as typeof focus)}
          >
            <option value="all">Explorar la partida</option>
            <option value="survival">Supervivencia</option>
            <option value="objectives">Objetivos</option>
            <option value="rotations">Rotaciones</option>
          </select>
        </Field>
        <Button
          disabled={busy}
          onClick={() => save(prepareGuide(match, focus))}
        >
          {guide ? "Reemplazar guía" : "Preparar guía"}
        </Button>
      </div>
      {guide && (
        <>
          <p>
            Guía de{" "}
            {
              {
                all: "exploración",
                objectives: "objetivos",
                survival: "supervivencia",
                rotations: "rotaciones",
              }[guide.focus]
            }{" "}
            ·{" "}
            {guide.steps.length
              ? "Revisa las opciones disponibles antes de cada evento de Match-V5 o instante marcado por ti. Puedes quitar puntos sin borrar sus conversaciones."
              : "Sin oportunidades verificadas en la selección. Los eventos por sí solos no prueban una rotación ni un error. Cambia el foco o fija una jugada a mano."}
          </p>
          <ol>
            {guide.steps.map((step, i) => (
              <li key={step.event ?? step.thread}>
                <Button
                  disabled={busy}
                  variant={
                    active && step.thread === active.id ? "secondary" : "ghost"
                  }
                  onClick={() => open(i)}
                >
                  Punto {i + 1} · {clock(step.seconds)} ·{" "}
                  {step.event ? "Evento registrado" : "Selección manual"}
                </Button>
                <Button
                  disabled={busy}
                  variant="ghost"
                  onClick={() =>
                    save({
                      ...guide,
                      steps: guide.steps.filter((_, index) => index !== i),
                      pending:
                        step.thread === guide.pending
                          ? undefined
                          : guide.pending,
                    })
                  }
                >
                  Quitar punto {i + 1}
                </Button>
              </li>
            ))}
          </ol>
          {active?.review &&
            guide.steps.length < 6 &&
            !guide.steps.some((s) => s.thread === active.id) && (
              <Button
                disabled={busy}
                variant="secondary"
                onClick={() =>
                  save({
                    ...guide,
                    steps: [
                      ...guide.steps,
                      { seconds: active.review!.seconds, thread: active.id },
                    ],
                    pending: active.id,
                    free: undefined,
                  })
                }
              >
                Añadir jugada a la guía
              </Button>
            )}
          {guide.pending && (
            <Button disabled={busy} onClick={() => resume(guide.pending!)}>
              Volver al punto pendiente
            </Button>
          )}
          {guide.free && (
            <Button
              disabled={busy}
              variant="secondary"
              onClick={() => resume(guide.free!)}
            >
              Volver a la consulta libre
            </Button>
          )}
        </>
      )}
    </section>
  );
}
