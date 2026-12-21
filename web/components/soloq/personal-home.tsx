"use client";
import { useRef, useState } from "react";
import { api, currentProfileId, flushPendingWorkspace } from "@/lib/client/api";
import { sendCoachMessage } from "@/lib/client/coach";
import { useWorkspaceState } from "@/lib/client/workspace";
import { useFormDraft } from "@/lib/client/form-drafts";
import type { ChatThread } from "@/lib/domain/chat";
import type { PersonalReport } from "@/lib/domain/personal-progress";
import type { Practice } from "@/lib/domain/personal-records";
import { Button, Field, date, type ViewProps } from "./shared";

type HomeProps = Pick<ViewProps, "data" | "reload" | "navigate" | "openMatch">;
type Turn = {
  label: string;
  content: string;
  ids: string[];
  report?: PersonalReport;
  mode: "discover" | "brief" | "session";
};
export function TrainingTurn({
  data,
  navigate,
  mode,
  content,
  ids,
  report,
  label,
}: HomeProps & Turn) {
  const [thread, setThread] = useWorkspaceState("training.thread", "");
  const [, setSelected] = useWorkspaceState("coach.selectedThread", "");
  const [, setMode] = useWorkspaceState("coach.mode", "chat");
  const [choice] = useWorkspaceState("coach.inference", {});
  const [, setReviewed] = useWorkspaceState("training.reviewed", {});
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [answer, setAnswer] = useState("");
  const [attempts, setAttempts] = useWorkspaceState("training.attempts", {});
  const slot = JSON.stringify([
    mode,
    report?.agreement.id,
    mode === "brief" ? ids[0] : null,
  ]);
  const [, setLast] = useWorkspaceState("training.last", {});

  const profile = data.active_profile_id;
  async function ask() {
    const selection = {
      match_ids: ids,
      goal_ids: report ? [report.goalId] : [],
    };
    const training_turn = { mode, agreementId: report?.agreement.id };
    const key = JSON.stringify([
      profile,
      content,
      selection,
      training_turn,
      choice,
    ]);
    const pending =
      attempts[slot]?.key === key
        ? attempts[slot]
        : { key, id: crypto.randomUUID() };
    let target = thread;
    setBusy(true);
    setError("");
    setAnswer("");
    try {
      if (!target) {
        const created = await api<ChatThread>(
          "/api/coach/threads",
          { method: "POST", body: JSON.stringify(selection) },
          profile,
        );
        if (currentProfileId() !== profile) return;
        target = created.id;
        setThread(created.id);
      }
      setAttempts((prev) => ({ ...prev, [slot]: pending }));
      await flushPendingWorkspace();
      if (currentProfileId() !== profile) return;
      await sendCoachMessage(
        target,
        {
          ...selection,
          training_turn,
          content,
          client_request_id: pending.id,
          ...(choice.model ? { inference: choice } : {}),
        },
        (event) => {
          if (currentProfileId() !== profile) return;
          if (event.type === "error") throw new Error(event.message);
          if (event.type === "done") {
            setAttempts((prev) =>
              Object.fromEntries(
                Object.entries(prev).filter(
                  ([k, v]) => k !== slot || v.id !== pending.id,
                ),
              ),
            );
            setAnswer(event.message.content);
            if (mode === "session" && report) {
              const id = report.agreement.id;
              setLast((old) => ({ ...old, [id]: ids }));
              setReviewed((old) => ({
                ...old,
                [id]: [...new Set([...(old[id] ?? []), ...ids])].slice(-1500),
              }));
            }
          }
        },
        undefined,
        profile,
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      {(mode !== "session" || ids.length > 0) && (
        <Button variant="secondary" disabled={busy} onClick={ask}>
          {busy ? "Consultando…" : error ? "Reintentar · " + label : label}
        </Button>
      )}
      {error && <p role="alert">{error}</p>}
      {answer && <p role="status">{answer}</p>}
      {(answer || error) && thread && (
        <Button
          variant="ghost"
          onClick={() => {
            setSelected(thread);
            setMode("chat");
            navigate("coach");
          }}
        >
          Abrir conversación
        </Button>
      )}
    </div>
  );
}
export function Discovery(props: HomeProps) {
  const [concern, setConcern] = useState("");
  return (
    <div className="form-stack">
      <Field label="¿Qué quieres conseguir?">
        <input
          value={concern}
          maxLength={1000}
          placeholder="Puedes pedir orientación si aún no lo tienes claro"
          onChange={(e) => setConcern(e.target.value)}
        />
      </Field>
      <TrainingTurn
        {...props}
        ids={[]}
        mode="discover"
        label={concern.trim() ? "Contrastar mi inquietud" : "Pedir orientación"}
        content={`Quiero elegir qué entrenar. ${concern.trim() || "Aún no sé por dónde empezar. Pregúntame qué quiero conseguir."} Contrasta mi interpretación con los datos disponibles, incluso si la contradicen. Explica la relevancia, repetición y facilidad de practicar de las alternativas. Si falta historial, pregunta por una situación concreta. Déjame corregir, elegir otra prioridad o aplazarlo sin guardar.`}
      />
    </div>
  );
}
export const responses = {
  tried: "Lo intenté",
  skipped: "No lo intenté",
  "no-opportunity": "No hubo ocasión",
};
export function QuickPractice(props: HomeProps & { report: PersonalReport }) {
  const { report } = props;
  const [id, select] = useState("");
  const rows = report.reading.observations;
  const row = rows.find((o) => o.matchId === id) ?? rows.at(-1);
  if (!row) return null;
  return (
    <div className="form-stack">
      <Field label="Partida de práctica">
        <select value={row.matchId} onChange={(e) => select(e.target.value)}>
          {[...rows].reverse().map((o) => (
            <option key={o.matchId} value={o.matchId}>
              {o.champion} · {date(o.started)} · {o.matchId}
            </option>
          ))}
        </select>
      </Field>
      <p>
        {row.state === "observed"
          ? row.value + " " + report.reading.summary?.unit
          : row.state === "missing"
            ? row.reason
            : row.state === "no-opportunity"
              ? "Sin ocasión"
              : "Reflexión personal"}
      </p>
      <Practice key={row.matchId} {...props} id={row.matchId} />
    </div>
  );
}
function Practice(props: HomeProps & { report: PersonalReport; id: string }) {
  const { report, id, data, openMatch, reload } = props;
  const { agreement, goalId } = report;
  const profile = data.active_profile_id;
  const previous = data.annotations.find(
    (n) =>
      n.match_id === id &&
      n.goal_id === goalId &&
      n.practice?.agreementId === agreement.id,
  );
  const { draft, update, clear } = useFormDraft(`quick:${agreement.id}:${id}`);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [status, setStatus] = useState("");
  const request = useRef({ key: "", id: "" });
  async function save(response: Practice["response"]) {
    const payload = {
      action: "practice",
      goalId,
      agreementId: agreement.id,
      matchId: id,
      profile,
      response,
      previousRequest: previous?.practice?.request ?? null,
      note: draft.note,
    };
    const key = JSON.stringify(payload);
    if (request.current.key !== key)
      request.current = { key, id: crypto.randomUUID() };
    setBusy(true);
    setError("");
    setStatus("");
    try {
      await flushPendingWorkspace();
      if (currentProfileId() !== profile) return;
      await api(
        "/api/personal-training",
        {
          method: "POST",
          body: JSON.stringify({ ...payload, request: request.current.id }),
        },
        profile,
      );
      if (currentProfileId() !== profile) return;
      await reload();
      clear();
      setStatus("Respuesta guardada.");
    } catch (e) {
      setError(
        (e as Error).message + " Vuelve a elegir la respuesta para reintentar.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <p>{agreement.terms.question ?? "¿Probaste el ejercicio?"}</p>
      <Field label="Nota opcional">
        <input
          maxLength={1200}
          value={draft.note ?? previous?.body ?? ""}
          onChange={(e) => update({ note: e.target.value })}
        />
      </Field>
      <div className="evolution-next-actions">
        {(Object.keys(responses) as Practice["response"][]).map((r) => (
          <Button
            key={r}
            variant={
              previous?.practice?.response === r ? "primary" : "secondary"
            }
            aria-pressed={previous?.practice?.response === r}
            aria-disabled={busy}
            onClick={() => {
              if (!busy) void save(r);
            }}
          >
            {responses[r]}
          </Button>
        ))}
        <Button
          variant="ghost"
          onClick={() => setStatus("Puedes continuar sin responder.")}
        >
          Omitir
        </Button>
        <Button
          variant="ghost"
          onClick={() => openMatch(id, { goalId, tab: "review" })}
        >
          Ver partida
        </Button>
        <Button
          variant="ghost"
          onClick={() => openMatch(id, { goalId, tab: "replay" })}
        >
          Revisar jugada con el Coach
        </Button>
      </div>
      <span role="status">{status}</span>
      {error && <p role="alert">{error}</p>}
      <TrainingTurn
        {...props}
        mode="brief"
        ids={[id]}
        label="Consejo para la siguiente partida"
        content={`Dame una observación respaldada de esta partida o explica el límite. Propón una sola acción concreta para mi ejercicio «${agreement.terms.exercise}». Usa mi reflexión si existe. Deja el plan y la revisión de sesión intactos.`}
      />
    </>
  );
}
