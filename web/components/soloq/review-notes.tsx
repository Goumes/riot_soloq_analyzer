"use client";
import { useRef, useState } from "react";
import { Check, X } from "lucide-react";
import { useFormDraft } from "@/lib/client/form-drafts";
import { readReviewNote, noteOverrides } from "@/lib/domain/review-note";
import { api } from "@/lib/client/api";
import type { Annotation, MatchDetail } from "@/lib/domain/types";
import {
  Badge,
  Button,
  Panel,
  PanelTitle,
  Field,
  date,
  clock,
  type ViewProps,
} from "./shared";
export function ReviewNotes({
  data,
  match,
  reload,
  notify,
  selectedTime,
  onSelect,
  goalId,
  threadId,
  eventId,
  busy,
}: Pick<ViewProps, "data" | "reload" | "notify"> & {
  match: MatchDetail;
  selectedTime: number | null;
  onSelect: (seconds: number, id: string) => void;
  goalId?: string;
  threadId?: string;
  eventId?: string;
  busy: boolean;
}) {
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<Annotation | null>(null);
  const scope = threadId
    ? "thread:" + threadId
    : goalId || selectedTime != null
      ? JSON.stringify([goalId, selectedTime])
      : "new";
  const { draft, capture, clear } = useFormDraft(
    `note:${match.match_id}:${editing?.id ?? scope}`,
  );
  const [formKey, setFormKey] = useState(0);
  const notes = data.annotations.filter((a) => a.match_id === match.match_id);
  const noteTime = editing ? editing.timestamp_seconds : selectedTime;
  const goals = data.context?.active_goals || [];
  const timestamp =
    draft.timestamp ?? (noteTime != null ? clock(noteTime) : "");
  const linkedGoal = draft.goal ?? (editing ? editing.goal_id : goalId) ?? "";
  const context = [
    timestamp || "Partida completa",
    goals.find((g) => g.id === linkedGoal)?.focus,
  ]
    .filter(Boolean)
    .join(" · ");
  const overrides = noteOverrides(editing);
  const formRef = useRef<HTMLFormElement>(null);
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    const f = new FormData(e.currentTarget);
    const body = String(f.get("body")).trim();
    if (!body) return notify("Escribe algo para guardar la nota.", true);
    const parts = readReviewNote(body);
    const t = String(f.get("timestamp") || "")
      .split(":")
      .map(Number);
    const seconds = t.length === 2 ? t[0] * 60 + t[1] : t[0];
    if (!Number.isSafeInteger(seconds) || seconds > match.game_duration_seconds)
      return notify(
        "Elige un instante entre 0:00 y " +
          clock(match.game_duration_seconds) +
          ".",
        true,
      );
    const applied = String(f.get("applied"));
    const linkedEvent = String(f.get("event_id") || "");
    const payload = {
      match_id: match.match_id,
      event_id:
        linkedEvent &&
        match.timeline?.events.some(
          (e) =>
            e.event_id === linkedEvent &&
            Math.floor(e.timestamp_seconds) === seconds,
        ) &&
        String(f.get("timestamp")).trim()
          ? linkedEvent
          : null,
      goal_id: String(f.get("goal")) || null,
      timestamp_seconds:
        Number.isFinite(seconds) && String(f.get("timestamp")).trim()
          ? seconds
          : null,
      kind: f.get("kind") || parts.kind,
      body,
      decision: String(f.get("decision") || "").trim() || parts.decision,
      alternative:
        String(f.get("alternative") || "").trim() || parts.alternative,
      exercise_applied:
        applied === "yes" ? true : applied === "no" ? false : null,
    };
    setSaving(true);
    try {
      await api(
        editing ? `/api/annotations/${editing.id}` : "/api/annotations",
        { method: editing ? "PATCH" : "POST", body: JSON.stringify(payload) },
      );
      await reload();
      clear();
      setEditing(null);
      setFormKey((k) => k + 1);

      notify("Nota guardada.");
    } catch (e) {
      notify((e as Error).message, true);
    } finally {
      setSaving(false);
    }
  }
  async function remove(note: Annotation) {
    if (
      !window.confirm("¿Eliminar esta nota? Esta acción no se puede deshacer.")
    )
      return;
    try {
      await api(`/api/annotations/${note.id}`, { method: "DELETE" });
      await reload();
      notify("Nota eliminada.");
    } catch (e) {
      notify((e as Error).message, true);
    }
  }
  return (
    <>
      <Panel className="reflection-form-panel">
        <form
          key={formKey}
          ref={formRef}
          className="form-stack"
          onSubmit={save}
          onChange={capture}
        >
          <fieldset disabled={saving} className="form-stack note-fields">
            <Field label={editing ? "Editar nota" : "Nota rápida"}>
              <textarea
                name="body"
                defaultValue={draft.body ?? editing?.body}
                rows={3}
                placeholder="¿Qué quieres recordar?"
                required
                maxLength={10000}
                onKeyDown={(e) => {
                  if (
                    (e.ctrlKey || e.metaKey) &&
                    e.key === "Enter" &&
                    !e.nativeEvent.isComposing
                  ) {
                    e.preventDefault();
                    e.currentTarget.form?.requestSubmit();
                  }
                }}
              />
            </Field>
            <div className="note-actions">
              <span>{context}</span>
              <Button loading={saving} type="submit">
                <Check size={15} />
                {editing ? "Guardar cambios" : "Guardar nota"}
              </Button>
              {editing && (
                <Button
                  variant="ghost"
                  type="button"
                  onClick={() => {
                    setEditing(null);
                    setFormKey((k) => k + 1);
                  }}
                >
                  Cancelar edición
                </Button>
              )}
            </div>
            <details
              onInvalidCapture={(e) => {
                e.currentTarget.open = true;
              }}
            >
              <summary>Ajustar detalles</summary>
              <div className="form-stack">
                <input
                  type="hidden"
                  name="event_id"
                  value={
                    draft.event_id ??
                    (editing ? editing.event_id : eventId) ??
                    ""
                  }
                />
                <div className="form-columns">
                  <Field label="Minuto (mm:ss)">
                    <input
                      name="timestamp"
                      defaultValue={timestamp}
                      placeholder="12:30"
                      pattern="[0-9]+(:[0-5][0-9])?"
                    />
                  </Field>
                  <Field label="Tipo de nota">
                    <select
                      name="kind"
                      defaultValue={draft.kind ?? overrides.kind ?? ""}
                    >
                      <option value="">Automático</option>
                      <option value="reflection">Reflexión</option>
                      <option value="positive">Ejemplo positivo</option>
                      <option value="question">Pregunta al coach</option>
                      <option value="review">Revisión</option>
                    </select>
                  </Field>
                </div>
                <Field label="¿Qué intentabas conseguir?">
                  <textarea
                    name="decision"
                    defaultValue={draft.decision ?? overrides.decision}
                    rows={2}
                    placeholder="Se extrae de tu nota si la indicas"
                    maxLength={5000}
                  />
                </Field>
                <Field label="¿Qué alternativa encuentras?">
                  <textarea
                    name="alternative"
                    defaultValue={draft.alternative ?? overrides.alternative}
                    rows={2}
                    placeholder="Se extrae de tu nota si la indicas"
                    maxLength={5000}
                  />
                </Field>
                <Field label="Vincular a un objetivo">
                  <select name="goal" defaultValue={linkedGoal}>
                    <option value="">Sin objetivo vinculado</option>
                    {linkedGoal && !goals.some((g) => g.id === linkedGoal) && (
                      <option value={linkedGoal}>Objetivo anterior</option>
                    )}
                    {goals.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.focus}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="¿Aplicaste el ejercicio?">
                  <select
                    name="applied"
                    defaultValue={
                      draft.applied ??
                      (editing?.exercise_applied === true
                        ? "yes"
                        : editing?.exercise_applied === false
                          ? "no"
                          : "")
                    }
                  >
                    <option value="">Sin evaluar</option>
                    <option value="yes">Sí, pude aplicarlo</option>
                    <option value="no">No, no pude aplicarlo</option>
                  </select>
                </Field>
              </div>
            </details>
          </fieldset>
        </form>
      </Panel>
      {notes.length > 0 && (
        <Panel>
          <PanelTitle title="Notas de esta partida" />
          <div className="notes-list">
            {notes.map((note) => (
              <article key={note.id} className="saved-note">
                <div className="note-header">
                  <Badge
                    tone={
                      note.kind === "positive"
                        ? "mint"
                        : note.kind === "question"
                          ? "gold"
                          : "muted"
                    }
                  >
                    {
                      {
                        reflection: "Reflexión",
                        positive: "Ejemplo positivo",
                        question: "Pregunta",
                        review: "Revisión",
                      }[note.kind]
                    }
                  </Badge>
                  {note.timestamp_seconds != null && (
                    <button
                      className="text-link"
                      disabled={busy}
                      aria-label={
                        "Revisar nota de " + clock(note.timestamp_seconds!)
                      }
                      onClick={() =>
                        onSelect(Math.floor(note.timestamp_seconds!), note.id)
                      }
                    >
                      Revisar · {clock(note.timestamp_seconds)}
                    </button>
                  )}
                  <span>{date(note.created_at)}</span>
                  {note.practice ? (
                    <span>
                      Registro del ejercicio ·{" "}
                      {note.practice.response === "no-opportunity"
                        ? "Sin ocasión"
                        : "Práctica"}
                    </span>
                  ) : (
                    <>
                      <button
                        className="text-link"
                        disabled={saving}
                        onClick={() => {
                          setEditing(note);
                          setFormKey((k) => k + 1);
                          setTimeout(
                            () =>
                              formRef.current?.scrollIntoView({
                                behavior: "smooth",
                              }),
                            30,
                          );
                        }}
                      >
                        Editar
                      </button>
                      <button
                        className="icon-btn"
                        disabled={saving}
                        aria-label="Eliminar nota"
                        onClick={() => remove(note)}
                      >
                        <X size={14} />
                      </button>
                    </>
                  )}
                </div>
                <p>{note.body}</p>
                {note.decision && !note.body.includes(note.decision) && (
                  <p>
                    <strong>Intención:</strong> {note.decision}
                  </p>
                )}
                {note.alternative && !note.body.includes(note.alternative) && (
                  <p>
                    <strong>Alternativa:</strong> {note.alternative}
                  </p>
                )}
                {note.exercise_applied !== null && (
                  <small className={note.exercise_applied ? "mint" : "gold"}>
                    {note.exercise_applied
                      ? "Ejercicio aplicado"
                      : "Ejercicio no aplicado"}
                  </small>
                )}
              </article>
            ))}
          </div>
        </Panel>
      )}
    </>
  );
}
