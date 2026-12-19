"use client";
import { useState } from "react";
import { api } from "@/lib/client/api";
import { roleLabel, trainingRole } from "@/lib/domain/profiles";
import type { Goal } from "@/lib/domain/types";
import {
  canTrackDeaths,
  outcomeConfirmation,
  outcomeReading,
  outcomeReport,
  startOutcome,
  type OutcomeAction,
} from "@/lib/domain/training-outcomes";
import { Button, Modal, date, number, signed, type ViewProps } from "./shared";

const decisions = {
  start: "Iniciar seguimiento",
  record: "Guardar revisión",
  continue: "Mantener ejercicio",
  adjust: "Ajustar ejercicio",
  close: "Cerrar objetivo",
};
const messages = {
  insufficient: "Faltan datos para comparar los tres bloques.",
  dependent:
    "Hay sesiones compartidas o un bloque con una única sesión. No se puede confirmar la repetición.",
  repeated: "Ambos bloques alcanzan la reducción acordada.",
  mixed: "Solo un bloque alcanza la reducción acordada.",
  below: "Ningún bloque alcanza la reducción acordada.",
};
type Report = ReturnType<typeof outcomeReport>;
function Blocks({
  report,
  openMatch,
}: {
  report: Report;
  openMatch?: ViewProps["openMatch"];
}) {
  return (
    <>
      <p>{messages[report.result]}</p>
      <div className="outcome-blocks">
        {report.blocks.map((block, i) => {
          const change = report.reductions[i - 1];
          return (
            <details key={i}>
              <summary>
                <strong>{["Referencia", "Bloque 1", "Bloque 2"][i]}</strong>
                <span>
                  {block.mean === null
                    ? "Sin datos"
                    : number(block.mean, 2) + " muertes/partida"}
                </span>
                <span>
                  {block.valid}/10 con datos · {block.sessions} sesiones
                </span>
                {change != null && (
                  <span>Cambio frente a referencia: {signed(-change, 1)}</span>
                )}
              </summary>
              <p>
                {block.from != null && block.to != null
                  ? date(block.from) + " – " + date(block.to) + " · "
                  : ""}
                {block.games} partidas · {block.excluded} excluidas por cola o
                calidad
              </p>
              {block.games > 0 && (
                <p>
                  {block.champions.join(", ")} · Parches{" "}
                  {block.patches.join(", ")}
                </p>
              )}
              {block.citations.map((c) => (
                <div key={c.match_id}>
                  {openMatch ? (
                    <button
                      className="text-link"
                      onClick={() => openMatch(c.match_id)}
                    >
                      {c.match_id}
                    </button>
                  ) : (
                    c.match_id
                  )}
                  <small> · {c.version ?? "Sin versión"}</small>
                </div>
              ))}
            </details>
          );
        })}
      </div>
      <p>{report.guidance}</p>
      <p>{report.uncertainty}</p>
    </>
  );
}

