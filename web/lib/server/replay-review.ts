import type { ReviewPoint } from "../domain/chat.ts";
import { reviewEventEvidence } from "../domain/event-evidence.ts";
import { reviewAgreement, reviewCandidates } from "../domain/replay-review.ts";
import type { Repository } from "./repository.ts";
import type { ChatRepository } from "./chat-repository.ts";
import { coachingEvidence } from "./coach-context.ts";
import { relevance, messageExcerpt } from "./coach-memory.ts";
import { HttpError } from "./http.ts";

export async function reviewContext(
  repo: Repository,
  point: ReviewPoint,
  creating = false,
  suggest?: string,
) {
  const detail = await repo.match(point.match_id, {
    includeEvidenceVersion: true,
  });
  if (!detail || point.seconds > detail.game_duration_seconds)
    throw new HttpError(400, "El instante queda fuera de esta partida.");
  const { timeline, reason } = reviewEventEvidence(detail);
  const event = timeline?.events.find(
    (e) =>
      e.event_id === point.event_id &&
      Math.floor(e.timestamp_seconds) === point.seconds,
  );
  const note = point.annotation_id
    ? await repo.annotation(point.annotation_id)
    : null;
  const linked =
    note?.match_id === point.match_id &&
    note.timestamp_seconds != null &&
    Math.floor(note.timestamp_seconds) === point.seconds;
  const agreement = point.exercise
    ? reviewAgreement((await repo.context())?.active_goals ?? [], point)
    : undefined;
  if (
    creating &&
    ((point.event_id && !event) ||
      (point.annotation_id && !linked) ||
      (point.exercise && !agreement))
  )
    throw new HttpError(400, "La referencia no corresponde a esta jugada.");
  const evidence = await coachingEvidence(
    repo,
    point.match_id,
    { at_seconds: point.seconds },
    { ...detail, timeline },
  );
  return {
    intent: "match",
    focus_match_ids: [point.match_id],
    packet: {
      review: point,
      ...(suggest
        ? { review_candidates: reviewCandidates(detail, suggest) }
        : {}),
      review_version: detail.evidence_version,
      images_received: 0,
      coverage: reason ?? "verified",
      event_unavailable: !!point.event_id && !event,
      exercise: agreement?.terms,
      annotations: linked ? [{ ...note, vod_url: null }] : [],
      match_evidence: evidence,
    },
  };
}

export async function relatedReviews(
  repo: Repository,
  chats: ChatRepository,
  current: string,
  query: string,
  agreementId?: string,
) {
  const candidates = [];
  for await (const { point, question, answer } of chats.reviewTurns(current)) {
    const exercise =
      !!agreementId && point.exercise?.agreement_id === agreementId;
    const score = relevance(question.content + " " + answer.content, query);
    if (!exercise && score < 2) continue;
    const confirmed = point.confirmed_message_id === answer.id;
    const priority = score + Number(exercise) * 3 + Number(confirmed);
    const previous = candidates.findIndex(
      (c) => c.link.thread_id === answer.thread_id,
    );
    if (previous >= 0) {
      if (candidates[previous].score >= priority) continue;
      candidates.splice(previous, 1);
    }
    candidates.push({
      snapshotId: answer.context_snapshot_id,
      score: priority,
      link: {
        thread_id: answer.thread_id,
        match_id: point.match_id,
        seconds: point.seconds,
      },
      relation: exercise ? "same_exercise" : "question_terms",
      status: confirmed ? "player_confirmed" : "hypothesis",
      question: messageExcerpt(question, query, 450),
      answer: messageExcerpt(answer, query, 800),
    });
  }
  const selected = candidates.sort((a, b) => b.score - a.score).slice(0, 2);
  return Promise.all(
    selected.map(async ({ snapshotId, ...entry }) => {
      const snapshot = snapshotId ? await chats.snapshot(snapshotId) : null;
      const packet = snapshot?.packet as
        { review_version?: unknown } | undefined;
      const version = packet?.review_version ?? snapshot?.review_version;
      const currentVersion = (
        await repo.match(entry.link.match_id, { includeEvidenceVersion: true })
      )?.evidence_version;
      return {
        ...entry,
        evidence_status:
          !currentVersion || !version
            ? "unknown"
            : version === currentVersion
              ? "current"
              : "corrected",
      };
    }),
  );
}
