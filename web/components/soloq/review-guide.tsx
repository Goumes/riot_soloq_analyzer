"use client";
import { useState } from "react";
import type { ChatThread } from "@/lib/domain/chat";
import { prepareGuide, type ReviewGuide } from "@/lib/domain/replay-review";
import { reviewEventEvidence } from "@/lib/domain/event-evidence";
import type { MatchDetail } from "@/lib/domain/types";
import { questionAt } from "./decision-review";
import { Button, clock } from "./shared";

type Step = ReviewGuide["steps"][number];
export function withThreads(guide: ReviewGuide, threads: ChatThread[]) {
  const steps = guide.steps.slice();
  for (const t of threads.toSorted((a, b) =>
    a.created_at.localeCompare(b.created_at),
  )) {
    if (!t.review || steps.some((s) => s.thread === t.id)) continue;
    const { seconds, event_id } = t.review;
    const index = event_id
      ? steps.findIndex(
          (s) => !s.thread && s.event === event_id && s.seconds === seconds,
        )
      : -1;
    if (index >= 0) steps[index] = { ...steps[index], thread: t.id };
    else steps.push({ seconds, thread: t.id, event: event_id });
  }
  return { ...guide, steps };
}
export function regenerate(
  match: MatchDetail,
  guide: ReviewGuide,
  focus: ReviewGuide["focus"],
) {
  const generated = prepareGuide(match, focus);
  const steps = guide.steps.filter(
    (s) => s.hidden || s.thread || generated.steps.some((n) => same(n, s)),
  );
  for (const s of generated.steps)
    if (!steps.some((old) => same(old, s))) steps.push(s);
  return { ...guide, focus, steps, prepared: true };
}
function same(a: Step, b: Step) {
  return a.event === b.event && a.seconds === b.seconds;
}
export function Guide({
  match,
  guide,
  active,
  threads,
  save,
  open,
  busy,
  started,
}: {
  match: MatchDetail;
  guide: ReviewGuide;
  active: string;
  threads: ChatThread[];
  save: (value: ReviewGuide) => void;
  open: (i: number) => void;
  busy: boolean;
  started: boolean;
}) {
  const [removed, setRemoved] = useState<number>();
  const { timeline } = reviewEventEvidence(match);
  function hide(index: number, hidden: boolean) {
    save({
      ...guide,
      steps: guide.steps.map((s, i) => (index === i ? { ...s, hidden } : s)),
    });
    setRemoved(hidden ? index : undefined);
  }
  const discarded = guide.steps.filter((s) => s.hidden);
  return (
    <section className="play-list" aria-label="Jugadas de la revisión">
      <div className="vod-actions">
        {!started && (
          <Button
            disabled={busy}
            onClick={() => save(regenerate(match, guide, "all"))}
          >
            Comenzar revisión
          </Button>
        )}
        {(started || guide.steps.length > 0) && (
          <details>
            <summary>Opciones de revisión</summary>
            <Button
              disabled={busy}
              variant="ghost"
              onClick={() => save(regenerate(match, guide, guide.focus))}
            >
              Regenerar guía
            </Button>
            {discarded.length > 0 &&
              guide.steps.map(
                (s, i) =>
                  s.hidden && (
                    <Button
                      key={i}
                      disabled={busy}
                      variant="secondary"
                      onClick={() => hide(i, false)}
                    >
                      Restaurar {clock(s.seconds)} · Jugada {i + 1}
                    </Button>
                  ),
              )}
          </details>
        )}
        {removed !== undefined && guide.steps[removed]?.hidden && (
          <Button
            disabled={busy}
            variant="secondary"
            onClick={() => hide(removed, false)}
          >
            Deshacer
          </Button>
        )}
      </div>
      {started && (
        <p>
          {guide.focus === "rotations"
            ? "Los objetivos no demuestran que pudieras rotar. Marca una salida que quieras revisar."
            : guide.steps.some((s) => s.event && !s.hidden)
              ? "Revisa tu posición y la preparación de objetivos en distintos momentos de la partida."
              : "Sin oportunidades verificadas en la selección. Puedes marcar un instante a mano."}
        </p>
      )}
      <ol>
        {guide.steps.map((s, i) => {
          if (s.hidden) return null;
          const t = threads.find((t) => t.id === s.thread);
          const point = t?.review;
          const invalid =
            (s.thread &&
              (!point ||
                point.seconds !== s.seconds ||
                (s.event && s.event !== point.event_id))) ||
            (s.event &&
              !timeline?.events.some(
                (e) =>
                  e.event_id === s.event &&
                  Math.floor(e.timestamp_seconds) === s.seconds,
              ));
          const current = !!active && active === s.thread;
          const status = invalid
            ? "Referencia sin verificar"
            : current
              ? "Activa"
              : point?.confirmed_message_id
                ? "Revisada"
                : "Pendiente";
          return (
            <li key={s.thread ?? s.event ?? i}>
              <button
                type="button"
                disabled={busy || !!invalid}
                aria-current={current ? "step" : undefined}
                onClick={() => open(i)}
              >
                <strong>
                  {clock(s.seconds)} · Jugada {i + 1} · {status}
                </strong>
                <span>
                  {s.event
                    ? "Guía"
                    : point?.annotation_id
                      ? "Tu nota"
                      : "Marca manual"}{" "}
                  · {questionAt(match, s.seconds)}
                </span>
              </button>
              <details>
                <summary aria-label={"Opciones de jugada " + (i + 1)}>
                  •••
                </summary>
                <Button
                  disabled={busy}
                  variant="ghost"
                  onClick={() => hide(i, true)}
                >
                  Quitar
                </Button>
              </details>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
