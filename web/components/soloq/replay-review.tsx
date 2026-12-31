"use client";
import { CoachChatWidget } from "./coach-chat";
import { BookOpen, Clock3, ArrowRight } from "lucide-react";
import { TimelinePanel } from "./review-timeline";
import { ReviewNotes } from "./review-notes";
import { Guide, withThreads, regenerate, isAvailable } from "./review-guide";
import { DecisionReview, questionAt } from "./decision-review";
import { ManualReplay, OfficialReplay } from "./official-replay";
import { useEffect, useState, useRef } from "react";
import { api, currentProfileId } from "@/lib/client/api";

import { useWorkspaceState } from "@/lib/client/workspace";
import type { ChatThread, ReviewPoint } from "@/lib/domain/chat";
import { type ReviewGuide } from "@/lib/domain/replay-review";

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
  selectedThread,
  initialTool,
  selectedTime,
  onSelect,
  readClock,
  children,
  videoOptions,
  hasVideo,
  ...view
}: ViewProps & {
  children: React.ReactNode;
  videoOptions: React.ReactNode;
  hasVideo: boolean;
  match: MatchDetail;
  goalId?: string;
  selectedThread?: string;
  initialTool?: "timeline" | "notes";
  selectedTime: number | null;
  onSelect: (time: number, threadId?: string) => void;
  readClock: () => number | null;
}) {
  const profile = data.active_profile_id;
  const [tool, setTool] = useState(initialTool);
  const [loading, setLoading] = useState(true);
  const chat = useRef<HTMLDivElement>(null);
  const [preview, setPreview] = useState<string>();
  const [showChat, toggleChat] = useState(!!selectedThread);
  const switcher = useRef<HTMLButtonElement>(null);
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const active = selectedThread ?? "";
  const thread = threads.find((t) => t.id === active);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const goal = data.context?.active_goals.find((g) => g.id === goalId);
  const [guides, setGuides] = useWorkspaceState("coach.guides", {});
  const guideKey = JSON.stringify([match.match_id, goal?.agreement?.id]);
  const savedGuide: ReviewGuide = guides[guideKey] ?? {
    version: 1,
    focus: "all",
    steps: [],
  };
  const guide = withThreads(
    savedGuide.prepared || savedGuide.steps.some((s) => s.event)
      ? savedGuide
      : regenerate(match, savedGuide, savedGuide.focus),
    threads.filter(
      (t) =>
        t.review?.exercise?.agreement_id === goal?.agreement?.id &&
        t.review?.exercise?.goal_id === (goal?.agreement ? goal.id : undefined),
    ),
  );
  const guided = guide.steps.filter(
    (s) => s.event && !s.hidden && isAvailable(match, s, threads),
  );
  const position = guided.findIndex((s) => s.thread === active);
  const pending =
    guide.pending && guided.find((s) => s.thread === guide.pending);
  const next = position >= 0 ? guided[position + 1] : pending || guided[0];
  const [pinning, setPinning] = useState(false);
  const locked = busy || loading || pinning;
  function saveGuide(value: ReviewGuide) {
    setRestoreIndex(undefined);
    setGuides((old) => ({ ...old, [guideKey]: value }));
    if (active && value.steps.some((s) => s.hidden && s.thread === active)) {
      onSelect(thread?.review?.seconds ?? 0);
      toggleChat(false);
    }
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
    select(
      saved,
      guide.steps.findIndex((s) => s.thread === id),
    );
  }
  function openStep(index: number) {
    const step = guide.steps[index];
    if (step.thread) return resume(step.thread);
    void mark(step.seconds, { event_id: step.event }, index);
  }
  function explore(
    seconds: number,
    extra: Pick<ReviewPoint, "event_id" | "annotation_id">,
  ) {
    const index = guide.steps.findIndex((s) => {
      if (s.seconds !== seconds) return false;
      const ref = threads.find((t) => t.id === s.thread)?.review;
      return extra.event_id
        ? (s.event ?? ref?.event_id) === extra.event_id
        : !!extra.annotation_id && ref?.annotation_id === extra.annotation_id;
    });
    if (index >= 0 && guide.steps[index].hidden) setRestoreIndex(index);
    else if (index >= 0) openStep(index);
    else void mark(seconds, extra);
  }
  const notes = data.annotations.filter((n) => n.match_id === match.match_id);
  const endpoint = "/api/coach/threads";
  const point = thread?.review;
  const time = preview ?? clock(point?.seconds ?? selectedTime ?? 0);
  const [restoreIndex, setRestoreIndex] = useState<number>();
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
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [profile, match.match_id]);
  function select(t: ChatThread, index?: number) {
    const steps = guide.steps.map((s, i) =>
      i === index ? { ...s, thread: t.id, hidden: false } : s,
    );
    if (!steps.some((s) => s.thread === t.id))
      steps.push({ thread: t.id, seconds: t.review!.seconds });
    saveGuide({
      ...guide,
      steps,
      ...(steps.some((s) => s.thread === t.id && s.event)
        ? { pending: t.id }
        : { free: t.id }),
    });
    const seconds = t.review!.seconds;
    setPreview(undefined);
    onSelect(seconds, t.id);
    setError("");
    toggleChat(true);
    setTool(undefined);
    requestAnimationFrame(() => {
      const target = switcher.current?.offsetWidth
        ? switcher.current
        : chat.current;
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "nearest" });
    });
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
  function focusFromMessage(content: string) {
    const text = content.trim().toLowerCase();
    if (
      !/^(?:quiero (?:practicar|revisar|trabajar)|centrémonos en|cambia el foco a|quita el foco|sin foco)/.test(
        text,
      )
    )
      return;
    const focus = /rotaciones/.test(text)
      ? "rotations"
      : /supervivencia/.test(text)
        ? "survival"
        : /objetivos/.test(text)
          ? "objectives"
          : /^(quita el foco|sin foco)/.test(text)
            ? "all"
            : null;
    if (focus)
      setGuides((old) => ({
        ...old,
        [guideKey]: regenerate(match, old[guideKey] ?? guide, focus),
      }));
  }
  const parts = /^(\d+):([0-5]\d)$/.exec(time.trim());
  const manualSeconds = parts ? Number(parts[1]) * 60 + Number(parts[2]) : NaN;
  const advance = next && (
    <Button
      disabled={locked}
      onClick={() => openStep(guide.steps.indexOf(next))}
    >
      {position >= 0
        ? "Siguiente jugada"
        : pending
          ? "Retomar guía"
          : "Primera jugada"}{" "}
      · {clock(next.seconds)} <ArrowRight size={15} />
    </Button>
  );
  return (
    <div
      className={
        "review-grid" +
        (point ? (showChat ? " reading" : " browsing") : " idle") +
        (hasVideo ? " with-video" : "")
      }
    >
      {point && (
        <button
          ref={switcher}
          className="btn btn-secondary review-switch"
          onClick={() => toggleChat(!showChat)}
        >
          {clock(point.seconds)} ·{" "}
          {showChat ? "Ver jugadas" : "Ver conversación"}
        </button>
      )}
      <div className="review-left">
        {children}
        <Panel className="replay-review">
          <PanelTitle
            title="Explorar la partida"
            subtitle={goal?.agreement?.terms.exercise}
          />
          {data.settings.replay_control ? (
            <OfficialReplay
              key={JSON.stringify([profile, match.match_id])}
              profile={profile}
              match={match.match_id}
              selected={thread?.review?.seconds}
              busy={locked}
              mark={mark}
              setPinning={setPinning}
            />
          ) : (
            <ManualReplay selected={point?.seconds} />
          )}
          {!loading && active && !point && (
            <p role="status">
              No se encontró esa conversación en esta partida. Puedes elegir
              otra jugada.
            </p>
          )}
          <div className="review-tools">
            <Button
              variant="secondary"
              aria-expanded={tool === "timeline"}
              aria-controls="review-timeline"
              onClick={() =>
                setTool(tool === "timeline" ? undefined : "timeline")
              }
            >
              <Clock3 size={15} /> Cronología
            </Button>
            <Button
              variant="secondary"
              aria-expanded={tool === "notes"}
              aria-controls="review-notes"
              onClick={() => setTool(tool === "notes" ? undefined : "notes")}
            >
              <BookOpen size={15} /> Notas ({notes.length})
            </Button>
          </div>
          {restoreIndex !== undefined && guide.steps[restoreIndex]?.hidden && (
            <div role="status" className="review-tools">
              Quitaste esta jugada.
              <Button disabled={locked} onClick={() => openStep(restoreIndex)}>
                Restaurar y abrir {clock(guide.steps[restoreIndex].seconds)}
              </Button>
              <Button
                variant="ghost"
                onClick={() => setRestoreIndex(undefined)}
              >
                Cancelar
              </Button>
            </div>
          )}
          <div id="review-notes" hidden={tool !== "notes"}>
            {tool === "notes" && !(active && loading) && (
              <ReviewNotes
                key={JSON.stringify([
                  active,
                  goalId,
                  point?.seconds ?? selectedTime,
                ])}
                data={data}
                match={match}
                reload={view.reload}
                notify={view.notify}
                goalId={goalId}
                threadId={thread?.id}
                eventId={point?.event_id}
                selectedTime={point?.seconds ?? selectedTime}
                busy={locked}
                onSelect={(seconds, id) =>
                  explore(seconds, { annotation_id: id })
                }
              />
            )}
          </div>
          <div id="review-timeline" hidden={tool !== "timeline"}>
            {tool === "timeline" && (
              <TimelinePanel
                match={match}
                selectedTime={point?.seconds ?? selectedTime}
                busy={locked}
                onSelect={(seconds, event) =>
                  explore(seconds, { event_id: event })
                }
              />
            )}
          </div>
          <form
            className="review-mark"
            onSubmit={(e) => {
              e.preventDefault();
              if (!locked) void mark(manualSeconds);
            }}
          >
            <div className="review-track">
              <span>0:00</span>
              <input
                list="review-stops"
                type="range"
                min={0}
                max={Math.floor(match.game_duration_seconds)}
                aria-label="Explorar por minuto"
                aria-valuetext={time}
                value={Number.isFinite(manualSeconds) ? manualSeconds : 0}
                onChange={(e) => setPreview(clock(e.target.valueAsNumber))}
              />
              <datalist id="review-stops">
                {guide.steps.map((s, i) =>
                  s.hidden ? null : <option key={i} value={s.seconds} />,
                )}
              </datalist>
              <span>{clock(match.game_duration_seconds)}</span>
            </div>
            <div className="vod-actions">
              <Field label="Instante de juego (mm:ss)">
                <input
                  value={time}
                  onChange={(e) => setPreview(e.target.value)}
                />
              </Field>
              <Button type="submit" variant="secondary" disabled={locked}>
                Marcar jugada
              </Button>
              {hasVideo && (
                <Button
                  variant="secondary"
                  type="button"
                  disabled={locked}
                  onClick={() => {
                    const seconds = readClock();
                    if (seconds === null)
                      setError(
                        "Abre un vídeo o introduce el instante de juego.",
                      );
                    else void mark(seconds);
                  }}
                >
                  Marcar desde el vídeo
                </Button>
              )}
            </div>
          </form>
          {error && <p role="alert">{error}</p>}
          <Guide
            videoOptions={videoOptions}
            match={match}
            guide={guide}
            active={active}
            threads={threads}
            save={saveGuide}
            open={openStep}
            busy={locked}
          />
        </Panel>
      </div>
      <div
        className="review-chat"
        inert={busy}
        aria-busy={busy}
        ref={chat}
        tabIndex={-1}
        role="region"
        aria-label={
          point ? "Conversación de " + clock(point.seconds) : "Revisión guiada"
        }
      >
        {point && (
          <div className="review-progress">
            <span>
              {position >= 0
                ? "Guía · " + (position + 1) + " de " + guided.length
                : "Exploración libre"}
            </span>
            {advance}
          </div>
        )}
        {point && thread ? (
          <CoachChatWidget
            {...view}
            data={data}
            key={JSON.stringify([profile, active])}
            embedded={{
              label: "Jugada fijada · " + clock(point.seconds),
              reviewId: active,
              match_ids: [point.match_id],
              goal_ids: thread.goal_ids,
              evidence: <DecisionReview match={match} point={point} />,
              welcome: (
                <>
                  <p>{questionAt(match, point.seconds)}</p>
                </>
              ),
              onSent: focusFromMessage,
              onConfirmed: (updated) =>
                setThreads((old) =>
                  old.map((t) => (t.id === updated.id ? updated : t)),
                ),
            }}
          />
        ) : (
          <Panel>
            <PanelTitle
              title={next ? "Revisión guiada" : "Exploración libre"}
              subtitle={
                next
                  ? "Puedes seguir las jugadas recomendadas o explorar otro minuto y volver aquí."
                  : "Marca un instante o elígelo en la cronología para abrir una conversación."
              }
            />
            {next && (
              <p className="review-preview">
                {questionAt(match, next.seconds)}
              </p>
            )}
            {advance}
            <p className="coach-intro">
              Puedes revisar sin vídeo. El Coach solo responde cuando envías un
              mensaje.
            </p>
          </Panel>
        )}
      </div>
    </div>
  );
}
