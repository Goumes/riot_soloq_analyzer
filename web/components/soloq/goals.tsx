"use client";
import { useFormDraft } from "@/lib/client/form-drafts";
import { useWorkspaceState } from "@/lib/client/workspace";
import { trainingRole, roleLabel } from "@/lib/domain/profiles";
import { useState } from "react";
import {
  Check,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  Flag,
  Pause,
  Play,
  Plus,
  Target,
} from "lucide-react";
import { api } from "@/lib/client/api";
import type { Goal } from "@/lib/domain/types";
import {
  Badge,
  Button,
  eligible,
  Empty,
  Field,
  Heading,
  Modal,
  Panel,
  Progress,
  type ViewProps,
} from "./shared";
import { goalCount } from "./overview";

export function GoalsView({ data, reload, notify, navigate }: ViewProps) {
  const [editing, setEditing] = useState<Goal | null | undefined>(undefined);
  const { draft, capture, clear } = useFormDraft(
    `goal:${editing?.id || "new"}`,
  );
  const [defaultStartedAt, setDefaultStartedAt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [showArchived, setShowArchived] = useWorkspaceState(
    "goals.showArchived",
    false,
  );
  const goals = data.context?.active_goals || [];
  const matches = eligible(data.matches, trainingRole(data.context));
  const visible = goals.filter(
    (g) => showArchived || g.status === "active" || g.status === "paused",
  );
  const annotations = data.annotations;
  function openEditor(goal: Goal | null) {
    setDefaultStartedAt(Date.now());
    setEditing(goal);
  }
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const timestamp = String(form.get("started") || "");
    const body = {
      focus: String(form.get("focus") || "").trim(),
      exercise: String(form.get("exercise") || "").trim(),
      champion: String(form.get("champion") || "").trim() || undefined,
      role: editing?.role || trainingRole(data.context),
      review_after_games: Number(form.get("horizon")) || 5,
      success_criterion: String(form.get("criterion") || "").trim(),
      after_game_start_timestamp: timestamp
        ? new Date(timestamp).getTime()
        : Date.now(),
      status: editing?.status || "active",
    };
    if (!body.focus) return;
    setSaving(true);
    try {
      await api(editing ? `/api/goals/${editing.id}` : "/api/goals", {
        method: editing ? "PATCH" : "POST",
        body: JSON.stringify(body),
      });
      await reload();
      clear();
      setEditing(undefined);
      notify(
        editing
          ? "Objetivo actualizado."
          : "Nuevo foco de entrenamiento guardado.",
      );
    } catch (e) {
      notify((e as Error).message, true);
    } finally {
      setSaving(false);
    }
  }
  async function status(goal: Goal, next: Goal["status"]) {
    setSaving(true);
    try {
      await api(`/api/goals/${goal.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: next }),
      });
      await reload();
      notify(
        next === "completed"
          ? "Objetivo completado y conservado en el historial."
          : "Estado del objetivo actualizado.",
      );
    } catch (e) {
      notify((e as Error).message, true);
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <Heading
        eyebrow="PRÁCTICA DELIBERADA"
        title="Tu plan de mejora"
        description="Convierte una observación en un hábito que puedas practicar y revisar."
        action={
          <Button onClick={() => openEditor(null)}>
            <Plus size={16} />
            Nuevo objetivo
          </Button>
        }
      />
      <div className="plan-summary">
        <div>
          <Target size={21} />
          <strong>{goals.filter((g) => g.status === "active").length}</strong>
          <span>focos activos</span>
        </div>
        <div>
          <CheckCircle2 size={21} />
          <strong>
            {goals.filter((g) => g.status === "completed").length}
          </strong>
          <span>objetivos completados</span>
        </div>
        <p>
          Entrena una o dos decisiones a la vez.
          <br />
          <span>Revisa el proceso junto al resultado.</span>
        </p>
      </div>
      <div className="section-caption">
        <span>OBJETIVOS DE ENTRENAMIENTO</span>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
          />
          Mostrar completados y retirados
        </label>
      </div>
      <div className="goals-grid">
        {visible.map((goal, index) => {
          const n = goalCount(goal, matches);
          const total = goal.review_after_games || 5;
          const notes = annotations.filter((a) => a.goal_id === goal.id);
          const applied = notes.filter(
            (a) => a.exercise_applied === true,
          ).length;
          return (
            <Panel
              key={goal.id}
              className={`goal-card ${goal.status !== "active" ? "inactive" : ""}`}
            >
              <div className="goal-card-top">
                <div className="goal-number">
                  {String(index + 1).padStart(2, "0")}
                </div>
                <Badge
                  tone={
                    goal.status === "active"
                      ? "mint"
                      : goal.status === "completed"
                        ? "gold"
                        : "muted"
                  }
                >
                  {goal.status === "active"
                    ? "En entrenamiento"
                    : goal.status === "paused"
                      ? "En pausa"
                      : goal.status === "completed"
                        ? "Completado"
                        : "Retirado"}
                </Badge>
                <button
                  className="icon-btn"
                  aria-label="Editar objetivo"
                  onClick={() => openEditor(goal)}
                >
                  <Edit3 size={17} />
                </button>
              </div>
              <h2>{goal.focus}</h2>
              <div className="goal-label">EL EJERCICIO</div>
              <p className="goal-exercise">
                {goal.exercise ||
                  "Todavía no has definido un ejercicio para este objetivo."}
              </p>
              <div className="goal-label">CÓMO LO REVISAREMOS</div>
              <p>
                {goal.success_criterion ||
                  "Compara tus decisiones y las evidencias al terminar el bloque."}
              </p>
              <div className="goal-tags">
                <Badge>{goal.champion || "Todos los campeones"}</Badge>
                <Badge>
                  {roleLabel(goal.role || trainingRole(data.context))}
                </Badge>
                {n !== null && n >= total && goal.status === "active" && (
                  <Badge tone="gold">Revisión pendiente</Badge>
                )}
              </div>
              <div className="goal-progress-info">
                <span>Bloque de práctica</span>
                <strong>
                  {n ?? "—"} <span>/ {total} partidas</span>
                </strong>
              </div>
              <Progress value={n === null ? 0 : (n / total) * 100} />
              <p className="goal-reflection">
                {notes.length} reflexiones vinculadas · {applied} ejercicios
                declarados como aplicados
              </p>
              <div className="goal-actions">
                <Button variant="secondary" onClick={() => navigate("coach")}>
                  <ClipboardCheck size={15} />
                  Revisar con el coach
                </Button>
                {goal.status === "active" ? (
                  <>
                    <button
                      className="icon-btn"
                      aria-label="Pausar objetivo"
                      title="Pausar objetivo"
                      disabled={saving}
                      onClick={() => status(goal, "paused")}
                    >
                      <Pause size={16} />
                    </button>
                    <button
                      className="icon-btn"
                      aria-label="Completar objetivo"
                      title="Completar objetivo"
                      disabled={saving}
                      onClick={() => status(goal, "completed")}
                    >
                      <Check size={17} />
                    </button>
                  </>
                ) : (
                  <Button
                    variant="ghost"
                    disabled={saving}
                    onClick={() => status(goal, "active")}
                  >
                    <Play size={14} />
                    Activar
                  </Button>
                )}
              </div>
            </Panel>
          );
        })}
      </div>
      {!visible.length && (
        <Panel>
          <Empty
            icon={<Target />}
            title="Define tu siguiente paso"
            description="Empieza con una decisión concreta: qué practicarás, en qué situación y cuándo revisarás el resultado."
            action={
              <Button onClick={() => openEditor(null)}>
                <Plus size={16} />
                Crear objetivo
              </Button>
            }
          />
        </Panel>
      )}
      <Panel className="method-panel">
        <div className="method-icon">
          <Flag size={23} />
        </div>
        <div>
          <h3>El resultado no cuenta toda la historia</h3>
          <p>
            Una buena decisión puede terminar en derrota. Al revisar, registra
            si aplicaste el ejercicio, qué información tenías y qué alternativa
            encontraste. Las métricas ayudan a observar; tu revisión aporta
            contexto.
          </p>
        </div>
      </Panel>
      {editing !== undefined && (
        <Modal
          title={editing ? "Editar objetivo" : "Nuevo foco de entrenamiento"}
          onClose={() => setEditing(undefined)}
        >
          <form onSubmit={save} onChange={capture} className="form-stack">
            <Field label="¿Qué habilidad quieres trabajar?">
              <input
                name="focus"
                defaultValue={draft.focus ?? editing?.focus}
                placeholder="Ej. Conservar la ventaja después de una pelea"
                maxLength={180}
                required
                autoFocus
              />
            </Field>
            <Field label="Ejercicio concreto">
              <textarea
                name="exercise"
                rows={3}
                defaultValue={draft.exercise ?? editing?.exercise}
                placeholder="Cuando ganemos una pelea, revisaré el siguiente objetivo y mi vía de salida antes de seguir avanzando."
                required
              />
            </Field>
            <div className="form-columns">
              <Field label="Campeón" hint="Vacío para todos los campeones.">
                <input
                  name="champion"
                  defaultValue={draft.champion ?? editing?.champion}
                  placeholder="Vacío para cualquier campeón"
                />
              </Field>
              <Field label="Revisar después de">
                <input
                  name="horizon"
                  type="number"
                  min={1}
                  step={1}
                  required
                  defaultValue={
                    draft.horizon ?? editing?.review_after_games ?? 5
                  }
                />
              </Field>
            </div>
            <Field label="¿Qué revisarás al terminar?">
              <textarea
                name="criterion"
                rows={2}
                defaultValue={draft.criterion ?? editing?.success_criterion}
                placeholder="Revisar una decisión por partida y explicar una alternativa."
              />
            </Field>
            <Field
              label="Inicio del bloque"
              hint="Solo cuentan partidas posteriores a esta fecha."
            >
              <input
                name="started"
                type="datetime-local"
                defaultValue={
                  draft.started ??
                  new Date(
                    (editing?.after_game_start_timestamp as number) ||
                      defaultStartedAt,
                  )
                    .toLocaleString("sv-SE")
                    .slice(0, 16)
                    .replace(" ", "T")
                }
              />
            </Field>
            <div className="form-actions">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setEditing(undefined)}
              >
                Cancelar
              </Button>
              <Button loading={saving} type="submit">
                Guardar objetivo
                <Check size={16} />
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
