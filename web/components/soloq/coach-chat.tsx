"use client";
import { useWorkspaceHas, useWorkspaceState } from "@/lib/client/workspace";
import { useDesktopApplication } from "@/lib/client/desktop";
import { trainingRole } from "@/lib/domain/profiles";
import { activeTrainingGoals } from "@/lib/domain/evolution";
import { availableSelection } from "@/lib/domain/selection";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  Check,
  ChevronDown,
  ClipboardList,
  Copy,
  ExternalLink,
  Eye,
  Link2,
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
import { api } from "@/lib/client/api";
import {
  officialLoginUrl,
  sendCoachMessage,
  type CoachConnection,
  type CoachLogin,
} from "@/lib/client/coach";
import type { ChatMessage, ChatProposal, ChatThread } from "@/lib/domain/chat";
import { mergeChatThread } from "@/lib/domain/chat";
import { CoachUsageMeter } from "./coach-usage";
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
      proposal.status === "applied" && proposal.run_id === last?.run_id,
  )
    ? detail.thread.goal_ids
    : null;
}
const QUICK_QUESTIONS = [
  {
    title: "Revisa mi último bloque",
    text: "Revisa estas partidas respecto a mis objetivos activos. Contrasta los avances con la revisión anterior y propón un ejercicio concreto para el siguiente bloque.",
  },
  {
    title: "Encuentra una prioridad",
    text: "Mira mis partidas y dime una cosa que me esté saliendo bien y otra que debería practicar. Si te falta información, dímelo.",
  },
  {
    title: "Prepara mi próxima sesión",
    text: "Prepara y guarda mi plan para las próximas partidas. Consulta qué estoy entrenando y elige uno o dos ejercicios: cuándo probarlos, qué hacer y qué revisar después. Conserva los objetivos que todavía encajen.",
  },
];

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

