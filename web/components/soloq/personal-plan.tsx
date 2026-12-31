"use client";
import { ContextChat } from "./coach-chat";
import { useWorkspaceState } from "@/lib/client/workspace";
import { trainingPopulation } from "@/lib/domain/training-reading";
import { useRef, useState } from "react";
import { api, currentProfileId } from "@/lib/client/api";
import { useFormDraft } from "@/lib/client/form-drafts";
import { ROLE_LABELS } from "@/lib/domain/profiles";
import {
  TRAINING_METRICS,
  trainingMetric,
} from "@/lib/domain/training-metrics";
import { agreementInputSchema } from "@/lib/domain/training-agreement";
import type { Decision } from "@/lib/domain/personal-records";
import type { Goal } from "@/lib/domain/types";
import { AgreementSummary } from "./agreement-summary";
import { TrainingOutcome } from "./training-outcome";
import type { ChatThread } from "@/lib/domain/chat";
import {
  Button,
  Field,
  Modal,
  Panel,
  clock,
  date,
  type ViewProps,
} from "./shared";

type Props = Pick<ViewProps, "data" | "reload" | "notify" | "openMatch">;
type Action = Decision["action"] | "start";
const actions = {
  start: "Guardar objetivo",
  keep: "Mantener",
  adjust: "Ajustar",
  achieved: "Cerrar por logro",
  abandoned: "Abandonar",
  resume: "Retomar",
};
const fields = {
  priority: "¿Qué habilidad quieres trabajar?",
  reason: "¿Por qué te importa?",
  situation: "Situación para practicar",
  exercise: "Ejercicio concreto",
  success: "¿Cómo sabrás si lo hiciste bien?",
  question: "Pregunta de reflexión",
  reviewWhen: "¿Cuándo lo revisarás?",
  adjustWhen: "¿Cuándo lo ajustarás?",
  closeWhen: "¿Cuándo lo darás por logrado?",
} as const;
export function AgreementEditor({
  data,
  goal,
  action,
  onClose,
  reload,
  notify,
}: Omit<Props, "openMatch"> & {
  goal?: Goal;
  action: Action;
  onClose: () => void;
}) {
  const original = goal?.agreement?.terms;
  const version = goal?.agreement?.id;
  const { draft, capture, clear } = useFormDraft(
    version ? `plan:${action}:${version}` : "goal:new",
  );
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const request = useRef({ key: "", id: "" });
  const previous = original?.measure;
  const [metric, setMetric] = useState(
    draft.metric ?? (previous ? "keep" : ""),
  );
  const editing = ["start", "adjust", "resume"].includes(action);
  const profile = data.active_profile_id;
  const [last] = useWorkspaceState("training.last", {});
  const [omitted] = useWorkspaceState("training.omitted", {});
  const excluded = omitted[JSON.stringify([goal?.id, version])] ?? [];
  const observations =
    action === "resume" && goal?.agreement
      ? trainingPopulation(goal.agreement, data.matches)
          .practice.filter(
            (m) =>
              m.game_start_timestamp >
              (goal.personal_history?.decisions.at(-1)?.at ?? Infinity),
          )
          .map((m) => ({
            matchId: m.match_id,
            started: m.game_start_timestamp,
            champion: m.champion,
          }))
      : (data.personal_training?.find((r) => r.agreement.id === version)
          ?.reading.observations ?? []);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (k: string) => String(form.get(k) ?? "").trim() || undefined;
    const metricInfo = trainingMetric(metric);
    const terms = editing
      ? agreementInputSchema.safeParse({
          ...Object.fromEntries(Object.keys(fields).map((k) => [k, value(k)])),
          population: {
            queue: 420,
            role: value("role"),
            champion: value("champion"),
            patch: value("patch"),
          },
          reviewAfterGames: value("games") ? Number(value("games")) : undefined,
          measure:
            metric === "keep"
              ? previous
              : metricInfo
                ? {
                    rule: { source: "metric", metric, aggregate: "mean" },
                    unit: metricInfo.unit,
                    reference: Number(value("reference")),
                    minimumGames: Number(value("minimum")),
                    windowGames: value("window")
                      ? Number(value("window"))
                      : undefined,
                    target: {
                      direction: value("direction"),
                      threshold: Number(value("threshold")),
                    },
                  }
                : undefined,
        })
      : null;
    if (terms && !terms.success) {
      setError(terms.error.issues[0].message);
      return;
    }
    const payload = {
      profile,
      action,
      confirmed: true,
      terms: terms?.data,
      ...(goal
        ? {
            goalId: goal.id,
            agreementId: version,
            reason: value("decision"),
            matchIds: form.getAll("match"),
          }
        : {}),
    };
    const key = JSON.stringify(payload);
    if (request.current.key !== key)
      request.current = { key, id: crypto.randomUUID() };
    setBusy(true);
    setError("");
    try {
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
      onClose();
      notify("Acuerdo guardado.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title={
        goal
          ? actions[action] + " · " + goal.focus
          : "Nuevo foco de entrenamiento"
      }
      onClose={onClose}
    >
      <form className="form-stack" onSubmit={submit} onChange={capture}>
        {editing && (
          <>
            {(Object.keys(fields) as (keyof typeof fields)[]).map((k) => (
              <Field key={k} label={fields[k]}>
                <input
                  name={k}
                  maxLength={500}
                  required={k !== "question" || !metric}
                  defaultValue={draft[k] ?? original?.[k]}
                />
              </Field>
            ))}
            <Field label="Partidas hasta revisar (opcional)">
              <input
                name="games"
                type="number"
                min={1}
                defaultValue={draft.games ?? original?.reviewAfterGames}
              />
            </Field>
            <div className="form-columns">
              <Field label="Rol en Solo/Dúo">
                <select
                  name="role"
                  defaultValue={draft.role ?? original?.population.role}
                >
                  <option value="">Todos los roles</option>
                  {Object.entries(ROLE_LABELS).map(([v, label]) => (
                    <option key={v} value={v}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Campeón">
                <input
                  name="champion"
                  defaultValue={draft.champion ?? original?.population.champion}
                />
              </Field>
              <Field label="Parche">
                <input
                  name="patch"
                  defaultValue={draft.patch ?? original?.population.patch}
                />
              </Field>
            </div>
            <Field label="Medida">
              <select
                name="metric"
                value={metric}
                onChange={(e) => setMetric(e.target.value)}
              >
                <option value="">Solo reflexión</option>
                {previous && (
                  <option value="keep">Conservar medida actual</option>
                )}
                {TRAINING_METRICS.map((m) => (
                  <option key={m.id} value={m.id}>
                    Media · {m.label} ({m.unit})
                  </option>
                ))}
              </select>
            </Field>
            {metric === "keep" && original && (
              <AgreementSummary terms={original} measureOnly />
            )}
            {trainingMetric(metric) && (
              <div className="form-columns" key={metric}>
                <Field label="Valor de referencia">
                  <input
                    required
                    type="number"
                    step="any"
                    name="reference"
                    defaultValue={draft.reference}
                  />
                </Field>
                <Field label="Dirección">
                  <select
                    required
                    name="direction"
                    defaultValue={draft.direction ?? ""}
                  >
                    <option value="">Elegir</option>
                    <option value="up">Subir</option>
                    <option value="down">Bajar</option>
                  </select>
                </Field>
                <Field label="Cambio mínimo">
                  <input
                    required
                    type="number"
                    step="any"
                    min={0}
                    name="threshold"
                    defaultValue={draft.threshold}
                  />
                </Field>
                <Field label="Mínimo de partidas válidas">
                  <input
                    required
                    name="minimum"
                    type="number"
                    min={1}
                    defaultValue={draft.minimum}
                  />
                </Field>
                <Field label="Partidas por bloque para comparar (opcional)">
                  <input
                    name="window"
                    type="number"
                    min={1}
                    defaultValue={draft.window}
                  />
                </Field>
              </div>
            )}
          </>
        )}
        {goal && (
          <>
            <Field label="Motivo de la decisión">
              <textarea
                name="decision"
                required
                maxLength={2000}
                defaultValue={draft.decision}
              />
            </Field>
            {observations.length > 0 && (
              <fieldset>
                <legend>Evidencia del ejercicio</legend>
                {observations
                  .slice(-30)
                  .reverse()
                  .map((o) => (
                    <label className="checkbox-label" key={o.matchId}>
                      <input
                        type="checkbox"
                        name="match"
                        value={o.matchId}
                        defaultChecked={
                          action !== "resume" &&
                          !excluded.includes(o.matchId) &&
                          (last[version!]?.includes(o.matchId) ?? false)
                        }
                      />
                      {o.champion} · {date(o.started)} · {o.matchId}
                    </label>
                  ))}
              </fieldset>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <Button type="submit" disabled={busy}>
          {goal ? "Confirmar · " : ""}
          {actions[action]}
        </Button>
      </form>
    </Modal>
  );
}
export function PersonalPlan(
  props: Props & Pick<ViewProps, "navigate"> & { goal: Goal },
) {
  const { goal, openMatch } = props;
  const practice = trainingPopulation(goal.agreement!, props.data.matches)
    .practice.slice(-5)
    .map((m) => m.match_id);
  const [reviews, setReviews] = useState<ChatThread[]>();
  async function showReviews() {
    const profile = props.data.active_profile_id;
    try {
      const threads = await api<ChatThread[]>(
        "/api/coach/threads",
        {},
        profile,
      );
      if (profile === currentProfileId())
        setReviews(
          threads.filter((t) => t.review?.exercise?.goal_id === goal.id),
        );
    } catch (error) {
      props.notify((error as Error).message, true);
    }
  }
  const [action, setAction] = useState<Action>();
  const options: Action[] =
    goal.status === "active"
      ? ["keep", "adjust", "achieved", "abandoned"]
      : ["resume"];
  return (
    <Panel className="goal-card">
      <h2 id={`review-goal-${goal.id}`} tabIndex={-1}>
        {goal.focus}
      </h2>
      <AgreementSummary terms={goal.agreement!.terms} view={props} />
      {goal.status === "active" && (
        <ContextChat
          {...props}
          context={{
            label: "Entrenamiento · " + goal.focus,
            match_ids: practice,
            goal_ids: [goal.id],
            training_turn: {
              mode: practice.length ? "session" : "prepare",
              agreementId: goal.agreement!.id,
            },
          }}
        />
      )}
      <TrainingOutcome {...props} agreementShown />
      <Button variant="ghost" onClick={showReviews}>
        Consultar jugadas del ejercicio
      </Button>
      {reviews?.length === 0 && (
        <p role="status">Todavía no hay jugadas vinculadas a este ejercicio.</p>
      )}
      {reviews?.map((t) => {
        const point = t.review!;
        return (
          <Button
            key={t.id}
            variant="secondary"
            onClick={() =>
              openMatch(point.match_id, {
                goalId: goal.id,
                tab: "replay",
                time: point.seconds,
                review: t.id,
              })
            }
          >
            {point.match_id} · {clock(point.seconds)} ·{" "}
            {point.exercise?.agreement_id === goal.agreement?.id
              ? "Ejercicio actual"
              : "Versión anterior"}
          </Button>
        );
      })}
      <div className="evolution-next-actions">
        {options.map((a) => (
          <Button variant="secondary" key={a} onClick={() => setAction(a)}>
            {actions[a]}
          </Button>
        ))}
      </div>
      {goal.personal_history && (
        <details>
          <summary>Historial de decisiones</summary>
          {goal.personal_history.decisions.map((d) => (
            <div key={d.request}>
              <p>
                <strong>
                  {actions[d.action]} · {date(d.at)}
                </strong>{" "}
                · {d.reason}
              </p>
              <p>
                {goal.personal_history?.versions.find(
                  (v) => v.id === d.agreementId,
                )?.terms.exercise ?? goal.exercise}
              </p>
              {d.evidence.map((e) => (
                <Button
                  key={e.matchId}
                  variant="ghost"
                  onClick={() =>
                    openMatch(e.matchId, { goalId: goal.id, tab: "review" })
                  }
                >
                  {e.matchId} · {e.value ?? "Sin medida"}
                </Button>
              ))}
            </div>
          ))}
        </details>
      )}
      {action && (
        <AgreementEditor
          {...props}
          action={action}
          onClose={() => setAction(undefined)}
        />
      )}
    </Panel>
  );
}