type Props = Pick<ViewProps, "data" | "openMatch"> & {
  goal: Goal;
  controls?: Pick<ViewProps, "reload" | "notify">;
};
export function TrainingOutcome({ data, goal, controls, openMatch }: Props) {
  const [preview, setPreview] = useState<{
    action: OutcomeAction["action"];
    goal: Goal;
    data: Props["data"];
    at: number;
  } | null>(null);
  const pending = preview?.action;
  const [exercise, setExercise] = useState("");
  const [saving, setSaving] = useState(false);
  const role = trainingRole(data.context);
  const outcome = goal.outcome;
  if ((goal.role && goal.role !== role) || (outcome && outcome.role !== role))
    return null;
  const active =
    goal.status === "active" && outcome?.reviews.at(-1)?.action !== "close";
  if (!outcome && (!controls || !active || !canTrackDeaths(goal))) return null;
  const report = outcomeReading(goal, data.matches);
  const reference =
    preview && pending === "start"
      ? startOutcome(
          preview.goal,
          preview.data.matches,
          trainingRole(preview.data.context),
          preview.at,
          "preview",
        )
      : null;
  async function confirm() {
    if (!preview || !pending || !controls || saving) return;
    const choice: OutcomeAction =
      pending === "adjust"
        ? { action: pending, nextExercise: exercise.trim() }
        : { action: pending };
    const profile = preview.data.active_profile_id;
    setSaving(true);
    try {
      const version = await outcomeConfirmation(
        profile,
        preview.goal,
        trainingRole(preview.data.context),
        preview.data.matches,
        choice,
        preview.at,
      );
      await api("/api/training-outcomes", {
        method: "POST",
        body: JSON.stringify({
          profile,
          goal: preview.goal.id,
          choice,
          confirmed: true,
          version,
        }),
      });
      await controls.reload();
      setPreview(null);
      setExercise("");
      controls.notify("Seguimiento actualizado.");
    } catch (error) {
      controls.notify((error as Error).message, true);
    } finally {
      setSaving(false);
    }
  }
  return (
    <section
      className="training-outcome"
      aria-label="Seguimiento de muertes por partida"
    >
      <h3>Una muerte menos por partida</h3>
      <p>
        SoloQ · {roleLabel(role)} · {goal.champion || "Todos los campeones"} ·
        Protocolo v1
      </p>
      <p>
        Compara la media de tus últimas diez partidas al empezar con dos bloques
        posteriores de diez. El objetivo es reducir la media al menos en una
        muerte en cada bloque.
      </p>
      {report && (
        <>
          <p>
            Desde {date(report.since)} ·{" "}
            {report.revision === 1
              ? "1 revisión guardada"
              : report.revision + " revisiones guardadas"}
          </p>
          {report.changed && (
            <p role="status">
              Cambió la evidencia desde la última revisión. Se conserva la
              lectura anterior.
            </p>
          )}
          <Blocks report={report} openMatch={openMatch} />
        </>
      )}
      {controls && active && (
        <div className="goal-actions">
          {(outcome
            ? (["record", "continue", "adjust", "close"] as const)
            : (["start"] as const)
          ).map((action) => (
            <Button
              key={action}
              variant="secondary"
              onClick={() => setPreview({ action, goal, data, at: Date.now() })}
            >
              {decisions[action]}
            </Button>
          ))}
        </div>
      )}
      {outcome && outcome.reviews.length > 0 && (
        <details>
          <summary>Historial de seguimiento</summary>
          {outcome.reviews.map((r, i) => (
            <details key={r.request}>
              <summary>
                Revisión {i + 1} · {date(r.at)} · {decisions[r.action]}
              </summary>
              <p>
                {r.exercise}
                {r.nextExercise && " → " + r.nextExercise}
              </p>
              <Blocks report={outcomeReport(r.samples)} />
            </details>
          ))}
        </details>
      )}
      {pending && preview && (
        <Modal
          title={decisions[pending]}
          onClose={() => {
            if (!saving) setPreview(null);
          }}
        >
          <div className="form-stack">
            <p>
              {preview.goal.focus} ·{" "}
              {roleLabel(trainingRole(preview.data.context))}
            </p>
            {pending === "start" ? (
              reference ? (
                <p>
                  Referencia de diez partidas:{" "}
                  {number(
                    reference.baseline.points.reduce(
                      (sum, p) => sum + (p.deaths ?? 0),
                      0,
                    ) / reference.size,
                  )}{" "}
                  muertes por partida. Contaremos dos bloques nuevos desde la
                  confirmación.
                </p>
              ) : (
                <p role="status">
                  Se necesitan diez partidas de referencia con marcador válido y
                  cola confirmada.
                </p>
              )
            ) : (
              <>
                <p>
                  Se guardará la revisión actual y se conservará el historial.
                </p>
                {pending === "close" && (
                  <p>El objetivo pasará a completados.</p>
                )}
                {(pending === "continue" || pending === "adjust") && (
                  <p>
                    Empezarán dos bloques nuevos de diez partidas con la misma
                    referencia inicial.
                  </p>
                )}
              </>
            )}
            {pending === "adjust" && (
              <label>
                Nuevo ejercicio
                <input
                  maxLength={500}
                  value={exercise}
                  onChange={(event) => setExercise(event.target.value)}
                />
              </label>
            )}
            <div className="form-actions">
              <Button
                variant="ghost"
                disabled={saving}
                onClick={() => setPreview(null)}
              >
                Cancelar
              </Button>
              <Button
                loading={saving}
                disabled={
                  (pending === "start" && !reference) ||
                  (pending === "adjust" &&
                    (exercise.trim().length < 3 ||
                      exercise.trim() === preview.goal.exercise?.trim()))
                }
                onClick={confirm}
              >
                Confirmar
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
}