export function CoachChat({
  data,
  reload,
  notify,
  openMatch,
  navigate,
}: ViewProps) {
  const desktop = useDesktopApplication();
  const [rememberedThread, setRememberedThread] = useWorkspaceState(
    "coach.selectedThread",
    "",
  );
  const initialRememberedThread = useRef(rememberedThread);
  const hasSelection = useWorkspaceHas("coach.matchIds");
  const initialHasSelection = useRef(hasSelection);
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
  const [draft, setDraft] = useWorkspaceState("coach.chatDraft", "");
  const [error, setError] = useState("");
  const [tool, setTool] = useState("");
  const [storedMatches, setSelectedMatches] = useWorkspaceState(
    "coach.matchIds",
    matches.slice(0, 5).map((match) => match.match_id),
  );
  const [storedGoals, setSelectedGoals] = useWorkspaceState(
    "coach.goalIds",
    goals.map((goal) => goal.id),
  );
  const selectedMatches = availableSelection(
    storedMatches,
    matches.map((match) => match.match_id),
    matches.slice(0, 5).map((match) => match.match_id),
  );
  const selectedGoals = availableSelection(
    storedGoals,
    goals.map((goal) => goal.id),
  );
  const [contextOpen, setContextOpen] = useState(false);
  const [packet, setPacket] = useState<unknown>(null);
  const [packetLoading, setPacketLoading] = useState(false);
  const [applying, setApplying] = useState<string | null>(null);
  const [atBottom, setAtBottom] = useState(true);
  const [usageRevision, setUsageRevision] = useState(0);
  const [renaming, setRenaming] = useState<ChatThread | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [renameError, setRenameError] = useState("");
  const [renameSaving, setRenameSaving] = useState(false);
  const [automaticName, setAutomaticName] = useState(false);
  const scroll = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const controller = useRef<AbortController | null>(null);
  const loadGeneration = useRef(0);
  const statusRequest = useRef<Promise<CoachConnection | null> | null>(null);
  const nearBottom = useRef(true);

  const remember = useCallback(
    (id: string | null) => setRememberedThread(id || ""),
    [setRememberedThread],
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
      remember(next.id);
    },
    [remember, setThread, setThreads],
  );

  const loadThread = useCallback(
    async (id: string, selectContext = true) => {
      const generation = ++loadGeneration.current;
      setLoading(true);
      setError("");
      try {
        const detail = await api<ThreadDetail>(
          `/api/coach/threads/${encodeURIComponent(id)}`,
        );
        if (generation !== loadGeneration.current) return;
        updateThread(detail.thread);
        setMessages(detail.messages);
        setProposals(detail.proposals ?? []);
        if (selectContext) {
          setSelectedMatches(detail.thread.match_ids);
          setSelectedGoals(detail.thread.goal_ids);
        }
        nearBottom.current = true;
        setAtBottom(true);
      } catch (cause) {
        if (generation === loadGeneration.current) setError(errorText(cause));
      } finally {
        if (generation === loadGeneration.current) setLoading(false);
      }
    },
    [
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
        const next = await api<CoachConnection>("/api/coach/status");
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
  }, [setStatusLoading, setStatus, setStatusError]);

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
    let disposed = false;
    const generation = loadGeneration;
    const initialCheck = setTimeout(() => void checkStatus(), 0);
    void api<ChatThread[]>("/api/coach/threads")
      .then(async (list) => {
        if (disposed) return;
        setThreads(list);
        const remembered = initialRememberedThread.current;
        const selected = list.find((item) => item.id === remembered) ?? list[0];
        if (selected)
          await loadThread(selected.id, !initialHasSelection.current);
        else setLoading(false);
      })
      .catch((cause) => {
        if (!disposed) {
          setError(errorText(cause));
          setLoading(false);
        }
      });
    return () => {
      disposed = true;
      clearTimeout(initialCheck);
      generation.current++;
      controller.current?.abort();
    };
  }, [checkStatus, loadThread]);

  useEffect(() => {
    if (!loginPending) return;
    let disposed = false;
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout>;
    const deadline = Date.now() + 8 * 60_000;
    async function poll() {
      try {
        const next = await api<CoachConnection>("/api/coach/status");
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
          notify("ChatGPT conectado. Tu coach está listo.");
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
  }, [loginPending, notify]);

  // A running response survives navigation or a dropped browser connection.
  useEffect(() => {
    if (!thread?.active_run_id || sending) return;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    const id = thread.id;
    async function poll() {
      try {
        const detail = await api<ThreadDetail>(
          `/api/coach/threads/${encodeURIComponent(id)}`,
        );
        if (disposed) return;
        updateThread(detail.thread);
        setMessages(detail.messages);
        setProposals(detail.proposals ?? []);
        if (!detail.thread.active_run_id) {
          setTool("");
          setUsageRevision((value) => value + 1);
          const saved = savedPlanSelection(detail);
          if (saved) setSelectedGoals(saved);
          void reload();
          return;
        }
      } catch (cause) {
        if (!disposed) setError(errorText(cause));
      }
      if (!disposed) timer = setTimeout(poll, 3000);
    }
    timer = setTimeout(poll, 1500);
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  }, [
    thread?.id,
    thread?.active_run_id,
    sending,
    updateThread,
    reload,
    setSelectedGoals,
  ]);

  useEffect(() => {
    if (nearBottom.current && scroll.current)
      scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [messages, loading, tool]);

  async function connect(method: "browser" | "device" = "browser") {
    setLoginLoading(true);
    setStatusError("");
    try {
      if (!status?.connected && desktop) await desktop.recoverCoach();
      const start = (selected: "browser" | "device") =>
        api<CoachLogin>("/api/coach/auth/login", {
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
        if (desktop) await desktop.openCoachLogin(url);
        else window.open(url, "_blank", "noopener,noreferrer");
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
      if (desktop) await desktop.recoverCoach();
      else await api("/api/coach/recover", { method: "POST", body: "{}" });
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
      await api("/api/coach/auth/logout", { method: "POST", body: "{}" });
      await checkStatus();
    } catch (error) {
      setStatusError(errorText(error));
    } finally {
      setStatusLoading(false);
    }
  }

  async function cancelLogin() {
    try {
      await api("/api/coach/auth/cancel", { method: "POST", body: "{}" });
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

  function newConversation() {
    loadGeneration.current++;
    setThread(null);
    setMessages([]);
    setProposals([]);
    setError("");
    setTool("");
    setLoading(false);
    remember(null);
    setSelectedMatches(matches.slice(0, 5).map((match) => match.match_id));
    setSelectedGoals(goals.map((goal) => goal.id));
    nearBottom.current = true;
    composer.current?.focus();
  }

  async function send(event?: React.FormEvent) {
    event?.preventDefault();
    const content = draft.trim();
    if (!content || busy || loading || !ready) return;
    setSending(true);
    setError("");
    setTool("");
    nearBottom.current = true;
    setAtBottom(true);
    const requestId = crypto.randomUUID();
    const assistantId = `pending-${requestId}`;
    let activeThread = thread;
    let serverAccepted = false;
    const now = new Date().toISOString();
    const abort = new AbortController();
    controller.current = abort;
    try {
      if (!activeThread) {
        activeThread = await api<ChatThread>("/api/coach/threads", {
          method: "POST",
          body: JSON.stringify({
            match_ids: selectedMatches,
            goal_ids: selectedGoals,
          }),
        });
        updateThread(activeThread);
      }
      const threadId = activeThread.id;
      setDraft("");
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
        },
        (streamEvent) => {
          if (streamEvent.type === "start") {
            serverAccepted = true;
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
            updateThread(streamEvent.thread);
            setMessages((previous) =>
              previous.map((item) =>
                item.id === assistantId ? streamEvent.message : item,
              ),
            );
          } else if (streamEvent.type === "error") {
            setError(streamEvent.message);
            setMessages((previous) =>
              previous.map((item) =>
                item.id === assistantId ? { ...item, status: "failed" } : item,
              ),
            );
          }
        },
        abort.signal,
      );
      // Read the persisted messages/proposals, including the real user message id.
      const detail = await api<ThreadDetail>(
        `/api/coach/threads/${encodeURIComponent(threadId)}`,
      );
      updateThread(detail.thread);
      setMessages(detail.messages);
      setProposals(detail.proposals ?? []);
      const saved = savedPlanSelection(detail);
      if (saved) setSelectedGoals(saved);
      void reload();
    } catch (cause) {
      if (cause instanceof Error && cause.name === "AbortError") return;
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
          const detail = await api<ThreadDetail>(
            `/api/coach/threads/${encodeURIComponent(activeThread.id)}`,
          );
          updateThread(detail.thread);
          if (detail.messages.length) {
            setMessages(detail.messages);
            setProposals(detail.proposals ?? []);
          }
        } catch {
          /* Keep the visible text and draft if the network is unavailable. */
        }
      }
      void checkStatus();
    } finally {
      setSending(false);
      if (serverAccepted) setUsageRevision((value) => value + 1);
      setTool("");
      if (controller.current === abort) controller.current = null;
    }
  }

  async function cancel() {
    if (!thread) return;
    setCancelling(true);
    try {
      await api(`/api/coach/threads/${encodeURIComponent(thread.id)}/cancel`, {
        method: "POST",
        body: "{}",
      });
      controller.current?.abort();
      await loadThread(thread.id, false);
      setUsageRevision((value) => value + 1);
      notify("Respuesta detenida. Lo escrito queda guardado.");
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setCancelling(false);
    }
  }

  async function inspectContext() {
    setPacketLoading(true);
    try {
      setPacket(
        await api("/api/coach/packet", {
          method: "POST",
          body: JSON.stringify({
            match_ids: selectedMatches,
            goal_ids: selectedGoals,
            question: draft || "Revisión de mis objetivos activos",
          }),
        }),
      );
    } catch (cause) {
      notify(errorText(cause), true);
    } finally {
      setPacketLoading(false);
    }
  }

  async function applyProposal(proposal: ChatProposal) {
    setApplying(proposal.id);
    try {
      await api(
        `/api/coach/proposals/${encodeURIComponent(proposal.id)}/apply`,
        { method: "POST", body: "{}" },
      );
      if (thread) {
        const detail = await api<ThreadDetail>(
          `/api/coach/threads/${encodeURIComponent(thread.id)}`,
        );
        setProposals(detail.proposals ?? []);
      }
      await reload();
      notify("Objetivo añadido a tu plan de entrenamiento.");
    } catch (cause) {
      notify(errorText(cause), true);
    } finally {
      setApplying(null);
    }
  }

  const busy = sending || !!thread?.active_run_id;
  const ready =
    !!status?.connected &&
    !!status?.authenticated &&
    !!status?.model_available &&
    !!status?.high_available;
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
          })),
        ...proposals.flatMap((proposal) =>
          [
            proposal.goal.focus,
            proposal.goal.exercise,
            proposal.goal.success_criterion || "",
            proposal.reason || "",
          ].map((text) => ({ text })),
        ),
      ]}
    >
      <Heading
        eyebrow="UNA CONVERSACIÓN QUE AVANZA CONTIGO"
        title="Tu coach, dentro de SoloQ Lab"
        description="Conecta tu cuenta, revisa evidencias y convierte cada conversación en una práctica concreta."
        action={
          <Badge tone="gold">
            <Sparkles size={12} />
            GPT‑6.1 Sol · High
          </Badge>
        }
      />

      <section
        className={`coach-chat-connection ${ready ? "is-ready" : ""}`}
        aria-label="Conexión del coach"
      >
        <div className="coach-chat-connection-icon">
          {ready ? <ShieldCheck size={21} /> : <Link2 size={21} />}
        </div>
        <div className="coach-chat-connection-copy">
          <strong>
            {ready
              ? "Tu cuenta de ChatGPT está conectada"
              : status?.authenticated
                ? "Cuenta conectada · modelo pendiente"
                : status?.connected
                  ? "Conecta tu cuenta de ChatGPT"
                  : "Activa tu conexión con ChatGPT"}
          </strong>
          <p>
            {ready
              ? `Conectado mediante Codex en este equipo. Conversaciones y contexto guardados en SoloQ Lab.${status?.account?.plan_type ? ` Plan ${status.account.plan_type}.` : ""}`
              : status?.message ||
                "La aplicación está preparando la conexión del coach. Tus conversaciones y borradores se conservan."}
          </p>
        </div>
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
            onClick={() => void (status?.connected ? checkStatus() : repair())}
            loading={statusLoading}
            aria-label="Comprobar conexión del coach"
          >
            <RefreshCw size={14} />
            <span>{status?.connected ? "Comprobar" : "Reparar conexión"}</span>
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
        {!status?.connected && !statusLoading && (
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

      <CoachUsageMeter
        authenticated={!!status?.authenticated}
        refreshRevision={usageRevision}
      />

      <div className="coach-chat-layout">
        <aside
          className="coach-chat-history"
          aria-label="Conversaciones de coaching"
        >
          <div className="coach-chat-history-top">
            <span>MI COACHING</span>
            <button
              className="icon-btn"
              type="button"
              aria-label="Nueva conversación"
              onClick={newConversation}
              disabled={busy}
            >
              <Plus size={18} />
            </button>
          </div>
          <div className="coach-chat-thread-list">
            {threads.map((item) => (
              <div className="coach-thread-row" key={item.id}>
                <button
                  type="button"
                  className={thread?.id === item.id ? "selected" : ""}
                  onClick={() => void loadThread(item.id)}
                  disabled={busy || loading}
                  aria-current={thread?.id === item.id ? "true" : undefined}
                >
                  <MessageSquareText size={15} />
                  <span>
                    <strong>{item.title}</strong>
                    <small>
                      {date(item.updated_at)} · {item.match_ids.length} partidas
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
                Tus conversaciones aparecerán aquí. Podrás retomarlas con todo
                su contexto.
              </p>
            )}
          </div>
          <div className="coach-chat-memory-note">
            <ClipboardList size={17} />
            <p>
              El coach consulta tus partidas, objetivos y notas según lo que
              necesites. Puedes retomar decisiones de conversaciones anteriores.
            </p>
          </div>
        </aside>

        <section
          className="coach-chat-main"
          aria-label="Conversación con el coach"
        >
          <div className="coach-chat-main-header">
            <div>
              <span className="coach-chat-status-dot" data-ready={ready} />
              <strong>
                {thread?.title || "Tu próxima mejora empieza aquí"}
              </strong>
            </div>
            <button
              type="button"
              className={`coach-chat-context-toggle ${contextOpen ? "selected" : ""}`}
              onClick={() => setContextOpen(!contextOpen)}
              aria-expanded={contextOpen}
              aria-controls="coach-chat-context"
            >
              <Target size={14} />
              <span>
                {selectedMatches.length} partidas · {selectedGoals.length}{" "}
                objetivos
              </span>
              <ChevronDown size={14} />
            </button>
          </div>

          {contextOpen && (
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
                      disabled={busy}
                      checked={selectedGoals.includes(goal.id)}
                      onChange={() =>
                        setSelectedGoals((previous) =>
                          previous.includes(goal.id)
                            ? previous.filter((id) => id !== goal.id)
                            : [...previous, goal.id],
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
                    disabled={busy}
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
                    disabled={busy}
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
                    disabled={busy}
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
                        busy ||
                        (!selectedMatches.includes(match.match_id) &&
                          selectedMatches.length >= 30)
                      }
                      checked={selectedMatches.includes(match.match_id)}
                      onChange={() =>
                        setSelectedMatches((previous) =>
                          previous.includes(match.match_id)
                            ? previous.filter((id) => id !== match.match_id)
                            : [...previous, match.match_id],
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
            ) : !messages.length ? (
              <div className="coach-chat-welcome">
                <div className="coach-chat-welcome-mark">
                  <Sparkles size={29} />
                </div>
                <span className="eyebrow">ENTRENAR CON INTENCIÓN</span>
                <h2>
                  De entender tus partidas
                  <br />a mejorar tus decisiones.
                </h2>
                <p>
                  Trae una duda o empieza por un bloque de partidas. Tu coach
                  conecta las evidencias con lo que ya estáis trabajando.
                </p>
                <div className="coach-chat-starters">
                  {QUICK_QUESTIONS.map((question) => (
                    <button
                      type="button"
                      key={question.title}
                      onClick={() => {
                        setDraft(question.text);
                        composer.current?.focus();
                      }}
                    >
                      <MessageSquareText size={16} />
                      <span>{question.title}</span>
                      <ArrowRight size={15} />
                    </button>
                  ))}
                </div>
                <div className="coach-chat-welcome-memory">
                  <Target size={13} />
                  {goals.length} objetivos activos<span>·</span>
                  {matches.length} partidas disponibles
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
                        {message.role === "assistant" && (
                          <span>Sol · High</span>
                        )}
                      </div>
                      {message.content ? (
                        <CoachMessageBody
                          text={message.content}
                          playerText={message.role === "user"}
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
                          {message.status === "interrupted"
                            ? "Respuesta interrumpida"
                            : "La respuesta no se completó"}
                        </span>
                      )}
                      {message.content &&
                        message.role === "assistant" &&
                        !["pending", "streaming"].includes(message.status) && (
                          <CopyCoachResponse
                            text={message.content}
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
                      ? "Guardando tu plan…"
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
                        {proposal.status === "applied"
                          ? "Objetivo guardado"
                          : "Una idea para tu plan"}
                      </Badge>
                      <div className="coach-chat-proposal-focus">
                        <CoachMessageBody text={proposal.goal.focus} />
                      </div>
                      <CoachMessageBody text={proposal.goal.exercise} />
                      {proposal.goal.success_criterion && (
                        <div>
                          <strong>Qué revisar: </strong>
                          <CoachMessageBody
                            text={proposal.goal.success_criterion}
                          />
                        </div>
                      )}
                      <p>
                        Lo revisamos después de{" "}
                        {proposal.goal.review_after_games} partidas.
                      </p>
                      {proposal.reason && (
                        <div className="coach-chat-proposal-reason">
                          <CoachMessageBody text={proposal.reason} />
                        </div>
                      )}
                    </div>
                    {proposal.status === "applied" ? (
                      <Badge tone="mint">
                        <Check size={12} />
                        Añadido al plan
                      </Badge>
                    ) : (
                      <Button
                        variant="secondary"
                        loading={applying === proposal.id}
                        disabled={busy}
                        onClick={() => void applyProposal(proposal)}
                      >
                        <Plus size={13} />
                        Añadir objetivo
                      </Button>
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
          {error && (
            <div className="coach-chat-error" role="alert">
              <p>{error}</p>
              {thread && (
                <button
                  type="button"
                  className="text-link"
                  disabled={sending}
                  onClick={() => void loadThread(thread.id, false)}
                >
                  <RefreshCw size={12} />
                  Recuperar conversación
                </button>
              )}
            </div>
          )}
          <form
            className="coach-chat-composer"
            onSubmit={(event) => void send(event)}
          >
            <label className="sr-only" htmlFor="coach-chat-draft">
              Tu mensaje al coach
            </label>
            <textarea
              ref={composer}
              id="coach-chat-draft"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={
                ready
                  ? "Cuéntale a tu coach qué quieres trabajar…"
                  : "Prepara tu pregunta mientras conectas ChatGPT…"
              }
              rows={3}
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
                  type="button"
                >
                  <Square size={12} />
                  Detener
                </Button>
              ) : (
                <Button
                  type="submit"
                  disabled={!draft.trim() || !ready || loading}
                  aria-label="Enviar mensaje al coach"
                >
                  <Send size={14} />
                  Enviar
                </Button>
              )}
            </div>
          </form>
          <div className="coach-chat-footnote">
            Enter para enviar · Mayús + Enter para saltar de línea. Tu coach te
            dirá cuándo necesita más información.
          </div>
        </section>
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
                const saved = await api<ChatThread>(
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
          onClose={() => setPacket(null)}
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
