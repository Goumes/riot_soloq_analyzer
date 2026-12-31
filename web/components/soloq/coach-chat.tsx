"use client";
import { clock } from "./shared";
import { AgreementSummary, agreementTexts } from "./agreement-summary";
import { useWorkspaceHas, useWorkspaceState } from "@/lib/client/workspace";
import { trainingRole } from "@/lib/domain/profiles";
import { activeTrainingGoals } from "@/lib/domain/evolution";
import { evolutionSelectionMatches } from "@/lib/domain/evolution-scope";
import { availableSelection } from "@/lib/domain/selection";
import { trainingMetric, TRAINING_SKILLS } from "@/lib/domain/training-metrics";
import type { TrainingReviewDefinition } from "@/lib/domain/training-review";

import { useId, useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Eye,
  Link2,
  List,
  LoaderCircle,
  MessageSquareText,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Target,
  X,
} from "lucide-react";
import { useDialogFocus } from "@/lib/client/dialog-focus";
import { api, currentProfileId, flushPendingWorkspace } from "@/lib/client/api";
import {
  officialLoginUrl,
  sendCoachMessage,
  type CoachConnection,
  type CoachLogin,
} from "@/lib/client/coach";
import type {
  ChatMessageInput,
  ChatMessage,
  ChatProposal,
  ChatThread,
} from "@/lib/domain/chat";
import { mergeChatThread, resolveCoachModel } from "@/lib/domain/chat";
import { CoachUsageMeter } from "./coach-usage";
import { coachEffortLabel, CoachModelControl } from "./coach-model-control";
import {
  CoachReferences,
  CoachMessageBody,
  CopyCoachResponse,
} from "./coach-references";
import {
  Badge,
  Button,
  Champion,
  date,
  eligible,
  Heading,
  Field,
  Modal,
  type ViewProps,
} from "./shared";

interface ThreadDetail {
  thread: ChatThread;
  messages: ChatMessage[];
  proposals?: ChatProposal[];
}
function savedPlanSelection(detail: ThreadDetail) {
  const last = detail.messages
    .filter((message) => message.role === "assistant")
    .at(-1);
  return detail.proposals?.some(
    (proposal) =>
      (proposal.kind === "plan" || proposal.kind === "goal") &&
      proposal.status === "applied" &&
      proposal.run_id === last?.run_id,
  )
    ? detail.thread.goal_ids
    : null;
}
function proposalGoals(proposal: ChatProposal) {
  if (proposal.kind === "plan") return proposal.plan.goals;
  return proposal.kind === "goal" ? [proposal.goal] : [];
}

function proposalTitle(proposal: ChatProposal) {
  if (proposal.kind === "plan") return proposal.plan.conversation_title;
  if (proposal.kind === "workspace")
    return proposal.workspace.conversation_title;
}

function proposalReviews(proposal: ChatProposal) {
  return proposal.kind === "workspace"
    ? (proposal.workspace.evolution_reviews ?? [])
    : [];
}
const reviewSourceLabels = {
  advantage_followups: "Acciones tras una ventaja",
  player_deaths: "Muertes registradas",
  late_player_deaths: "Muertes desde el minuto 20",
  objective_events: "Eventos de objetivos",
};

