"use client";
import { Guide } from "./review-guide";
import { DecisionReview, type Decision } from "./decision-review";
import { OfficialReplay } from "./official-replay";
import { useEffect, useRef, useState } from "react";
import { api, currentProfileId } from "@/lib/client/api";
import { sendCoachMessage } from "@/lib/client/coach";
import { useWorkspaceState } from "@/lib/client/workspace";
import type { ChatThread, ChatMessage, ReviewPoint } from "@/lib/domain/chat";
import { reviewCandidates, type ReviewGuide } from "@/lib/domain/replay-review";
import type { ChatMessageInput } from "@/lib/domain/chat";
import type { MatchDetail } from "@/lib/domain/types";
import {
  Button,
  Field,
  Panel,
  PanelTitle,
  clock,
  type ViewProps,
} from "./shared";

export function ReplayReview({
  match,
  data,
  goalId,
  initialThread,
  selectedTime,
  onSelect,
  readClock,
  openMatch,
}: Pick<ViewProps, "data" | "openMatch"> & {
  match: MatchDetail;
  goalId?: string;
  initialThread?: string;
  selectedTime: number | null;
  onSelect: (time: number) => void;
  readClock: () => number | null;
}) {
  const profile = data.active_profile_id;
  const [choice] = useWorkspaceState("coach.inference", {});
  const [time, setTime] = useState(clock(selectedTime ?? 0));
  const [topic, setTopic] =
    useState<NonNullable<ChatMessageInput["suggest_moments"]>>("all");
  const [suggestions, setSuggestions] = useState<ReturnType<
    typeof reviewCandidates
  > | null>(null);
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [active, setActive] = useState(initialThread ?? "");
  const thread = threads.find((t) => t.id === active);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [drafts, setDrafts] = useWorkspaceState("coach.replayDrafts", {});
  const [modes, setModes] = useWorkspaceState("coach.replayModes", {});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<{ key: string; id: string } | null>(null);
  const goal = data.context?.active_goals.find((g) => g.id === goalId);
  const [guides, setGuides] = useWorkspaceState("coach.guides", {});
  const guideKey = JSON.stringify([match.match_id, goal?.agreement?.id]);
  const guide = guides[guideKey];
  const decision: Decision | undefined = Object.hasOwn(modes, active)
    ? (modes[active] ?? undefined)
    : guide?.steps.some((step) => step.thread === active)
      ? { phase: "initial", method: "question" }
      : undefined;
  function setDecision(value?: Decision) {
    setModes((old) => ({ ...old, [active]: value ?? null }));
  }
  function saveGuide(value: ReviewGuide) {
    setGuides((old) => ({ ...old, [guideKey]: value }));
  }
  function resume(id: string) {
    const saved = threads.find((t) => t.id === id);
    const step = guide.steps.find((s) => s.thread === id);
    if (
      !saved ||
      (step &&
        (step.seconds !== saved.review?.seconds ||
          (step.event && step.event !== saved.review?.event_id)))
    )
      return setError("Esta conversación no está disponible en el perfil.");
    select(saved);
  }
  function openStep(index: number) {
    const step = guide.steps[index];
    if (step.thread) return resume(step.thread);
    void mark(step.seconds, { event_id: step.event }, index);
  }
  const notes = data.annotations.filter(
    (n) => n.match_id === match.match_id && n.timestamp_seconds != null,
  );
  const endpoint = "/api/coach/threads";
  const url = endpoint + "/" + encodeURIComponent(active);
  const draft = drafts[active] ?? "";
  const point = thread?.review;
  useEffect(() => {
    const controller = new AbortController();
    api<ChatThread[]>(endpoint, { signal: controller.signal }, profile)
      .then((rows) => {
        if (!controller.signal.aborted)
          setThreads((old) => [
            ...old,
            ...rows.filter(
              (t) =>
                t.review?.match_id === match.match_id &&
                !old.some((saved) => saved.id === t.id),
            ),
          ]);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [profile, match.match_id]);
  const hasPoint = !!point;
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    if (!hasPoint) return;
    const controller = new AbortController();
    api<{ messages: ChatMessage[]; thread: ChatThread }>(
      url,
      { signal: controller.signal },
      profile,
    )
      .then((row) => {
        if (controller.signal.aborted) return;
        setMessages(row.messages);
        setThreads((old) =>
          old.map((t) => (t.id === row.thread.id ? row.thread : t)),
        );
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [url, profile, hasPoint, refresh]);
  function select(t: ChatThread, index?: number) {
    const guided =
      index !== undefined || guide?.steps.some((s) => s.thread === t.id);
    if (guide)
      saveGuide({
        ...guide,
        steps: guide.steps.map((s, i) =>
          i === index ? { ...s, thread: t.id } : s,
        ),
        ...(guided ? { pending: t.id } : { free: t.id }),
      });
    const seconds = t.review!.seconds;
    setTime(clock(seconds));
    onSelect(seconds);
    if (active !== t.id) {
      setMessages([]);
    }
    setActive(t.id);
    setError("");
    setRefresh((n) => n + 1);
  }
  async function mark(
    seconds: number,
    extra: Partial<Pick<ReviewPoint, "event_id" | "annotation_id">> = {},
    index?: number,
  ) {
    if (
      !Number.isInteger(seconds) ||
      seconds < 0 ||
      seconds > match.game_duration_seconds
    ) {
      setError(
        "Indica un instante entre 0:00 y " +
          clock(match.game_duration_seconds) +
          ".",
      );
      return;
    }
    const review: ReviewPoint = {
      version: 1,
      match_id: match.match_id,
      seconds,
      ...extra,
      ...(goal?.agreement
        ? { exercise: { goal_id: goal.id, agreement_id: goal.agreement.id } }
        : {}),
    };
    setBusy(true);
    try {
      const created = await api<ChatThread>(
        endpoint,
        {
          method: "POST",
          body: JSON.stringify({
            title: match.champion + " · " + clock(seconds),
            review,
          }),
        },
        profile,
      );
      if (currentProfileId() !== profile) return;
      setThreads((old) => [created, ...old]);
      select(created, index);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function send(suggest = false) {
    const content =
      draft.trim() ||
      (suggest
        ? "¿Qué jugadas de esta selección conviene revisar y por qué?"
        : "");
    if (!content || !point || busy) return;
    setBusy(true);
    setError("");
    const key = JSON.stringify([
      active,
      content,
      choice,
      suggest ? topic : decision,
    ]);
    if (request.current?.key !== key)
      request.current = { key, id: crypto.randomUUID() };
    try {
      await sendCoachMessage(
        active,
        {
          content,
          client_request_id: request.current.id,
          ...(suggest ? { suggest_moments: topic } : { decision }),
          ...(choice.model ? { inference: choice } : {}),
        },
        (event) => {
          if (event.type === "error") throw new Error(event.message);
          if (event.type === "done" && currentProfileId() === profile) {
            request.current = null;
            setDrafts((old) => {
              const next = { ...old };
              delete next[active];
              return next;
            });
          }
        },
        undefined,
        profile,
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      setRefresh((n) => n + 1);
    }
  }
  async function confirmAnswer(id: string) {
    setBusy(true);
    setError("");
    try {
      const updated = await api<ChatThread>(
        url + "/confirm-review",
        {
          method: "POST",
          body: JSON.stringify({ message_id: id, profile_id: profile }),
        },
        profile,
      );
      setThreads((old) => old.map((t) => (t.id === active ? updated : t)));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Panel className="replay-review">
      <PanelTitle
        title="Revisar con el Coach"
        subtitle={
          goal?.agreement?.terms.exercise ??
          "Marca el tiempo de juego. Solo enviar una pregunta consume una consulta."
        }
      />
      <Guide
        match={match}
        guide={guide}
        active={thread}
        save={saveGuide}
        open={openStep}
        resume={resume}
        busy={busy}
      />
      {data.settings.replay_control ? (
        <OfficialReplay
          key={JSON.stringify([profile, match.match_id])}
          profile={profile}
          match={match.match_id}
          selected={thread?.review?.seconds}
          busy={busy}
          mark={mark}
        />
      ) : (
        <p className="muted">
          Control de la repetición oficial sin verificar en este equipo. Puedes
          marcar un instante a mano o desde un vídeo local.
        </p>
      )}
      <div className="vod-actions">
        <Field label="Instante de juego (mm:ss)">
          <input value={time} onChange={(e) => setTime(e.target.value)} />
        </Field>
        <Button
          disabled={busy}
          onClick={() => {
            const parts = /^(\d+):([0-5]\d)$/.exec(time.trim());
            void mark(parts ? Number(parts[1]) * 60 + Number(parts[2]) : NaN);
          }}
        >
          Fijar jugada
        </Button>
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => {
            const seconds = readClock();
            if (seconds === null)
              setError("Abre un vídeo o introduce el instante de juego.");
            else void mark(seconds);
          }}
        >
          Marcar desde el vídeo
        </Button>
      </div>
      <div className="vod-actions">
        <Field label="Qué quieres revisar">
          <select
            value={topic}
            onChange={(e) => {
              setTopic(e.target.value as typeof topic);
              setSuggestions(null);
            }}
          >
            <option value="all">Muertes y objetivos</option>
            <option value="player_deaths">Mis muertes</option>
            <option value="late_player_deaths">
              Muertes desde el minuto 20
            </option>
            <option value="objective_events">Objetivos y estructuras</option>
          </select>
        </Field>
        <Button
          variant="secondary"
          onClick={() => setSuggestions(reviewCandidates(match, topic))}
        >
          Sugerir jugadas
        </Button>
      </div>
      {suggestions?.length === 0 && (
        <p role="status">
          No hay eventos verificados para esta selección. Puedes fijar un
          instante manualmente.
        </p>
      )}
      {suggestions?.map((m) => (
        <Button
          key={m.reference_id}
          disabled={busy}
          variant="ghost"
          onClick={() =>
            mark(Math.floor(m.seconds), { event_id: m.reference_id })
          }
        >
          {clock(m.seconds)} · {m.label}
        </Button>
      ))}
      {notes.map((n) => (
        <Button
          key={n.id}
          variant="ghost"
          disabled={busy}
          onClick={() =>
            mark(Math.floor(n.timestamp_seconds!), { annotation_id: n.id })
          }
        >
          Desde nota · {clock(n.timestamp_seconds!)} · {n.body.slice(0, 60)}
        </Button>
      ))}
      {threads.length > 0 && (
        <div className="vod-actions">
          {threads.map((t) => (
            <Button
              key={t.id}
              disabled={busy}
              variant={active === t.id ? "secondary" : "ghost"}
              onClick={() => select(t)}
            >
              Retomar {clock(t.review!.seconds)} ·{" "}
              {t.review?.confirmed_message_id
                ? "Conclusión confirmada"
                : t.title}
            </Button>
          ))}
        </div>
      )}
      {point && (
        <>
          <h3>Jugada fijada · {clock(point.seconds)}</h3>
          {!decision && !!suggestions?.length && (
            <Button
              disabled={busy}
              variant="secondary"
              onClick={() => send(true)}
            >
              Pedir al Coach que priorice las jugadas con mi pregunta
            </Button>
          )}
          {messages.map((m) => (
            <article key={m.id}>
              <strong>
                {m.role === "user"
                  ? "Tú"
                  : m.id === point.confirmed_message_id
                    ? "Conclusión confirmada"
                    : "Coach · interpretación"}
              </strong>
              <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                {m.content || m.error_message || "Respuesta pendiente"}
              </p>
              {m.review_links?.map((link) => (
                <Button
                  key={link.thread_id}
                  variant="ghost"
                  onClick={() =>
                    openMatch(link.match_id, {
                      tab: "replay",
                      time: link.seconds,
                      review: link.thread_id,
                    })
                  }
                >
                  Ver antecedente · {link.match_id} · {clock(link.seconds)}
                </Button>
              ))}
              {m.role === "assistant" &&
                m.status === "completed" &&
                m.id !== point.confirmed_message_id && (
                  <Button
                    variant="ghost"
                    disabled={busy}
                    onClick={() => confirmAnswer(m.id)}
                  >
                    Confirmar como conclusión de la jugada
                  </Button>
                )}
            </article>
          ))}
          <DecisionReview
            key={active}
            match={match}
            point={point}
            decision={decision}
            change={setDecision}
            disabled={busy}
          />
          <Field
            label="Pregunta al Coach"
            hint="Solo texto y cronología disponible. Confirmar una conclusión no modifica el plan."
          >
            <textarea
              disabled={busy}
              maxLength={20000}
              value={draft}
              onChange={(e) =>
                setDrafts({ ...drafts, [active]: e.target.value })
              }
            />
          </Field>
          <Button disabled={busy || !draft.trim()} onClick={() => send()}>
            {busy ? "Consultando…" : "Enviar pregunta"}
          </Button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </Panel>
  );
}
