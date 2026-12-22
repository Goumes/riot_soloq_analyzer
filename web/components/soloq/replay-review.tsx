"use client";
import { CoachChatWidget } from "./coach-chat";
import { Guide, withThreads, regenerate } from "./review-guide";
import { DecisionReview, questionAt } from "./decision-review";
import { OfficialReplay } from "./official-replay";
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
  initialThread,
  selectedTime,
  onSelect,
  readClock,
  children,
  hasVideo,
  ...view
}: ViewProps & {
  children: React.ReactNode;
  hasVideo: boolean;
  match: MatchDetail;
  goalId?: string;
  initialThread?: string;
  selectedTime: number | null;
  onSelect: (time: number) => void;
  readClock: () => number | null;
}) {
  const profile = data.active_profile_id;
  const [time, setTime] = useState(clock(selectedTime ?? 0));
  const [showChat, toggleChat] = useState(!!initialThread);
  const switcher = useRef<HTMLButtonElement>(null);
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [active, setActive] = useState(initialThread ?? "");
  const thread = threads.find((t) => t.id === active);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const goal = data.context?.active_goals.find((g) => g.id === goalId);
  const [guides, setGuides] = useWorkspaceState("coach.guides", {});
  const guideKey = JSON.stringify([match.match_id, goal?.agreement?.id]);
  const guide = withThreads(
    guides[guideKey] ?? { version: 1, focus: "all", steps: [] },
    threads.filter(
      (t) =>
        t.review?.exercise?.agreement_id === goal?.agreement?.id &&
        t.review?.exercise?.goal_id === (goal?.agreement ? goal.id : undefined),
    ),
  );
  function saveGuide(value: ReviewGuide) {
    setGuides((old) => ({ ...old, [guideKey]: value }));
    if (active && value.steps.some((s) => s.hidden && s.thread === active)) {
      setActive("");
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
  function select(t: ChatThread, index?: number) {
    const steps = guide.steps.map((s, i) =>
      i === index ? { ...s, thread: t.id } : s,
    );
    if (!steps.some((s) => s.thread === t.id))
      steps.push({ thread: t.id, seconds: t.review!.seconds });
    saveGuide({ ...guide, steps, pending: t.id });
    const seconds = t.review!.seconds;
    setTime(clock(seconds));
    onSelect(seconds);
    setActive(t.id);
    setError("");
    toggleChat(true);
    requestAnimationFrame(() => switcher.current?.focus());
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
  return (
    <div
      className={
        "review-grid" +
        (showChat ? " reading" : "") +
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
            title="Jugadas de la revisión"
            subtitle={goal?.agreement?.terms.exercise}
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
          ) : null}
          <div className="vod-actions">
            <Field label="Instante de juego (mm:ss)">
              <input value={time} onChange={(e) => setTime(e.target.value)} />
            </Field>
            <Button
              disabled={busy}
              onClick={() => {
                const parts = /^(\d+):([0-5]\d)$/.exec(time.trim());
                void mark(
                  parts ? Number(parts[1]) * 60 + Number(parts[2]) : NaN,
                );
              }}
            >
              Marcar jugada
            </Button>
            {hasVideo && (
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
            )}
          </div>
          {notes.length > 0 && (
            <details>
              <summary>Marcar desde una nota</summary>
              {notes.map((n) => (
                <Button
                  key={n.id}
                  variant="ghost"
                  disabled={busy}
                  onClick={() =>
                    mark(Math.floor(n.timestamp_seconds!), {
                      annotation_id: n.id,
                    })
                  }
                >
                  {clock(n.timestamp_seconds!)}
                </Button>
              ))}
            </details>
          )}
          <Guide
            match={match}
            guide={guide}
            active={active}
            threads={threads}
            save={saveGuide}
            open={openStep}
            busy={busy}
            started={guide.prepared ?? guide.steps.some((s) => !!s.event)}
          />
          {error && <p role="alert">{error}</p>}
        </Panel>
      </div>
      <div className="review-chat">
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
              title="Revisar con el Coach"
              subtitle="Elige una jugada o marca un instante. Solo se consulta al Coach cuando envías un mensaje."
            />
          </Panel>
        )}
      </div>
    </div>
  );
}