function ProposalReviewDefinition({
  definition,
}: {
  definition: TrainingReviewDefinition;
}) {
  return (
    <ul>
      {definition.sections.map((section) => (
        <li key={section.kind}>
          <strong>{section.title}</strong>
          {section.explanation && (
            <CoachMessageBody text={section.explanation} />
          )}
          <ul>
            {(section.kind === "reflections"
              ? section.questions
              : section.kind === "metrics"
                ? section.metric_ids.map(metricLabel)
                : section.sources.map((source) => reviewSourceLabels[source])
            ).map((item) => (
              <li key={item}>
                <CoachMessageBody text={item} />
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}

function metricLabel(id: string) {
  return trainingMetric(id)?.label ?? id;
}
const QUICK_QUESTIONS = [
  {
    title: "Revisa mi último bloque",
    text: "Revisa estas partidas respecto a mis objetivos activos. Contrasta los avances con la revisión anterior y propón un ejercicio concreto para el siguiente bloque.",
  },
  {
    title: "Encuentra una prioridad",
    text: "Ayúdame a encontrar la causa de un problema que se repita en mis partidas. Elige una jugada, contrasta explicaciones y pregúntame lo que necesites comprobar antes de preparar un ejercicio.",
  },
  {
    title: "Prepara mi próxima sesión",
    text: "Prepara y guarda mi plan para las próximas partidas. Consulta qué estoy entrenando y elige uno o dos ejercicios: cuándo probarlos, qué hacer y qué revisar después. Conserva los objetivos que todavía encajen.",
  },
];
const followupPhases = {
  diagnosis: "Buscando la causa",
  practice: "Ejercicio en curso",
  review: "Revisión del ejercicio",
};

function errorText(error: unknown) {
  return error instanceof Error
    ? error.message
    : "No se pudo completar la operación.";
}
function time(value: string) {
  return new Date(value).toLocaleTimeString("es-ES", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

const NEW_CONVERSATION = "new";

type Embedded = {
  label: string;
  reviewId?: string;
  match_ids: string[];
  goal_ids: string[];
  training_turn?: ChatMessageInput["training_turn"];
  evolution_scope?: ChatMessageInput["evolution_scope"];
  welcome?: React.ReactNode;
  evidence?: React.ReactNode;
  onConfirmed?: (thread: ChatThread) => void;
  onSent?: (content: string) => void;
};

export function CoachChat(props: ViewProps) {
  return <CoachChatWidget key={props.data.active_profile_id} {...props} />;
}

export function ContextChat({
  context,
  ...props
}: ViewProps & { context: Embedded }) {
  const [opened, setOpened] = useState(false);
  const slot = JSON.stringify([
    context.label,
    context.match_ids,
    context.goal_ids,
    context.training_turn,
    context.evolution_scope,
  ]);
  return (
    <div>
      <Button
        variant="secondary"
        aria-expanded={opened}
        onClick={() => setOpened(!opened)}
      >
        {opened ? "Cerrar chat" : "Conversar con el Coach"}
      </Button>
      {opened && (
        <CoachChatWidget
          key={JSON.stringify([props.data.active_profile_id, slot])}
          {...props}
          embedded={context}
          slot={slot}
        />
      )}
    </div>
  );
}

export function CoachChatWidget({
  embedded,
  slot,
  data,
  reload,
  notify,
  openMatch,
  navigate,
}: ViewProps & { embedded?: Embedded; slot?: string }) {
  const draftId = useId();
  const profileId = data.active_profile_id;
  const coachApi = useCallback(
    <T,>(path: string, options?: RequestInit) =>
      api<T>(path, options, profileId),
    [profileId],
  );
  const [expanded, setExpanded] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  useDialogFocus(frame, () => setExpanded(false), expanded);
  const [contexts, setContexts] = useWorkspaceState("coach.contexts", {});
  const [replayDrafts, setReplayDrafts] = useWorkspaceState(
    "coach.replayDrafts",
    {},
  );
  const [mainThread, setRememberedThread] = useWorkspaceState(
    "coach.selectedThread",
    "",
  );
  const rememberedThread = embedded
    ? (embedded.reviewId ?? (slot && contexts[slot]?.thread))
    : mainThread;
  const hasRememberedThread = useWorkspaceHas("coach.selectedThread");
  const hasMatchSelection = useWorkspaceHas("coach.matchIds");
  const hasGoalSelection = useWorkspaceHas("coach.goalIds");
  const hasSavedThread = useRef(hasRememberedThread);
  const initialHasMatchSelection = useRef(hasMatchSelection);
  const initialHasGoalSelection = useRef(hasGoalSelection);
  const matches = eligible(data.matches, trainingRole(data.context));
  const goals = activeTrainingGoals(data);
  const [status, setStatus] = useState<CoachConnection | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState("");
  const [login, setLogin] = useState<CoachLogin | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginPending, setLoginPending] = useState(false);
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [thread, setThread] = useState<ChatThread | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [proposals, setProposals] = useState<ChatProposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [threadWorkspace, setThreadWorkspace] = useWorkspaceState(
    "coach.threadWorkspace",
    {},
  );
  const [mainDraft, setMainDraft] = useWorkspaceState("coach.chatDraft", "");
  const selectedThread =
    thread ?? threads.find((item) => item.id === rememberedThread);
  const reviewId =
    embedded?.reviewId ??
    (selectedThread?.review ? selectedThread.id : undefined);
  const boundSlot =
    slot ??
    (rememberedThread &&
      Object.keys(contexts).find(
        (k) => contexts[k].thread === rememberedThread,
      ));
  const binding =
    embedded ?? (boundSlot ? contexts[boundSlot]?.context : undefined);
  const initialContext = useRef(embedded);
  const [pending, setPending] = useWorkspaceState("coach.pending", {});
  const accepted =
    thread &&
    pending[thread.id] &&
    messages.some((m) => m.client_request_id === pending[thread.id].id)
      ? pending[thread.id]
      : undefined;
  const storedDraft = reviewId
    ? (replayDrafts[reviewId] ?? "")
    : boundSlot
      ? (contexts[boundSlot]?.draft ?? "")
      : mainDraft;
  const draft = accepted?.content === storedDraft.trim() ? "" : storedDraft;
  function setDraft(next: React.SetStateAction<string>) {
    if (accepted) clearPending(accepted.id);
    const resolve = (old: string) =>
      typeof next === "function" ? next(old) : next;
    if (reviewId)
      setReplayDrafts((old) => ({
        ...old,
        [reviewId]: resolve(old[reviewId] ?? ""),
      }));
    else if (boundSlot)
      setContexts((old) => ({
        ...old,
        [boundSlot]: {
          ...old[boundSlot],
          context: binding!,
          draft: resolve(old[boundSlot]?.draft ?? ""),
        },
      }));
    else setMainDraft(next);
  }
  const [attachedEvolution, setAttachedEvolution] = useWorkspaceState(
    "coach.evolutionDraft",
    false,
  );
  const [error, setError] = useState("");
  const [tool, setTool] = useState("");
  const [storedMatches, setSelectedMatches] = useWorkspaceState(
    "coach.matchIds",
    [],
  );
  const [storedGoals, setSelectedGoals] = useWorkspaceState(
    "coach.goalIds",
    [],
  );
  const defaultMatches = matches.slice(0, 5).map((match) => match.match_id);
  const defaultGoals = goals.slice(0, 30).map((goal) => goal.id);
  const selectedMatches =
    binding?.match_ids ??
    availableSelection(
      hasMatchSelection ? storedMatches : defaultMatches,
      matches.map((match) => match.match_id),
      defaultMatches,
    );
  const selectedGoals =
    binding?.goal_ids ??
    availableSelection(
      hasGoalSelection ? storedGoals : defaultGoals,
      goals.map((goal) => goal.id),
      defaultGoals,
    );
  const preparedEvolution =
    !binding &&
    !reviewId &&
    attachedEvolution &&
    draft.includes(attachedEvolution.prompt)
      ? attachedEvolution
      : null;
  const evolutionScope =
    preparedEvolution &&
    evolutionSelectionMatches(
      preparedEvolution.scope,
      selectedMatches,
      selectedGoals,
    )
      ? preparedEvolution.scope
      : undefined;
  const detachedComparison = Boolean(preparedEvolution && !evolutionScope);
  const [contextOpen, setContextOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [listRetry, setListRetry] = useState(0);
  const [packetResult, setPacketResult] = useState<{
    scope: string;
    value: unknown;
  } | null>(null);
  const packetScope = JSON.stringify([
    profileId,
    rememberedThread,
    selectedMatches,
    selectedGoals,
    draft,
    evolutionScope,
  ]);
  const packet =
    packetResult?.scope === packetScope ? packetResult.value : null;
  const [packetLoading, setPacketLoading] = useState(false);
  const [applying, setApplying] = useState<string | null>(null);
  const [atBottom, setAtBottom] = useState(true);
  const [usageRevision, setUsageRevision] = useState(0);
  const [choice, setChoice] = useWorkspaceState("coach.inference", {});
  const [renaming, setRenaming] = useState<ChatThread | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [renameError, setRenameError] = useState("");
  const [renameSaving, setRenameSaving] = useState(false);
  const [automaticName, setAutomaticName] = useState(false);
  const scroll = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const historyToggle = useRef<HTMLButtonElement>(null);
  const controller = useRef<AbortController | null>(null);
  const threadRequest = useRef<AbortController | null>(null);
  const packetRequest = useRef<AbortController | null>(null);
  const selection = useRef<string | null>(rememberedThread || null);
  const loadGeneration = useRef(0);
  const statusRequest = useRef<Promise<CoachConnection | null> | null>(null);
  const nearBottom = useRef(true);

  const compact = !!embedded;
  const remember = useCallback(
    (id: string | null) => {
      hasSavedThread.current = true;
      if (slot && id)
        setContexts((old) => ({
          ...old,
          [slot]: {
            context: initialContext.current!,
            draft: old[slot]?.draft ?? "",
            thread: id,
          },
        }));
      else if (!compact) setRememberedThread(id || "");
    },
    [setRememberedThread, slot, setContexts, compact],
  );

  const updateThread = useCallback(
    (next: ChatThread) => {
      setThread((previous) => mergeChatThread(previous, next));
      setThreads((previous) =>
        [
          mergeChatThread(
            previous.find((item) => item.id === next.id),
            next,
          ),
          ...previous.filter((item) => item.id !== next.id),
        ].sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
      );
    },
    [setThread, setThreads],
  );

  const loadThread = useCallback(
    async (id: string, restoreMatches = false, restoreGoals = false) => {
      const generation = ++loadGeneration.current;
      threadRequest.current?.abort();
      const request = new AbortController();
      threadRequest.current = request;
      selection.current = id;
      remember(id);
      setLoading(true);
      setError("");
      try {
        const detail = await coachApi<ThreadDetail>(
          `/api/coach/threads/${encodeURIComponent(id)}`,
          { signal: request.signal },
        );
        if (generation !== loadGeneration.current) return;
        updateThread(detail.thread);
        setMessages(detail.messages);
        setProposals(detail.proposals ?? []);
        if (!compact && restoreMatches)
          setSelectedMatches(detail.thread.match_ids);
        if (!compact && restoreGoals) setSelectedGoals(detail.thread.goal_ids);
        nearBottom.current = true;
        setAtBottom(true);
      } catch (cause) {
        if (generation === loadGeneration.current && !request.signal.aborted)
          setError(errorText(cause));
      } finally {
        if (generation === loadGeneration.current) setLoading(false);
        if (threadRequest.current === request) threadRequest.current = null;
      }
    },
    [
      coachApi,
      remember,
      compact,
      updateThread,
      setLoading,
      setError,
      setMessages,
      setProposals,
      setSelectedMatches,
      setSelectedGoals,
      setAtBottom,
    ],
  );

  const checkStatus = useCallback(async () => {
    if (statusRequest.current) return statusRequest.current;
    const task = (async () => {
      setStatusLoading(true);
      try {
        const next = await coachApi<CoachConnection>("/api/coach/status");
        setStatus(next);
        setStatusError("");
        return next;
      } catch (cause) {
        setStatusError(errorText(cause));
        return null;
      } finally {
        setStatusLoading(false);
      }
    })();
    statusRequest.current = task;
    try {
      return await task;
    } finally {
      statusRequest.current = null;
    }
  }, [coachApi]);

  useEffect(() => {
    if (loginPending || sending || thread?.active_run_id) return;
    let stopped = false;
    let checking = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      if (stopped || checking) return;
      checking = true;
      const next = await checkStatus();
      checking = false;
      if (stopped) return;
      timer = setTimeout(poll, next?.connected ? 30000 : 5000);
    };
    const resume = () => {
      if (document.visibilityState === "visible") {
        clearTimeout(timer);
        void poll();
      }
    };
    timer = setTimeout(poll, status?.connected ? 30000 : 5000);
    window.addEventListener("online", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      stopped = true;
      clearTimeout(timer);
      window.removeEventListener("online", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [
    checkStatus,
    loginPending,
    sending,
    thread?.active_run_id,
    status?.connected,
  ]);

  useEffect(() => {
    const request = new AbortController();
    const generation = loadGeneration;
    const pendingGeneration = generation.current;
    const initialCheck = setTimeout(() => void checkStatus(), 0);
    if (compact) {
      if (selection.current) void loadThread(selection.current);
      else setLoading(false);
    } else
      void coachApi<ChatThread[]>("/api/coach/threads", {
        signal: request.signal,
      })
        .then(async (list) => {
          if (request.signal.aborted) return;
          setThreads(list);
          if (pendingGeneration !== generation.current) return;
          const remembered = selection.current;
          const selected =
            list.find((item) => item.id === remembered) ??
            (!remembered && !hasSavedThread.current
              ? list.find((t) => !t.review)
              : undefined);
          if (selected) {
            await loadThread(
              selected.id,
              !initialHasMatchSelection.current,
              !initialHasGoalSelection.current,
            );
          } else {
            selection.current = null;
            setLoading(false);
          }
        })
        .catch((cause) => {
          if (
            !request.signal.aborted &&
            pendingGeneration === generation.current
          ) {
            setError(errorText(cause));
            setLoading(false);
          }
        });
    return () => {
      request.abort();
      clearTimeout(initialCheck);
      generation.current++;
      threadRequest.current?.abort();
      packetRequest.current?.abort();
      controller.current?.abort();
    };
  }, [checkStatus, coachApi, listRetry, loadThread, compact]);

  useEffect(() => {
    if (!loginPending) return;
    let disposed = false;
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout>;
    const deadline = Date.now() + 8 * 60_000;
    async function poll() {
      try {
        const next = await coachApi<CoachConnection>("/api/coach/status");
        if (disposed) return;
        setStatus(next);
        if (next.login?.status === "failed") {
          setLoginPending(false);
          setLogin(null);
          setStatusError(
            "La conexión no se completó. Puedes volver a conectar o utilizar el código de dispositivo.",
          );
          return;
        }
        if (next.authenticated) {
          setLoginPending(false);
          setLogin(null);
          notify(
            next.models.length > 0
              ? "ChatGPT conectado. Tu coach está listo."
              : "ChatGPT conectado. Consulta la disponibilidad del modelo.",
          );
          return;
        }
      } catch {
        /* A brief restart must not discard the login instructions. */
      }
      if (disposed) return;
      if (Date.now() >= deadline) {
        setLoginPending(false);
        setStatusError(
          "El inicio de sesión ha caducado. Puedes conectarte de nuevo.",
        );
        return;
      }
      timer = setTimeout(poll, Math.min(2500 + ++attempt * 500, 10_000));
    }
    timer = setTimeout(poll, 1500);
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  }, [coachApi, loginPending, notify]);

  // A running response survives navigation or a dropped browser connection.
  useEffect(() => {
    if (!thread?.active_run_id || sending || loading) return;
    const request = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const id = thread.id;
    const generation = loadGeneration.current;
    const isCurrent = () =>
      !request.signal.aborted &&
      generation === loadGeneration.current &&
      selection.current === id;
    async function poll() {
      try {
        const detail = await coachApi<ThreadDetail>(
          `/api/coach/threads/${encodeURIComponent(id)}`,
          { signal: request.signal },
        );
        if (!isCurrent()) return;
        updateThread(detail.thread);
        setMessages(detail.messages);
        setProposals(detail.proposals ?? []);
        if (!detail.thread.active_run_id) {
          setTool("");
          setUsageRevision((value) => value + 1);
          const saved = savedPlanSelection(detail);
          if (saved && !compact) setSelectedGoals(saved);
          void reload();
          return;
        }
      } catch (cause) {
        if (isCurrent()) setError(errorText(cause));
      }
      if (isCurrent()) timer = setTimeout(poll, 3000);
    }
    timer = setTimeout(poll, 1500);
    return () => {
      request.abort();
      clearTimeout(timer);
    };
  }, [
    thread?.id,
    thread?.active_run_id,
    coachApi,
    loading,
    sending,
    compact,
    updateThread,
    reload,
    setSelectedGoals,
  ]);

  useEffect(() => {
    if (nearBottom.current && scroll.current)
      scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [messages, loading, tool, proposals]);

  async function connect(method: "browser" | "device" = "browser") {
    setLoginLoading(true);
    setStatusError("");
    try {
      const start = (selected: "browser" | "device") =>
        coachApi<CoachLogin>("/api/coach/auth/login", {
          method: "POST",
          body: JSON.stringify({ method: selected }),
        });
      let next;
      try {
        next = await start(method);
      } catch (error) {
        if (method !== "browser") throw error;
        next = await start("device");
      }
      setLogin(next);
      setLoginPending(true);
      const url = officialLoginUrl(next.auth_url ?? next.verification_url);
      if (url) {
        window.open(url, "_blank", "noopener,noreferrer");
      }
    } catch (cause) {
      setStatusError(errorText(cause));
    } finally {
      setLoginLoading(false);
    }
  }

  async function repair() {
    setStatusLoading(true);
    setStatusError("");
    try {
      await coachApi("/api/coach/recover", { method: "POST", body: "{}" });
      await checkStatus();
    } catch (error) {
      setStatusError(errorText(error));
    } finally {
      setStatusLoading(false);
    }
  }

  async function disconnect() {
    setStatusLoading(true);
    try {
      await coachApi("/api/coach/auth/logout", { method: "POST", body: "{}" });
      await checkStatus();
    } catch (error) {
      setStatusError(errorText(error));
    } finally {
      setStatusLoading(false);
    }
  }

  async function cancelLogin() {
    try {
      await coachApi("/api/coach/auth/cancel", { method: "POST", body: "{}" });
      setLoginPending(false);
      setLogin(null);
    } catch (error) {
      setStatusError(errorText(error));
    }
  }

  async function copy(text: string, label = "Texto copiado.") {
    try {
      await navigator.clipboard.writeText(text);
      notify(label);
    } catch {
      notify(
        "El navegador no permite copiar. Selecciona el texto y cópialo manualmente.",
        true,
      );
    }
  }

  function selectConversation(next: ChatThread | null) {
    const currentId = selection.current ?? NEW_CONVERSATION;
    const nextId = next?.id ?? NEW_CONVERSATION;
    if (currentId === nextId && (thread || !next)) {
      setHistoryOpen(false);
      if (!next) {
        loadGeneration.current++;
        remember(null);
        setError("");
        setLoading(false);
        composer.current?.focus();
      }
      return;
    }
    const destination = Object.hasOwn(threadWorkspace, nextId)
      ? threadWorkspace[nextId]
      : undefined;
    setThreadWorkspace((previous) =>
      Object.fromEntries(
        [
          [
            currentId,
            {
              draft: mainDraft,
              matchIds: selectedMatches,
              goalIds: selectedGoals,
              ...(preparedEvolution
                ? { evolutionDraft: preparedEvolution }
                : {}),
            },
          ],
          ...Object.entries(previous).filter(([id]) => id !== currentId),
        ].slice(0, 40),
      ),
    );
    loadGeneration.current++;
    selection.current = next?.id ?? null;
    threadRequest.current?.abort();
    packetRequest.current?.abort();
    setPacketLoading(false);
    setThread(null);
    setMessages([]);
    setProposals([]);
    setError("");
    setTool("");
    setHistoryOpen(false);
    setMainDraft(destination?.draft ?? "");
    setAttachedEvolution(destination?.evolutionDraft ?? false);
    setSelectedMatches(
      destination?.matchIds ?? next?.match_ids ?? defaultMatches,
    );
    setSelectedGoals(destination?.goalIds ?? next?.goal_ids ?? defaultGoals);
    nearBottom.current = true;
    setAtBottom(true);
    if (next) {
      void loadThread(next.id);
      if (window.matchMedia("(max-width: 980px)").matches)
        historyToggle.current?.focus();
    } else {
      remember(null);
      setLoading(false);
      composer.current?.focus();
    }
  }

  function retryConversation() {
    if (selection.current) {
      void loadThread(selection.current);
    } else {
      setError("");
      setLoading(true);
      setListRetry((value) => value + 1);
    }
  }

  function clearPending(id: string) {
    setPending((old) =>
      Object.fromEntries(
        Object.entries(old).filter(([, request]) => request.id !== id),
      ),
    );
  }
  async function send(event?: React.FormEvent) {
    event?.preventDefault();
    const content = draft.trim();
    if (
      !content ||
      (selection.current && !thread) ||
      currentProfileId() !== profileId ||
      controller.current ||
      busy ||
      loading ||
      !ready ||
      detachedComparison
    )
      return;
    setSending(true);
    setError("");
    setTool("");
    nearBottom.current = true;
    setAtBottom(true);
    const previous = thread && pending[thread.id];
    const requestId =
      previous?.content === content &&
      !messages.some((m) => m.client_request_id === previous.id)
        ? previous.id
        : crypto.randomUUID();
    const assistantId = `pending-${requestId}`;
    let activeThread = thread;
    let serverAccepted = false;
    const now = new Date().toISOString();
    const abort = new AbortController();
    controller.current = abort;
    const generation = loadGeneration.current;
    const isCurrent = () =>
      currentProfileId() === profileId &&
      !abort.signal.aborted &&
      generation === loadGeneration.current;
    try {
      if (!activeThread) {
        activeThread = await coachApi<ChatThread>("/api/coach/threads", {
          method: "POST",
          signal: abort.signal,
          body: JSON.stringify({
            match_ids: selectedMatches,
            goal_ids: selectedGoals,
          }),
        });
        if (!isCurrent()) return;
        updateThread(activeThread);
        remember(activeThread.id);
        selection.current = activeThread.id;
        if (!compact)
          setThreadWorkspace((previous) =>
            Object.fromEntries(
              Object.entries(previous).filter(
                ([id]) => id !== NEW_CONVERSATION,
              ),
            ),
          );
      }
      const threadId = activeThread.id;
      setPending((old) => ({ ...old, [threadId]: { id: requestId, content } }));
      await flushPendingWorkspace();
      if (!isCurrent()) return;
      setMessages((previous) => [
        ...previous,
        {
          id: `user-${requestId}`,
          thread_id: threadId,
          role: "user",
          content,
          status: "completed",
          created_at: now,
          updated_at: now,
        },
        {
          id: assistantId,
          thread_id: threadId,
          role: "assistant",
          content: "",
          status: "pending",
          created_at: now,
          updated_at: now,
        },
      ]);
      await sendCoachMessage(
        threadId,
        {
          content,
          match_ids: selectedMatches,
          goal_ids: selectedGoals,
          client_request_id: requestId,
          ...(choice.model ? { inference: choice } : {}),
          ...(binding?.training_turn
            ? { training_turn: binding.training_turn }
            : {}),
          ...(binding?.evolution_scope
            ? { evolution_scope: binding.evolution_scope }
            : evolutionScope
              ? { evolution_scope: evolutionScope }
              : {}),
        },
        (streamEvent) => {
          if (!isCurrent()) return;
          if (streamEvent.type === "start") {
            serverAccepted = true;
            setDraft((old) => (old.trim() === content ? "" : old));
            clearPending(requestId);
            if (evolutionScope) setAttachedEvolution(false);
            setThread((previous) =>
              previous
                ? { ...previous, active_run_id: streamEvent.run_id }
                : previous,
            );
            setMessages((previous) =>
              previous.map((item) =>
                item.id === assistantId
                  ? { ...item, status: "streaming", run_id: streamEvent.run_id }
                  : item,
              ),
            );
          } else if (streamEvent.type === "delta") {
            setTool("");
            setMessages((previous) =>
              previous.map((item) =>
                item.id === assistantId
                  ? {
                      ...item,
                      content: item.content + streamEvent.text,
                      status: "streaming",
                    }
                  : item,
              ),
            );
          } else if (streamEvent.type === "tool") setTool(streamEvent.name);
          else if (streamEvent.type === "done") {
            if (!serverAccepted) {
              clearPending(requestId);
              setDraft((old) => (old.trim() === content ? "" : old));
            }
            embedded?.onSent?.(content);
            updateThread(streamEvent.thread);
            setMessages((previous) =>
              previous.map((item) =>
                item.id === assistantId ? streamEvent.message : item,
              ),
            );
          } else if (streamEvent.type === "error") {
            clearPending(requestId);
            setDraft((old) => old || content);
            setError(streamEvent.message);
            if (
              [
                "model_unavailable",
                "model_mismatch",
                "model_rerouted",
                "modelNotFound",
                "policyCapacityUnavailable",
                "usageLimitExceeded",
                "rateLimitExceeded",
              ].includes(streamEvent.code ?? "")
            ) {
              setDraft((previous) => previous || content);
              if (preparedEvolution) setAttachedEvolution(preparedEvolution);
              void checkStatus();
            }
            setMessages((previous) =>
              previous.map((item) =>
                item.id === assistantId ? { ...item, status: "failed" } : item,
              ),
            );
          }
        },
        abort.signal,
        profileId,
      );
      // Read the persisted messages/proposals, including the real user message id.
      const detail = await coachApi<ThreadDetail>(
        `/api/coach/threads/${encodeURIComponent(threadId)}`,
        { signal: abort.signal },
      );
      if (!isCurrent()) return;
      updateThread(detail.thread);
      setMessages(detail.messages);
      setProposals(detail.proposals ?? []);
      const last = detail.messages.at(-1);
      if (
        last?.status === "completed" &&
        detail.proposals?.some(
          (p) =>
            p.run_id === last.run_id &&
            p.status === "pending" &&
            proposalGoals(p).length,
        )
      )
        notify(
          "Tienes una propuesta al final de la conversación. Revísala antes de activarla.",
        );
      const saved = savedPlanSelection(detail);
      if (saved && !compact) setSelectedGoals(saved);
      void reload();
    } catch (cause) {
      if (!isCurrent()) return;
      setError(errorText(cause));
      if (!serverAccepted) setDraft((previous) => previous || content);
      setMessages((previous) =>
        previous.map((item) =>
          item.id === assistantId ? { ...item, status: "interrupted" } : item,
        ),
      );
      // Discover whether the run continues on the server before allowing a retry.
      if (activeThread) {
        try {
          const detail = await coachApi<ThreadDetail>(
            `/api/coach/threads/${encodeURIComponent(activeThread.id)}`,
            { signal: abort.signal },
          );
          if (!isCurrent()) return;
          updateThread(detail.thread);
          if (detail.messages.some((m) => m.client_request_id === requestId)) {
            clearPending(requestId);
            setDraft((old) => (old.trim() === content ? "" : old));
          }
          setMessages(detail.messages);
          setProposals(detail.proposals ?? []);
        } catch {
          /* Keep the visible text and draft if the network is unavailable. */
        }
      }
      void checkStatus();
    } finally {
      if (controller.current === abort) {
        setSending(false);
        if (serverAccepted) setUsageRevision((value) => value + 1);
        setTool("");
        controller.current = null;
      }
    }
  }

  async function cancel() {
    if (!thread) return;
    setCancelling(true);
    try {
      await coachApi(
        `/api/coach/threads/${encodeURIComponent(thread.id)}/cancel`,
        {
          method: "POST",
          body: "{}",
        },
      );
      controller.current?.abort();
      await loadThread(thread.id);
      setUsageRevision((value) => value + 1);
      notify("Respuesta detenida. Lo escrito queda guardado.");
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setCancelling(false);
    }
  }

  async function inspectContext() {
    packetRequest.current?.abort();
    const request = new AbortController();
    packetRequest.current = request;
    setPacketLoading(true);
    try {
      const value = await coachApi("/api/coach/packet", {
        method: "POST",
        signal: request.signal,
        body: JSON.stringify({
          match_ids: selectedMatches,
          goal_ids: selectedGoals,
          question: draft.slice(0, 5000) || "Revisión de mis objetivos activos",
          ...(evolutionScope ? { evolution_scope: evolutionScope } : {}),
        }),
      });
      if (!request.signal.aborted)
        setPacketResult({ scope: packetScope, value });
    } catch (cause) {
      if (!request.signal.aborted) notify(errorText(cause), true);
    } finally {
      if (packetRequest.current === request) {
        setPacketLoading(false);
        packetRequest.current = null;
      }
    }
  }

  const [preferred, setPreferred] = useState<Record<string, number>>({});
  const [, setMain] = useWorkspaceState("evolution.trainingGoalId", "auto");
  const [, setEvolutionGoal] = useWorkspaceState("evolution.goalId", "auto");
  function showAgreement(id: string) {
    setMain(id);
    setEvolutionGoal(id);
  }
  async function decideProposal(proposal: ChatProposal, reject = false) {
    const generation = loadGeneration.current;
    setApplying(proposal.id);
    try {
      const decision = await coachApi<{ proposal: ChatProposal }>(
        `/api/coach/proposals/${encodeURIComponent(proposal.id)}/${reject ? "reject" : "apply"}`,
        {
          method: "POST",
          body: JSON.stringify({ profile_id: profileId, version: proposal.id }),
        },
      );
      if (!reject && generation === loadGeneration.current) {
        const applied = decision.proposal;
        if (
          applied?.kind === "plan" &&
          applied.plan.goals.some((g) => g.terms)
        ) {
          const id = applied.goal_ids?.[preferred[proposal.id] ?? 0];
          if (id) showAgreement(id);
        }
        if (applied?.kind === "goal" && applied.goal.terms && applied.goal_id)
          showAgreement(applied.goal_id);
      }
      if (thread) {
        const detail = await coachApi<ThreadDetail>(
          `/api/coach/threads/${encodeURIComponent(thread.id)}`,
        );
        if (generation !== loadGeneration.current) return;
        updateThread(detail.thread);
        setProposals(detail.proposals ?? []);
        if (
          !compact &&
          !reject &&
          (proposal.kind === "plan" || proposal.kind === "goal")
        )
          setSelectedGoals(detail.thread.goal_ids);
      }
      await reload();
      if (generation === loadGeneration.current)
        notify(reject ? "Propuesta rechazada." : "Cambios guardados.");
    } catch (cause) {
      if (generation === loadGeneration.current) notify(errorText(cause), true);
    } finally {
      setApplying((current) => (current === proposal.id ? null : current));
    }
  }

  async function confirmAnswer(id: string) {
    if (!thread?.review) return;
    try {
      const updated = await coachApi<ChatThread>(
        "/api/coach/threads/" +
          encodeURIComponent(thread.id) +
          "/confirm-review",
        {
          method: "POST",
          body: JSON.stringify({ message_id: id, profile_id: profileId }),
        },
      );
      if (
        currentProfileId() === profileId &&
        selection.current === updated.id
      ) {
        updateThread(updated);
        embedded?.onConfirmed?.(updated);
      }
    } catch (e) {
      setError(errorText(e));
    }
  }
  const busy = sending || !!thread?.active_run_id;
  const selecting = busy || loading;
  const models = status?.models ?? [];
  const nextModel = resolveCoachModel(models, choice);
  const connected = !!status?.connected && !!status?.authenticated;
  const ready = connected && !!nextModel;
  const authUrl = officialLoginUrl(login?.auth_url ?? login?.verification_url);

  return (
    <CoachReferences
      data={data}
      openMatch={openMatch}
      navigate={navigate}
      texts={[
        ...messages
          .filter((message) => message.role === "assistant")
          .map((message) => ({
            text: message.content,
            streaming: ["pending", "streaming"].includes(message.status),
            traceable: message.source_inventory_version === 1,
          })),
        ...proposals.flatMap((proposal) =>
          [
            ...proposalGoals(proposal).flatMap((goal) => [
              goal.focus,
              ...(goal.terms ? agreementTexts(goal.terms) : [goal.exercise]),
              goal.success_criterion ?? "",
            ]),
            ...proposalReviews(proposal).flatMap(({ assessment }) =>
              assessment
                ? [
                    assessment.summary,
                    assessment.recommendation,
                    ...assessment.match_ids,
                  ]
                : [],
            ),
            proposal.kind === "goal" ? (proposal.reason ?? "") : "",
          ].map((text) => ({ text })),
        ),
      ]}
    >
      <div
        ref={frame}
        className={
          compact
            ? "embedded-coach" + (expanded ? " expanded" : "")
            : "coach-full"
        }
        role={expanded ? "dialog" : undefined}
        aria-modal={expanded || undefined}
        aria-label={expanded ? "Coach ampliado" : undefined}
      >
        {embedded ? (
          <header>
            <strong>{embedded.label}</strong>
            <Button
              variant="ghost"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? "Volver" : "Ampliar"}
            </Button>
          </header>
        ) : (
          <Heading
            title="Tu coach, dentro de SoloQ Lab"
            description="Revisa partidas, decide qué practicar y guarda los objetivos en tu plan."
          />
        )}

        {embedded?.evidence}
        <section
          className={`coach-chat-connection ${connected ? "is-ready" : ""}`}
          aria-label="Conexión del coach"
        >
          <div className="coach-chat-connection-icon">
            {connected ? <ShieldCheck size={21} /> : <Link2 size={21} />}
          </div>
          <div className="coach-chat-connection-copy">
            <strong>
              {data.settings.hosted
                ? "Coach web pendiente de autorización"
                : connected
                  ? "Tu cuenta de ChatGPT está conectada"
                  : status?.connected
                    ? "Conecta tu cuenta de ChatGPT"
                    : "Activa tu conexión con ChatGPT"}
            </strong>
            <p>
              {data.settings.hosted
                ? status?.message ||
                  "Puedes seguir consultando las conversaciones guardadas."
                : connected
                  ? models.length
                    ? "Usa los modelos disponibles para tu cuenta."
                    : status?.message ||
                      "ChatGPT aún no ofrece un modelo disponible para esta cuenta."
                  : "Puedes conectar una cuenta gratuita. El historial y el plan siguen disponibles mientras tanto."}
            </p>
          </div>
          {!data.settings.hosted && (
            <div className="coach-chat-connection-actions">
              {!status?.authenticated && !loginPending && (
                <Button
                  onClick={() => void connect()}
                  loading={loginLoading}
                  disabled={statusLoading}
                >
                  <Link2 size={14} />
                  Conectar ChatGPT
                </Button>
              )}
              <Button
                variant="secondary"
                onClick={() =>
                  void (status?.connected ? checkStatus() : repair())
                }
                loading={statusLoading}
                aria-label="Comprobar conexión del coach"
              >
                <RefreshCw size={14} />
                <span>
                  {status?.connected ? "Comprobar" : "Reparar conexión"}
                </span>
              </Button>
              {status?.authenticated && status.can_logout && (
                <Button
                  variant="secondary"
                  onClick={() => void disconnect()}
                  disabled={sending || !!thread?.active_run_id}
                >
                  Desconectar ChatGPT
                </Button>
              )}
            </div>
          )}
          {!data.settings.hosted && !status?.connected && !statusLoading && (
            <div className="coach-chat-setup">
              <p>Estamos recuperando el motor de coaching automáticamente.</p>
              <small>
                Puedes pulsar «Reparar conexión» para reintentarlo ahora. No
                necesitas instalar herramientas ni abrir una terminal.
              </small>
            </div>
          )}
          {loginPending && (
            <div className="coach-chat-login" role="status">
              <LoaderCircle size={17} className="spin" />
              <div>
                <strong>Termina la conexión en OpenAI</strong>
                <p>
                  Esta pantalla se actualizará cuando completes el inicio de
                  sesión.
                </p>
                {login?.user_code && (
                  <div className="coach-chat-device-code">
                    <code>{login.user_code}</code>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label="Copiar código de conexión"
                      onClick={() =>
                        void copy(login.user_code!, "Código copiado.")
                      }
                    >
                      <Copy size={15} />
                    </button>
                  </div>
                )}
                {authUrl && (
                  <a
                    className="text-link"
                    href={authUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Abrir inicio de sesión
                    <ExternalLink size={12} />
                  </a>
                )}
                <button
                  type="button"
                  className="text-link"
                  onClick={() => void cancelLogin()}
                >
                  Cerrar instrucciones
                </button>
              </div>
            </div>
          )}
          {status?.connected && !status.authenticated && !loginPending && (
            <div className="coach-chat-login-alternative">
              <button
                type="button"
                className="text-link"
                disabled={loginLoading}
                onClick={() => void connect("device")}
              >
                Conectar con un código de dispositivo
                <ArrowRight size={12} />
              </button>
            </div>
          )}
          {statusError && (
            <div className="coach-chat-inline-error" role="alert">
              {statusError}
            </div>
          )}
        </section>

        <div className="coach-chat-layout">
          {!compact && (
            <aside
              className={`coach-chat-history ${historyOpen ? "is-open" : ""}`}
              aria-label="Conversaciones de coaching"
            >
              <div className="coach-chat-history-top">
                <h2>Conversaciones</h2>
                <button
                  ref={historyToggle}
                  className="coach-chat-history-toggle"
                  type="button"
                  aria-expanded={historyOpen}
                  aria-controls="coach-chat-thread-list"
                  onClick={() => setHistoryOpen((open) => !open)}
                >
                  <List size={17} aria-hidden="true" />
                  Conversaciones
                  <ChevronDown size={15} aria-hidden="true" />
                </button>
                <button
                  className="coach-chat-new"
                  type="button"
                  onClick={() => selectConversation(null)}
                  disabled={busy}
                >
                  <Plus size={16} aria-hidden="true" />
                  Nueva conversación
                </button>
              </div>
              <div
                id="coach-chat-thread-list"
                className="coach-chat-thread-list"
              >
                {threads.map((item) => (
                  <div className="coach-thread-row" key={item.id}>
                    <button
                      type="button"
                      className={rememberedThread === item.id ? "selected" : ""}
                      onClick={() => selectConversation(item)}
                      disabled={busy}
                      aria-current={
                        rememberedThread === item.id ? "true" : undefined
                      }
                    >
                      <MessageSquareText size={15} />
                      <span>
                        <strong>{item.title}</strong>
                        <small>
                          {date(item.updated_at)} · {item.match_ids.length}{" "}
                          partidas
                          {item.active_run_id ? " · En curso" : ""}
                        </small>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="icon-btn coach-thread-rename"
                      aria-label={`Renombrar ${item.title}`}
                      onClick={() => {
                        setRenaming(item);
                        setRenameValue(item.title);
                        setRenameError("");
                        setAutomaticName(false);
                      }}
                    >
                      <Pencil size={14} />
                    </button>
                  </div>
                ))}
                {!threads.length && (
                  <p>
                    {loading
                      ? "Cargando conversaciones…"
                      : "Aún no hay conversaciones."}
                  </p>
                )}
              </div>
            </aside>
          )}

          <section
            className="coach-chat-main"
            aria-label="Conversación con el coach"
          >
            {!compact && (
              <div className="coach-chat-main-header">
                <div>
                  <span className="coach-chat-status-dot" data-ready={ready} />
                  <strong>
                    {thread?.review && (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() =>
                          openMatch(thread.review!.match_id, {
                            tab: "replay",
                            time: thread.review!.seconds,
                            review: thread.id,
                          })
                        }
                      >
                        Jugada · {clock(thread.review.seconds)}
                      </button>
                    )}
                    {thread?.title ||
                      threads.find((item) => item.id === rememberedThread)
                        ?.title ||
                      "Nueva conversación"}
                  </strong>
                </div>
                {!binding && !reviewId && (
                  <button
                    type="button"
                    className={`coach-chat-context-toggle ${contextOpen ? "selected" : ""}`}
                    onClick={() => setContextOpen(!contextOpen)}
                    aria-expanded={contextOpen}
                    aria-controls="coach-chat-context"
                  >
                    <Target size={14} />
                    <span>
                      {selectedMatches.length}{" "}
                      {selectedMatches.length === 1 ? "partida" : "partidas"} ·{" "}
                      {selectedGoals.length}{" "}
                      {selectedGoals.length === 1 ? "objetivo" : "objetivos"}
                    </span>
                    <ChevronDown size={14} />
                  </button>
                )}
              </div>
            )}

            {!binding && !reviewId && (
              <div
                className="coach-chat-scope"
                aria-label="Cuenta y objetivos del siguiente mensaje"
              >
                <span>
                  {data.player?.riot_id || "Sin cuenta de League vinculada"}
                </span>
                {goals
                  .filter((goal) => selectedGoals.includes(goal.id))
                  .slice(0, 3)
                  .map((goal) => (
                    <span className="coach-chat-scope-goal" key={goal.id}>
                      <Target size={13} aria-hidden="true" />
                      {goal.focus}
                    </span>
                  ))}
                {selectedGoals.length > 3 && (
                  <span>+{selectedGoals.length - 3}</span>
                )}
              </div>
            )}

            {!binding && !reviewId && contextOpen && (
              <div id="coach-chat-context" className="coach-chat-context">
                <div className="coach-chat-context-heading">
                  <div>
                    <strong>Contexto para tu siguiente mensaje</strong>
                    <p>
                      El coach recibe tu perfil y memoria, y puede consultar más
                      evidencia cuando la necesite.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label="Cerrar selección de contexto"
                    onClick={() => setContextOpen(false)}
                  >
                    <X size={17} />
                  </button>
                </div>
                <div className="coach-chat-goal-options">
                  {goals.map((goal) => (
                    <label key={goal.id}>
                      <input
                        type="checkbox"
                        disabled={
                          selecting ||
                          (!selectedGoals.includes(goal.id) &&
                            selectedGoals.length >= 30)
                        }
                        checked={selectedGoals.includes(goal.id)}
                        onChange={() =>
                          setSelectedGoals(
                            selectedGoals.includes(goal.id)
                              ? selectedGoals.filter((id) => id !== goal.id)
                              : [...selectedGoals, goal.id],
                          )
                        }
                      />
                      <Target size={13} />
                      <span>{goal.focus}</span>
                    </label>
                  ))}
                  {!goals.length && (
                    <p>
                      Todavía no hay objetivos activos.{" "}
                      <button
                        type="button"
                        className="text-link"
                        onClick={() => navigate("plan")}
                      >
                        Crea tu primer objetivo
                      </button>
                      .
                    </p>
                  )}
                </div>
                <div className="coach-chat-context-presets">
                  <span>PARTIDAS</span>
                  <div>
                    <button
                      type="button"
                      className="text-link"
                      disabled={selecting || !matches.length}
                      onClick={() =>
                        setSelectedMatches(
                          matches.slice(0, 5).map((match) => match.match_id),
                        )
                      }
                    >
                      Últimas 5
                    </button>
                    <button
                      type="button"
                      className="text-link"
                      disabled={selecting || !matches.length}
                      onClick={() =>
                        setSelectedMatches(
                          matches.slice(0, 10).map((match) => match.match_id),
                        )
                      }
                    >
                      Últimas 10
                    </button>
                    <button
                      type="button"
                      className="text-link"
                      disabled={selecting || !selectedMatches.length}
                      onClick={() => setSelectedMatches([])}
                    >
                      Limpiar
                    </button>
                  </div>
                </div>
                <div className="coach-chat-match-options">
                  {matches.map((match) => (
                    <label key={match.match_id}>
                      <input
                        type="checkbox"
                        disabled={
                          selecting ||
                          (!selectedMatches.includes(match.match_id) &&
                            selectedMatches.length >= 30)
                        }
                        checked={selectedMatches.includes(match.match_id)}
                        onChange={() =>
                          setSelectedMatches(
                            selectedMatches.includes(match.match_id)
                              ? selectedMatches.filter(
                                  (id) => id !== match.match_id,
                                )
                              : [...selectedMatches, match.match_id],
                          )
                        }
                      />
                      <Champion name={match.champion} size={24} />
                      <span>
                        {match.champion}
                        <small>{date(match.game_start_timestamp)}</small>
                      </span>
                      <span className={match.win ? "mint" : "red"}>
                        {match.win ? "Victoria" : "Derrota"}
                      </span>
                      <button
                        className="icon-btn"
                        type="button"
                        aria-label={`Abrir partida ${match.match_id}`}
                        onClick={(event) => {
                          event.preventDefault();
                          openMatch(match.match_id);
                        }}
                      >
                        <ExternalLink size={12} />
                      </button>
                    </label>
                  ))}
                  {!matches.length && (
                    <p>Aún no hay partidas del rol de entrenamiento.</p>
                  )}
                </div>
                <div className="coach-chat-context-foot">
                  <small>
                    Hasta 30 partidas por revisión. Puedes cambiar el alcance en
                    cada mensaje.
                  </small>
                  <Button
                    variant="ghost"
                    onClick={() => void inspectContext()}
                    loading={packetLoading}
                    disabled={selecting || detachedComparison}
                  >
                    <Eye size={13} />
                    Ver contexto
                  </Button>
                </div>
              </div>
            )}

            <div
              className="coach-chat-scroll"
              ref={scroll}
              onScroll={() => {
                const element = scroll.current;
                if (!element) return;
                const bottom =
                  element.scrollHeight -
                    element.scrollTop -
                    element.clientHeight <
                  120;
                nearBottom.current = bottom;
                setAtBottom(bottom);
              }}
              tabIndex={0}
              aria-label="Mensajes del coach"
            >
              {loading ? (
                <div className="coach-chat-loading" role="status">
                  <LoaderCircle size={22} className="spin" />
                  <span>Recuperando tu conversación…</span>
                </div>
              ) : !messages.length && (binding || reviewId) ? (
                <div className="coach-intro">
                  {embedded?.welcome ?? "¿Qué te gustaría entender?"}
                </div>
              ) : !messages.length ? (
                <div className="coach-chat-welcome">
                  <div className="coach-chat-welcome-mark">
                    <Sparkles size={29} />
                  </div>
                  <h2>¿Qué quieres revisar?</h2>
                  <p>
                    Escribe una pregunta o usa uno de estos puntos de partida.
                  </p>
                  <div className="coach-chat-starters">
                    {QUICK_QUESTIONS.map((question) => (
                      <button
                        type="button"
                        key={question.title}
                        onClick={() => {
                          if (!draft.includes(question.text)) {
                            const next = [draft.trim(), question.text]
                              .filter(Boolean)
                              .join("\n\n");
                            if (next.length > 20000) {
                              setError(
                                "Acorta el borrador para añadir esta pregunta.",
                              );
                              composer.current?.focus();
                              return;
                            }
                            setDraft(next);
                          }
                          composer.current?.focus();
                        }}
                      >
                        <MessageSquareText size={16} />
                        <span>{question.title}</span>
                        <ArrowRight size={15} />
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="coach-chat-message-list">
                  {messages.map((message) => (
                    <article
                      key={message.id}
                      className={`coach-chat-message ${message.role}`}
                      aria-label={
                        message.role === "user"
                          ? "Tu mensaje"
                          : "Respuesta del coach"
                      }
                    >
                      <div className="coach-chat-message-avatar">
                        {message.role === "assistant" ? (
                          <Sparkles size={17} />
                        ) : (
                          data.player?.riot_id.slice(0, 1) || "T"
                        )}
                      </div>
                      <div className="coach-chat-message-content">
                        <div className="coach-chat-message-meta">
                          <strong>
                            {message.role === "assistant" ? "Tu coach" : "Tú"}
                          </strong>
                          <time dateTime={message.created_at}>
                            {time(message.created_at)}
                          </time>
                          {message.inference && (
                            <small>
                              {models.find(
                                ({ model }) =>
                                  model === message.inference?.model,
                              )?.display_name ?? message.inference.model}
                              {" · "}
                              {coachEffortLabel(message.inference.effort)}
                            </small>
                          )}
                        </div>
                        {message.role === "assistant" &&
                          message.status === "completed" &&
                          thread?.review &&
                          (message.id === thread.review.confirmed_message_id ? (
                            <small>Conclusión confirmada</small>
                          ) : (
                            <details>
                              <summary>Opciones de respuesta</summary>
                              <Button
                                variant="ghost"
                                disabled={busy}
                                onClick={() => confirmAnswer(message.id)}
                              >
                                Confirmar como conclusión de la jugada
                              </Button>
                            </details>
                          ))}
                        {message.review_links?.map((link) => (
                          <button
                            type="button"
                            className="btn btn-secondary"
                            key={link.thread_id}
                            onClick={() =>
                              openMatch(link.match_id, {
                                tab: "replay",
                                time: link.seconds,
                                review: link.thread_id,
                              })
                            }
                          >
                            Ver antecedente · {link.match_id} ·{" "}
                            {clock(link.seconds)}
                          </button>
                        ))}
                        {message.content ? (
                          <CoachMessageBody
                            text={message.content}
                            playerText={message.role === "user"}
                            traceable={message.source_inventory_version === 1}
                            streaming={["pending", "streaming"].includes(
                              message.status,
                            )}
                          />
                        ) : message.status === "pending" ||
                          message.status === "streaming" ? (
                          <div className="coach-chat-thinking">
                            <span />
                            <span />
                            <span />
                            <small>
                              {tool
                                ? "Consultando tus evidencias…"
                                : "Preparando la revisión…"}
                            </small>
                          </div>
                        ) : (
                          <p className="muted">No se generó una respuesta.</p>
                        )}
                        {["failed", "interrupted"].includes(message.status) && (
                          <span className="coach-chat-message-interrupted">
                            {message.error_message ||
                              (message.status === "interrupted"
                                ? "Respuesta interrumpida"
                                : "La respuesta no se completó")}
                          </span>
                        )}
                        {message.content &&
                          message.role === "assistant" &&
                          !["pending", "streaming"].includes(
                            message.status,
                          ) && (
                            <CopyCoachResponse
                              text={message.content}
                              traceable={message.source_inventory_version === 1}
                              onCopy={(value) =>
                                void copy(value, "Respuesta copiada.")
                              }
                            />
                          )}
                      </div>
                    </article>
                  ))}
                  {busy && tool && (
                    <div className="coach-chat-tool" role="status">
                      <LoaderCircle size={13} className="spin" />
                      {tool === "save_training_plan"
                        ? "Preparando tu propuesta…"
                        : tool === "research_coaching"
                          ? "Consultando guías y fuentes públicas…"
                          : tool === "save_coaching_followup"
                            ? "Preparando el seguimiento…"
                            : "Revisando tus partidas y tu plan…"}
                    </div>
                  )}
                </div>
              )}
              {proposals.length > 0 && (
                <div className="coach-chat-proposals">
                  {proposals.map((proposal) => (
                    <div key={proposal.id} className="coach-chat-proposal">
                      <div>
                        <Badge tone="gold">
                          <Target size={11} />
                          {proposal.kind === "goal"
                            ? "Objetivo propuesto"
                            : proposal.kind === "plan"
                              ? "Plan propuesto"
                              : "Cambios propuestos"}
                        </Badge>
                        {proposal.status === "pending" &&
                          proposal.kind === "plan" &&
                          proposal.plan.goals.length > 1 &&
                          proposal.plan.goals.some((g) => g.terms) && (
                            <label>
                              Ejercicio principal en Inicio
                              <select
                                value={preferred[proposal.id] ?? 0}
                                onChange={(e) =>
                                  setPreferred({
                                    ...preferred,
                                    [proposal.id]: Number(e.target.value),
                                  })
                                }
                              >
                                {proposal.plan.goals.map((g, i) => (
                                  <option key={i} value={i}>
                                    {g.focus}
                                    {i === 0 ? " · Recomendado" : ""}
                                  </option>
                                ))}
                              </select>
                            </label>
                          )}
                        {proposalGoals(proposal).map((goal, index) => (
                          <div key={index}>
                            <div className="coach-chat-proposal-focus">
                              <CoachMessageBody text={goal.focus} />
                            </div>
                            {!goal.terms && (
                              <CoachMessageBody text={goal.exercise} />
                            )}
                            {goal.success_criterion && (
                              <div>
                                <strong>Qué revisar </strong>
                                <CoachMessageBody
                                  text={goal.success_criterion}
                                />
                              </div>
                            )}
                            {(goal.champion || goal.skill) && (
                              <p>
                                {[
                                  goal.champion,
                                  TRAINING_SKILLS.find(
                                    ({ id }) => id === goal.skill,
                                  )?.label,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            )}
                            {goal.monitor_metrics !== undefined && (
                              <p>
                                {goal.monitor_metrics.length
                                  ? goal.monitor_metrics
                                      .map(metricLabel)
                                      .join(" · ")
                                  : "Sin indicadores seleccionados"}
                              </p>
                            )}
                            {goal.terms ? (
                              <AgreementSummary terms={goal.terms} />
                            ) : (
                              goal.review_after_games && (
                                <p>
                                  Lo revisamos después de{" "}
                                  {goal.review_after_games} partidas.
                                </p>
                              )
                            )}
                            {goal.evolution_definition && (
                              <ProposalReviewDefinition
                                definition={goal.evolution_definition}
                              />
                            )}
                          </div>
                        ))}
                        {proposal.kind === "plan" &&
                          proposal.replaces.length > 0 && (
                            <div>
                              <strong>Objetivos que se retiran</strong>
                              <ul>
                                {proposal.replaces.map(({ id, focus }) => (
                                  <li key={id}>{focus}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        {proposalReviews(proposal).map(
                          ({ goal_id, definition, assessment }) => (
                            <div key={goal_id}>
                              <strong>
                                {data.context?.active_goals.find(
                                  ({ id }) => id === goal_id,
                                )?.focus ?? goal_id}
                              </strong>
                              {definition && (
                                <ProposalReviewDefinition
                                  definition={definition}
                                />
                              )}
                              {assessment && (
                                <>
                                  <CoachMessageBody text={assessment.summary} />
                                  <CoachMessageBody
                                    text={assessment.recommendation}
                                  />
                                  {assessment.match_ids.length > 0 && (
                                    <CoachMessageBody
                                      text={assessment.match_ids.join(", ")}
                                    />
                                  )}
                                </>
                              )}
                            </div>
                          ),
                        )}
                        {proposalTitle(proposal) && (
                          <p>Nuevo título · {proposalTitle(proposal)}</p>
                        )}
                        {proposal.kind === "followup" &&
                          (proposal.followup ? (
                            <>
                              <strong>{proposal.followup.topic}</strong>
                              <p>{followupPhases[proposal.followup.phase]}</p>
                              <CoachMessageBody
                                text={proposal.followup.checkpoint}
                              />
                              <CoachMessageBody
                                text={proposal.followup.question}
                              />
                            </>
                          ) : (
                            <p>
                              Cerrar seguimiento ·{" "}
                              {proposal.previous_followup?.topic}
                            </p>
                          ))}
                        {proposal.kind === "goal" &&
                          proposal.reason &&
                          proposal.reason.trim() !==
                            proposal.goal.terms?.reason.trim() && (
                            <div className="coach-chat-proposal-reason">
                              <CoachMessageBody text={proposal.reason} />
                            </div>
                          )}
                      </div>
                      {proposal.status === "applied" ? (
                        <Badge tone="mint">
                          <Check size={12} />
                          Guardado
                        </Badge>
                      ) : proposal.status === "rejected" ? (
                        <span>Rechazada</span>
                      ) : (
                        <div>
                          {proposal.context_version ? (
                            <Button
                              variant="secondary"
                              loading={applying === proposal.id}
                              disabled={busy || applying !== null}
                              onClick={() => void decideProposal(proposal)}
                            >
                              <Plus size={13} />
                              {proposal.kind === "goal"
                                ? "Añadir objetivo"
                                : proposal.kind === "plan"
                                  ? "Confirmar plan"
                                  : "Confirmar cambios"}
                            </Button>
                          ) : (
                            <p>
                              Pide al coach una propuesta nueva para aplicarla.
                            </p>
                          )}
                          <Button
                            variant="secondary"
                            disabled={busy || applying !== null}
                            onClick={() => void decideProposal(proposal, true)}
                          >
                            Rechazar
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {!atBottom && messages.length > 0 && (
              <button
                type="button"
                className="coach-chat-jump"
                onClick={() => {
                  nearBottom.current = true;
                  setAtBottom(true);
                  scroll.current?.scrollTo({
                    top: scroll.current.scrollHeight,
                    behavior: "smooth",
                  });
                }}
              >
                <ArrowDown size={13} />
                Ir al último mensaje
              </button>
            )}
            {!busy &&
              ["interrupted", "failed"].includes(
                messages.at(-1)?.status ?? "",
              ) && (
                <Button
                  variant="ghost"
                  disabled={!!draft}
                  onClick={() => {
                    setDraft(
                      messages.findLast((m) => m.role === "user")?.content ??
                        "",
                    );
                    composer.current?.focus();
                  }}
                >
                  Recuperar pregunta para reintentar
                </Button>
              )}
            {error && (
              <div className="coach-chat-error" role="alert">
                <p>{error}</p>
                <button
                  type="button"
                  className="text-link"
                  disabled={sending || loading}
                  onClick={retryConversation}
                >
                  <RefreshCw size={12} />
                  {rememberedThread
                    ? "Recuperar conversación"
                    : "Volver a cargar conversaciones"}
                </button>
              </div>
            )}
            <form
              className="coach-chat-composer"
              onSubmit={(event) => void send(event)}
            >
              {thread?.coaching_followup && (
                <details className="coach-chat-followup">
                  <summary>
                    {followupPhases[thread.coaching_followup.phase]} ·{" "}
                    {thread.coaching_followup.topic}
                  </summary>
                  <p>{thread.coaching_followup.checkpoint}</p>
                  <p>
                    <strong>{thread.coaching_followup.question}</strong>
                  </p>
                  <button
                    className="text-link"
                    type="button"
                    onClick={() => {
                      const topic = thread.coaching_followup?.topic;
                      if (topic)
                        setDraft(
                          (previous) => previous || `Sobre «${topic}», `,
                        );
                      composer.current?.focus();
                    }}
                  >
                    Retomar seguimiento
                  </button>
                </details>
              )}
              {preparedEvolution && (
                <div className="coach-chat-composer-bottom">
                  <span role="status">
                    {detachedComparison
                      ? "Las partidas o el objetivo cambiaron. Recupera la selección en Evolución o quita la comparación."
                      : "Comparación de Evolución adjunta"}
                  </span>
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => {
                      setDraft((previous) =>
                        previous.replace(preparedEvolution.prompt, "").trim(),
                      );
                      setAttachedEvolution(false);
                    }}
                  >
                    Quitar comparación
                  </button>
                </div>
              )}
              <label className="sr-only" htmlFor={draftId}>
                {embedded?.reviewId
                  ? "Pregunta al Coach"
                  : "Tu mensaje al coach"}
              </label>
              <textarea
                ref={composer}
                id={draftId}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder={
                  ready
                    ? "Cuéntale a tu coach qué quieres trabajar…"
                    : connected
                      ? "Prepara tu pregunta mientras eliges un modelo…"
                      : data.settings.hosted
                        ? "Puedes guardar un borrador para más adelante…"
                        : "Prepara tu pregunta mientras conectas ChatGPT…"
                }
                rows={compact ? 2 : 3}
                maxLength={20000}
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    !event.shiftKey &&
                    !event.nativeEvent.isComposing
                  ) {
                    event.preventDefault();
                    void send();
                  }
                }}
              />
              {connected && (
                <details open={!compact || !ready} className="chat-preferences">
                  {compact ? (
                    <summary>Modelo y consumo</summary>
                  ) : (
                    <summary hidden>Modelo y consumo</summary>
                  )}
                  <div className="coach-composer-settings">
                    {models.length > 0 && (
                      <CoachModelControl
                        models={models}
                        choice={choice}
                        onChange={setChoice}
                      />
                    )}
                    <CoachUsageMeter
                      authenticated={connected}
                      refreshRevision={usageRevision}
                      selectedModel={nextModel?.model.model}
                    />
                  </div>
                </details>
              )}
              <div className="coach-chat-composer-bottom">
                <span>
                  {busy ? (
                    <>
                      <LoaderCircle size={12} className="spin" />
                      El coach está trabajando con tu contexto
                    </>
                  ) : (
                    <>
                      <ShieldCheck size={12} />
                      Conversación guardada en tu espacio
                    </>
                  )}
                </span>
                {busy ? (
                  <Button
                    variant="secondary"
                    onClick={() => void cancel()}
                    loading={cancelling}
                    disabled={!thread?.active_run_id}
                    type="button"
                  >
                    <Square size={12} />
                    Detener
                  </Button>
                ) : (
                  <Button
                    type="submit"
                    disabled={
                      !draft.trim() || !ready || loading || detachedComparison
                    }
                    aria-label="Enviar mensaje al coach"
                  >
                    <Send size={14} />
                    Enviar
                  </Button>
                )}
              </div>
            </form>
            <div className="coach-chat-footnote">
              Enter para enviar · Mayús + Enter para saltar de línea. Tu coach
              te dirá cuándo necesita más información.
            </div>
          </section>
        </div>
      </div>
      {renaming && (
        <Modal
          title="Renombrar conversación"
          onClose={() => {
            if (!renameSaving) setRenaming(null);
          }}
        >
          <form
            onSubmit={async (event) => {
              event.preventDefault();
              if (renameSaving || !renameValue.trim()) return;
              setRenameSaving(true);
              setRenameError("");
              try {
                const saved = await coachApi<ChatThread>(
                  `/api/coach/threads/${encodeURIComponent(renaming.id)}`,
                  {
                    method: "PATCH",
                    body: JSON.stringify({
                      title: renameValue.trim(),
                      automatic: automaticName,
                    }),
                  },
                );
                setThreads((previous) =>
                  previous.map((item) =>
                    item.id === saved.id ? mergeChatThread(item, saved) : item,
                  ),
                );
                setThread((previous) =>
                  previous?.id === saved.id
                    ? mergeChatThread(previous, saved)
                    : previous,
                );
                setRenaming(null);
              } catch (cause) {
                setRenameError(errorText(cause));
              } finally {
                setRenameSaving(false);
              }
            }}
          >
            <Field
              label="Nombre de la conversación"
              hint="Este nombre se guardará y el coach no lo cambiará."
            >
              <input
                autoFocus
                maxLength={120}
                value={renameValue}
                onChange={(event) => setRenameValue(event.target.value)}
                disabled={renameSaving}
              />
            </Field>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={automaticName}
                onChange={(event) => setAutomaticName(event.target.checked)}
                disabled={renameSaving}
              />
              Dejar que el coach proponga el nombre en su próxima respuesta
            </label>
            {automaticName && (
              <p className="muted">
                Se conservará el nombre actual hasta que vuelvas a conversar.
                Esto no inicia una consulta de IA.
              </p>
            )}
            {renameError && <p role="alert">{renameError}</p>}
            <div className="form-actions">
              <Button
                type="submit"
                loading={renameSaving}
                disabled={!renameValue.trim()}
              >
                Guardar nombre
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setRenaming(null)}
                disabled={renameSaving}
              >
                Cancelar
              </Button>
            </div>
          </form>
        </Modal>
      )}
      {packet !== null && (
        <Modal
          title="Contexto de tu próxima revisión"
          wide
          onClose={() => setPacketResult(null)}
        >
          <p className="muted">
            Vista del paquete base. Durante la conversación, el coach puede
            consultar información adicional mediante sus herramientas.
          </p>
          <pre className="json-inspector">
            {JSON.stringify(packet, null, 2)}
          </pre>
        </Modal>
      )}
    </CoachReferences>
  );
}
