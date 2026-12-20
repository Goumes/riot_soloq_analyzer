"use client";
import { PersonalPlan, AgreementEditor } from "./personal-plan";
import { TrainingOutcome } from "./training-outcome";
import { useFormDraft } from "@/lib/client/form-drafts";
import { useWorkspaceState } from "@/lib/client/workspace";
import { trainingRole, roleLabel } from "@/lib/domain/profiles";
import { useState } from "react";
import {
  Check,
  CheckCircle2,
  BarChart3,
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
import {
  TRAINING_METRICS,
  TRAINING_SKILLS,
  goalMetrics,
  trainingMetric,
} from "@/lib/domain/training-metrics";
import { CoachReviewAction } from "./coach-review-action";
import { activeTrainingGoals, practiceEvidence } from "@/lib/domain/evolution";

export function GoalsView({
  data,
  reload,
  notify,
  navigate,
  openMatch,
  addAccount,
}: ViewProps) {
  const [editing, setEditing] = useState<Goal | null | undefined>(undefined);
  const {
    draft,
    capture,
    clear,
    update: updateDraft,
  } = useFormDraft(`goal:${editing?.id || "new"}`);
  const [defaultStartedAt, setDefaultStartedAt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [formDrafts] = useWorkspaceState("forms.drafts", {});
  const [, setEvolutionGoal] = useWorkspaceState("evolution.goalId", "auto");
  const [skill, setSkill] = useState("custom");
  const [metricIds, setMetricIds] = useState<string[]>([]);
  const [showArchived, setShowArchived] = useWorkspaceState(
    "goals.showArchived",
    false,
  );
  const [showOtherRoles, setShowOtherRoles] = useWorkspaceState(
    "goals.showOtherRoles",
    false,
  );
  const goals = data.context?.active_goals || [];
  const role = trainingRole(data.context);
  const matches = eligible(data.matches, role);
  const visible = goals.filter(
    (g) =>
      (showArchived || g.status === "active" || g.status === "paused") &&
      (showOtherRoles || !g.role || g.role === role),
  );
  const annotations = data.annotations;
  const knownMatches = new Set(data.matches.map((match) => match.match_id));
  function openEditor(goal: Goal | null) {
    const saved = formDrafts[`goal:${goal?.id || "new"}`] || {};
    setSkill(saved.skill || goal?.skill || "custom");
    let ids =
      goal?.monitor_metrics ||
      (goal ? goalMetrics(goal).metrics.map((metric) => metric.id) : []);
    try {
      if (saved.metrics) {
        const parsed = JSON.parse(saved.metrics);
        if (
          Array.isArray(parsed) &&
          parsed.every((id) => typeof id === "string")
        )
          ids = parsed;
      }
    } catch {
      /* Keep saved goal indicators when a legacy draft has no structured value. */
    }
    setMetricIds(ids);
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
      review_after_games: String(form.get("horizon") || "").trim()
        ? Number(form.get("horizon"))
        : null,
      skill,
      monitor_metrics: metricIds,
      success_criterion: String(form.get("criterion") || "").trim(),
      after_game_start_timestamp: timestamp
        ? new Date(timestamp).getTime()
        : null,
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
          <Button onClick={() => openEditor(null)} disabled={!data.player}>
            <Plus size={16} />
            Nuevo objetivo
          </Button>
        }
      />
      <div className="plan-summary">
        <div>
          <Target size={21} />
          <strong>{activeTrainingGoals(data).length}</strong>
          <span>focos activos de este rol</span>
        </div>
        <div>
          <CheckCircle2 size={21} />
          <strong>
            {
              goals.filter(
                (g) => g.status === "completed" && (!g.role || g.role === role),
              ).length
            }
          </strong>
          <span>completados en este rol</span>
        </div>
        <p>
          Entrena una o dos decisiones a la vez.
          <br />
          <span>Revisa cómo jugaste, además del resultado.</span>
        </p>
      </div>
      <div className="section-caption">
        <span>OBJETIVOS DE ENTRENAMIENTO</span>
        <div className="goal-visibility-options">
          {goals.some((goal) => goal.role && goal.role !== role) && (
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={showOtherRoles}
                onChange={(event) => setShowOtherRoles(event.target.checked)}
              />
              Mostrar objetivos de otros roles
            </label>
          )}
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
            />
            Mostrar completados y retirados
          </label>
        </div>
      </div>
      <div className="goals-grid">
        {visible.map((goal, index) => {
          if (goal.agreement)
            return (
              <PersonalPlan
                key={goal.agreement.id}
                {...{ data, reload, notify, openMatch, navigate, goal }}
              />
            );
          const progress = practiceEvidence(
            goal,
            goal.agreement || goal.role ? data.matches : matches,
            annotations,
          );
          const n = progress.count;
          const total = goal.review_after_games;
          const notes = annotations.filter((a) => a.goal_id === goal.id);
          const activeForRole =
            goal.status === "active" && (!goal.role || goal.role === role);
          const reviewIds = progress.review_batch_match_ids.length
            ? progress.review_batch_match_ids
            : progress.match_ids.slice(-5);
          const reviewMatch = reviewIds.at(-1);
          const savedReflection = notes.find((note) =>
            knownMatches.has(note.match_id),
          );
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
                  disabled={!!goal.outcome}
                  title={
                    goal.outcome
                      ? "Usa Ajustar ejercicio en Seguimiento"
                      : undefined
                  }
                  onClick={() => openEditor(goal)}
                >
                  <Edit3 size={17} />
                </button>
              </div>
              <h2 id={`review-goal-${goal.id}`} tabIndex={-1}>
                {goal.focus}
              </h2>
              <div className="goal-label">EL EJERCICIO</div>
              <p className="goal-exercise">
                {goal.exercise ||
                  "Todavía no has definido un ejercicio para este objetivo."}
              </p>
              <div className="goal-label">CÓMO LO REVISAREMOS</div>
              <p>
                {goal.success_criterion ||
                  "Después de estas partidas, revisa qué probaste y cómo salió."}
              </p>
              <div className="goal-tags">
                <Badge>{goal.champion || "Todos los campeones"}</Badge>
                <Badge>
                  {roleLabel(goal.role || trainingRole(data.context))}
                </Badge>
                {progress.review_due && (
                  <Badge tone="gold">Revisión pendiente</Badge>
                )}
              </div>
              <div className="goal-progress-info">
                <span>Bloque de práctica</span>
                <strong>
                  {n ?? "—"} <span>{total ? `/ ${total}` : ""} partidas</span>
                </strong>
              </div>
              {total && n !== null && <Progress value={(n / total) * 100} />}
              {n === null && (
                <p className="evolution-context-note">
                  Falta la fecha de inicio del objetivo para contar su bloque.
                </p>
              )}
              <p className="goal-reflection">
                {notes.length} reflexiones vinculadas
                {n !== null
                  ? ` · ${progress.applied} partidas en las que marcaste que lo probaste`
                  : " · Añade una fecha de inicio para revisar el bloque"}
              </p>
              <TrainingOutcome
                key={data.active_profile_id}
                data={data}
                goal={goal}
                controls={{ reload, notify }}
                openMatch={openMatch}
              />
              <div className="goal-actions">
                {activeForRole && reviewMatch && (
                  <button
                    id={`review-plan-${goal.id}-${reviewMatch}`}
                    className="text-link"
                    aria-label={`Abrir partida de práctica de ${goal.focus}`}
                    onClick={() =>
                      openMatch(reviewMatch, { goalId: goal.id, tab: "review" })
                    }
                  >
                    Abrir partida de práctica
                  </button>
                )}
                {activeForRole && reviewIds.length > 0 && (
                  <CoachReviewAction
                    goal={goal}
                    matchIds={reviewIds}
                    navigate={navigate}
                    label="Revisar partidas de práctica"
                  />
                )}
                {activeForRole && (
                  <button
                    className="text-link"
                    onClick={() => {
                      setEvolutionGoal(goal.id);
                      navigate("evolution");
                    }}
                  >
                    <BarChart3 size={15} />
                    Ver evolución
                  </button>
                )}
                {!activeForRole && savedReflection && (
                  <button
                    id={`review-note-${goal.id}-${savedReflection.match_id}`}
                    className="text-link"
                    onClick={() =>
                      openMatch(savedReflection.match_id, {
                        goalId: goal.id,
                        tab: "review",
                        ...(savedReflection.timestamp_seconds != null
                          ? { time: savedReflection.timestamp_seconds }
                          : {}),
                      })
                    }
                  >
                    Ver reflexión guardada
                  </button>
                )}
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
                      disabled={saving || !!goal.outcome}
                      onClick={() => status(goal, "completed")}
                    >
                      <Check size={17} />
                    </button>
                  </>
                ) : (
                  <Button
                    variant="ghost"
                    disabled={
                      saving || goal.outcome?.reviews.at(-1)?.action === "close"
                    }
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
              <Button
                onClick={() =>
                  data.player
                    ? openEditor(null)
                    : addAccount
                      ? addAccount()
                      : navigate("data")
                }
              >
                <Plus size={16} />
                {data.player ? "Crear objetivo" : "Conectar una cuenta"}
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
      {editing === null && (
        <AgreementEditor
          {...{ data, reload, notify }}
          action="start"
          onClose={() => setEditing(undefined)}
        />
      )}
      {editing && (
        <Modal
          title={editing ? "Editar objetivo" : "Nuevo foco de entrenamiento"}
          onClose={() => setEditing(undefined)}
        >
          <form onSubmit={save} onChange={capture} className="form-stack">
            <Field label="¿Qué habilidad quieres trabajar?">
              <input
                name="focus"
                defaultValue={draft.focus ?? editing?.focus}
                placeholder="Una habilidad que quieras mejorar"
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
                placeholder="Cuándo probarlo, qué hacer y qué revisar después."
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
              <Field
                label="Habilidad del objetivo"
                hint="Elige qué estás practicando para ver los indicadores relacionados."
              >
                <select
                  name="skill"
                  value={skill}
                  onChange={(event) => {
                    event.stopPropagation();
                    const value = event.target.value;
                    const recommended =
                      TRAINING_SKILLS.find((skill) => skill.id === value)
                        ?.metrics || [];
                    const next = [
                      ...metricIds.filter((id) => !trainingMetric(id)),
                      ...recommended,
                    ];
                    setSkill(value);
                    setMetricIds(next);
                    updateDraft({
                      skill: value,
                      metrics: JSON.stringify(next),
                    });
                  }}
                >
                  {!TRAINING_SKILLS.some((option) => option.id === skill) && (
                    <option value={skill}>Habilidad personalizada</option>
                  )}
                  {TRAINING_SKILLS.map((skill) => (
                    <option key={skill.id} value={skill.id}>
                      {skill.label}
                    </option>
                  ))}
                </select>
              </Field>
              <input
                type="hidden"
                name="metrics"
                value={JSON.stringify(metricIds)}
              />
              <details className="disclosure goal-metric-editor">
                <summary>
                  Elegir qué medir en Evolución (
                  {metricIds.filter((id) => trainingMetric(id)).length})
                </summary>
                <p>
                  Puedes cambiar los indicadores sin cambiar el ejercicio. Si no
                  hay datos fiables, se mostrará su ausencia.
                </p>
                <div className="goal-metric-options">
                  {TRAINING_METRICS.map((metric) => (
                    <label className="checkbox-label" key={metric.id}>
                      <input
                        type="checkbox"
                        checked={metricIds.includes(metric.id)}
                        onChange={(event) => {
                          event.stopPropagation();
                          const next = event.target.checked
                            ? [...metricIds, metric.id]
                            : metricIds.filter((id) => id !== metric.id);
                          setMetricIds(next);
                          updateDraft({ metrics: JSON.stringify(next) });
                        }}
                      />
                      {metric.label}
                    </label>
                  ))}
                </div>
                {metricIds.some((id) => !trainingMetric(id)) && (
                  <p>
                    Este objetivo contiene criterios de revisión adicionales del
                    coach. Se conservarán al guardar.
                  </p>
                )}
              </details>
              <Field label="Revisar después de">
                <input
                  name="horizon"
                  type="number"
                  min={1}
                  step={1}
                  defaultValue={
                    draft.horizon ?? editing.review_after_games ?? ""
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
                  (editing && editing.after_game_start_timestamp == null
                    ? ""
                    : new Date(
                        editing?.after_game_start_timestamp ?? defaultStartedAt,
                      )
                        .toLocaleString("sv-SE")
                        .slice(0, 16)
                        .replace(" ", "T"))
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
