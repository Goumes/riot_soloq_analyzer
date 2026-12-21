"use client";
import {
  ProfileSwitcher,
  type ProfileSwitcherHandle,
} from "./profile-switcher";
import { listenOnReturn, type CheckResult } from "@/lib/client/history-return";
import {
  WorkspaceProvider,
  WorkspaceStatus,
  useWorkspaceState,
} from "@/lib/client/workspace";
import { AssetProvider } from "@/lib/client/assets";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  useTransition,
} from "react";
import { useDialogFocus } from "@/lib/client/dialog-focus";
import {
  appHash,
  readAppLocation,
  type MatchOpenOptions,
} from "@/lib/domain/navigation";
import {
  BarChart3,
  CircleHelp,
  Database,
  LayoutDashboard,
  LoaderCircle,
  Menu,
  MessageSquareText,
  RefreshCw,
  Swords,
  Target,
  X,
  Check,
  AlertCircle,
  Sparkles,
} from "lucide-react";
import {
  api,
  ApiError,
  adoptTrainingProfile,
  currentProfileId,
} from "@/lib/client/api";
import { claimHistoryStart } from "@/lib/client/history-start";
import type {
  AppBootstrap,
  RefreshJob,
  RefreshAction,
} from "@/lib/domain/types";
import { Button, Empty, type Section } from "./shared";
import { Dashboard } from "./overview";
import { GoalsView } from "./goals";
import { DataView } from "./data";

const MatchesView = lazy(async () => ({
  default: (await import("./matches")).MatchesView,
}));
const MatchDetailView = lazy(async () => ({
  default: (await import("./matches")).MatchDetailView,
}));
const EvolutionView = lazy(async () => ({
  default: (await import("./evolution")).EvolutionView,
}));
const CoachView = lazy(async () => ({
  default: (await import("./coach")).CoachView,
}));

const navigation = [
  { id: "home" as const, label: "Mi entrenamiento", icon: LayoutDashboard },
  { id: "plan" as const, label: "Plan de mejora", icon: Target },
  { id: "matches" as const, label: "Mis partidas", icon: Swords },
  { id: "evolution" as const, label: "Evolución", icon: BarChart3 },
  { id: "coach" as const, label: "Coach de IA", icon: MessageSquareText },
];
const sectionLabels: Record<Section, string> = {
  home: "Mi entrenamiento",
  plan: "Plan de mejora",
  matches: "Mis partidas",
  evolution: "Evolución",
  coach: "Coach de IA",
  data: "Datos y conexiones",
};
const sectionViews = {
  home: Dashboard,
  plan: GoalsView,
  matches: MatchesView,
  evolution: EvolutionView,
  coach: CoachView,
  data: DataView,
};
// Mount alongside the resolved section so lazy loading cannot swallow focus.
function ReviewFocus({ profileId }: { profileId: string }) {
  useEffect(() => {
    const state = window.history.state;
    if (state?.profileId !== profileId || !state.reviewOrigin) return;
    const origin = document.getElementById(state.reviewOrigin);
    origin?.closest("details")?.setAttribute("open", "");
    const main = document.getElementById("main-content");
    (origin ?? main)?.focus();
    if (origin || !main || !state.reviewOrigin.startsWith("review-moment-"))
      return;
    // Moments are fetched separately. Stop waiting if the player moves focus.
    const observer = new MutationObserver(() => {
      const moment = document.getElementById(state.reviewOrigin);
      if (document.activeElement !== main || moment) {
        observer.disconnect();
        if (document.activeElement === main) moment?.focus();
      }
    });
    observer.observe(main, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [profileId]);
  return null;
}

function HistoryReturnListener({
  check,
  notice,
  controllerRef,
}: {
  check: (isActive: () => boolean) => Promise<CheckResult>;
  notice: (message: string) => void;
  controllerRef: React.RefObject<ReturnType<typeof listenOnReturn> | null>;
}) {
  const [enabled] = useWorkspaceState("matches.onReturn", false);
  const run = useEffectEvent(check);
  useEffect(() => {
    if (!enabled) return;
    const listener = listenOnReturn((isActive) => run(isActive), notice);
    controllerRef.current = listener;
    return () => {
      listener.close();
      controllerRef.current = null;
    };
  }, [controllerRef, enabled, notice]);
  return null;
}
export function LabApp() {
  const returnListener = useRef<ReturnType<typeof listenOnReturn> | null>(null);
  const [data, setData] = useState<AppBootstrap | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [section, setSection] = useState<Section>("home");
  const [sectionPending, startSectionTransition] = useTransition();
  const [matchId, setMatchId] = useState<string | null>(null);
  const [matchOptions, setMatchOptions] = useState<MatchOpenOptions>({});
  const [menu, setMenu] = useState(false);
  const sidebar = useRef<HTMLElement>(null);
  const main = useRef<HTMLElement>(null);
  const accountActions = useRef<ProfileSwitcherHandle>(null);
  useDialogFocus(sidebar, () => setMenu(false), menu);
  const restoreLocation = useCallback((profileId = currentProfileId()) => {
    const owner = window.history.state?.profileId;
    if (owner && profileId && owner !== profileId) {
      window.history.replaceState(
        null,
        "",
        appHash(readAppLocation(window.location.hash).section),
      );
    }
    const location = readAppLocation(window.location.hash);
    if (!owner && profileId && location.matchId) {
      window.history.replaceState({ ...window.history.state, profileId }, "");
    }
    setSection(location.section);
    setMatchId(location.matchId);
    setMatchOptions(location.options);
    setMenu(false);
  }, []);
  const openMatch = useCallback(
    (id: string, options: MatchOpenOptions = {}) => {
      const location = readAppLocation(window.location.hash);
      const profileId = currentProfileId();
      const origin = document.activeElement?.id;
      if (!location.matchId) {
        window.history.replaceState(
          {
            profileId,
            reviewOrigin: origin?.startsWith("review-") ? origin : undefined,
          },
          "",
        );
      }
      window.history.pushState(
        { soloqMatch: true, profileId },
        "",
        appHash(location.section, id, options),
      );
      setMatchOptions(options);
      setMatchId(id);
    },
    [],
  );
  const closeMatch = useCallback(() => {
    if (window.history.state?.soloqMatch) window.history.back();
    else {
      window.history.replaceState(
        null,
        "",
        appHash(readAppLocation(window.location.hash).section),
      );
      setMatchId(null);
      main.current?.focus();
    }
  }, []);
  const [toast, setToast] = useState<{ text: string; error: boolean } | null>(
    null,
  );
  const [job, setJob] = useState<RefreshJob | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshRetryUntil, setRefreshRetryUntil] = useState(0);
  const mounted = useRef(true);
  const bootstrapRequest = useRef<AbortController | null>(null);
  const refreshLock = useRef(false);

  const notify = useCallback(
    (text: string, error = false) => setToast({ text, error }),
    [],
  );
  const reload = useCallback(async () => {
    bootstrapRequest.current?.abort();
    const request = new AbortController();
    bootstrapRequest.current = request;
    const requestedProfile = currentProfileId();
    const options = { signal: request.signal };
    const isCurrent = () =>
      !request.signal.aborted &&
      mounted.current &&
      currentProfileId() === requestedProfile;
    try {
      let next: AppBootstrap;
      try {
        next = await api<AppBootstrap>(
          "/api/bootstrap",
          options,
          requestedProfile,
        );
      } catch (cause) {
        if (!isCurrent()) return;
        if (
          !(cause instanceof ApiError) ||
          cause.status !== 404 ||
          !requestedProfile
        )
          throw cause;
        next = await api<AppBootstrap>("/api/bootstrap", options, null);
      }
      if (!isCurrent()) return;
      if (
        readAppLocation(window.location.hash).matchId &&
        window.history.state?.profileId !== next.active_profile_id
      )
        restoreLocation(next.active_profile_id);
      adoptTrainingProfile(next.active_profile_id);
      setData(next);
      setError("");
    } catch (cause) {
      if (isCurrent()) throw cause;
    }
  }, [restoreLocation]);
  const navigate = useCallback(
    (next: Section) => {
      startSectionTransition(() => setSection(next));
      setMenu(false);
      setMatchId(null);
      if (window.location.hash !== appHash(next))
        window.history.pushState(null, "", appHash(next));
      window.scrollTo({
        top: 0,
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
      requestAnimationFrame(() => main.current?.focus());
    },
    [startSectionTransition],
  );
  useEffect(() => {
    mounted.current = true;
    let current = true;
    if (readAppLocation(window.location.hash).section === "home") {
      // Start loading the history module while the dashboard fetches its data.
      void import("./matches").catch(() => undefined);
    }
    // Restore the external URL before loading; a late response must not close a menu just opened by the player.
    Promise.resolve()
      .then(() => restoreLocation())
      .then(reload)
      .catch((e) => {
        if (current) setError(e.message);
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
      mounted.current = false;
      bootstrapRequest.current?.abort();
    };
  }, [reload, restoreLocation]);
  useEffect(() => {
    const restore = () => restoreLocation();
    window.addEventListener("hashchange", restore);
    window.addEventListener("popstate", restore);
    return () => {
      window.removeEventListener("hashchange", restore);
      window.removeEventListener("popstate", restore);
    };
  }, [restoreLocation]);
  useEffect(() => {
    if (!toast || toast.error) return;
    const t = setTimeout(() => setToast(null), 5500);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    if (!refreshRetryUntil) return;
    const timeout = setTimeout(
      () => setRefreshRetryUntil(0),
      Math.min(2_147_483_647, Math.max(0, refreshRetryUntil - Date.now())),
    );
    return () => clearTimeout(timeout);
  }, [refreshRetryUntil]);
  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) setMenu(false);
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, []);
  const processJob = useCallback(
    async (
      initial: RefreshJob,
      profileId: string,
      isActive?: () => boolean,
    ) => {
      if (refreshLock.current) return;
      const isCurrent = () =>
        mounted.current && currentProfileId() === profileId;
      if (!isCurrent()) return;
      refreshLock.current = true;
      setRefreshing(true);
      let current = initial;
      try {
        setJob(current);

        while (
          isCurrent() &&
          ["pending", "processing"].includes(current.status)
        ) {
          // A paused detail batch stays resumable without repeating discovery.
          if (isActive && current.retry_after_seconds != null) {
            setRefreshRetryUntil(
              Date.now() + current.retry_after_seconds * 1000,
            );
            notify(
              "Descarga en pausa. Usa Continuar para reanudarla cuando termine la espera.",
            );
            break;
          }
          if (isActive && !isActive()) break;
          await new Promise((r) =>
            setTimeout(
              r,
              Math.min(
                2_147_483_647,
                Math.max(1, current.retry_after_seconds || 0) * 1000,
              ),
            ),
          );
          if (!isCurrent() || (isActive && !isActive())) break;
          current = await api<RefreshJob>(
            `/api/refresh/${current.id}/step`,
            { method: "POST", body: "{}" },
            profileId,
          );
          if (!isCurrent()) break;
          setJob(current);
        }
        if (isCurrent()) {
          await reload();
          if (!isCurrent()) return;
          if (
            current.message &&
            current.status === "completed" &&
            !current.total &&
            !current.coverage?.exhausted
          )
            notify(current.message);
          else if (
            current.status === "completed" &&
            (!["open", "signal"].includes(current.action ?? "") ||
              current.total)
          )
            notify(
              `${current.added === 1 ? "1 partida nueva" : current.added + " partidas nuevas"}.${current.errors.length ? ` ${current.errors.length} fichas o cronologías requieren otro intento.` : " Lote completado."}`,
            );
          else if (current.status === "failed")
            notify(
              current.message ||
                current.errors[0]?.message ||
                "No se pudo actualizar el historial.",
              true,
            );
        }
        return current;
      } catch (e) {
        if (isCurrent()) await reload().catch(() => {});
        if (isCurrent()) notify((e as Error).message, true);
      } finally {
        refreshLock.current = false;
        if (isCurrent()) setRefreshing(false);
      }
    },
    [notify, reload],
  );
  const refresh = useCallback(
    async (
      action: RefreshAction = "update",
      isActive?: () => boolean,
    ): Promise<CheckResult> => {
      if (refreshRetryUntil > Date.now())
        return { pause: Math.ceil((refreshRetryUntil - Date.now()) / 1000) };
      if (
        refreshLock.current ||
        refreshing ||
        !data?.player ||
        currentProfileId() !== data.active_profile_id
      )
        return "busy";
      if (!data?.settings.riot_key_configured) {
        navigate("data");
        notify(
          "La conexión con Riot aún no está configurada para actualizar las partidas.",
        );
        return "failed";
      }
      refreshLock.current = true;
      setJob(null);
      setRefreshing(true);
      const profileId = data.active_profile_id;
      try {
        const next = await api<RefreshJob>(
          "/api/refresh",
          { method: "POST", body: JSON.stringify({ action }) },
          profileId,
        );
        refreshLock.current = false;
        const completed = await processJob(next, profileId, isActive);
        if (completed?.status !== "completed") return "failed";
        if (action === "update") returnListener.current?.manualSuccess();
        if (completed.added) return "new";
        return completed.total ? "failed" : "empty";
      } catch (e) {
        refreshLock.current = false;
        if (!mounted.current || currentProfileId() !== profileId)
          return "failed";
        if (e instanceof ApiError && e.status === 429 && e.retryAfterSeconds) {
          setRefreshRetryUntil(Date.now() + e.retryAfterSeconds * 1000);
          notify(
            `${e.message} Podrás reintentar en ${e.retryAfterSeconds} s.`,
            true,
          );
        } else notify((e as Error).message, true);
        setRefreshing(false);
        return e instanceof ApiError && e.status === 429
          ? { pause: e.retryAfterSeconds ?? 60 }
          : "failed";
      }
    },
    [data, navigate, notify, processJob, refreshRetryUntil, refreshing],
  );
  useEffect(() => {
    if (!data) return;
    const action = claimHistoryStart(data.active_profile_id);
    if (action && data.player && data.settings.riot_key_configured)
      void Promise.resolve().then(() => {
        if (mounted.current && currentProfileId() === data.active_profile_id)
          return refresh(action);
      });
  }, [data, refresh]);
  const SectionView = sectionViews[section];
  return (
    <WorkspaceProvider
      key={`${data?.active_profile_id || "loading"}`}
      profileId={data?.active_profile_id || "default"}
      initial={data?.workspace}
    >
      {data?.player && data.settings.riot_key_configured && (
        <HistoryReturnListener
          check={(isActive) => refresh("signal", isActive)}
          notice={notify}
          controllerRef={returnListener}
        />
      )}
      <AssetProvider patch={data?.matches[0]?.patch}>
        <div className="app-shell">
          <a
            className="skip-link"
            href="#main-content"
            onClick={(event) => {
              event.preventDefault();
              main.current?.focus();
            }}
          >
            Saltar al contenido
          </a>
          <aside
            id="main-navigation"
            ref={sidebar}
            tabIndex={-1}
            className={`sidebar ${menu ? "open" : ""}`}
            role={menu ? "dialog" : undefined}
            aria-modal={menu ? true : undefined}
            aria-label={menu ? "Menú de navegación" : undefined}
          >
            {menu && (
              <button
                className="icon-btn mobile-menu-close"
                onClick={() => setMenu(false)}
                aria-label="Cerrar menú"
              >
                <X size={20} />
              </button>
            )}
            <a
              href="#home"
              className="brand"
              onClick={(e) => {
                e.preventDefault();
                navigate("home");
              }}
            >
              <div className="brand-mark">
                <Swords size={23} />
              </div>
              <span>
                SOLOQ<span className="brand-slash">/</span>
                <b>LAB</b>
                <small>EL PROGRESO SE ENTRENA</small>
              </span>
            </a>
            <div className="workspace-label">TU ESPACIO DE MEJORA</div>
            <nav aria-label="Navegación principal">
              {navigation.map((item) => (
                <button
                  key={item.id}
                  className={`nav-link ${section === item.id ? "active" : ""}`}
                  onClick={() => navigate(item.id)}
                  aria-current={section === item.id ? "page" : undefined}
                >
                  <item.icon size={18} />
                  <span>{item.label}</span>
                  {section === item.id && <span className="nav-dot" />}
                </button>
              ))}
            </nav>
            <div className="sidebar-bottom">
              <div className="sidebar-intent">
                <Sparkles size={18} />
                <strong>Cada partida, un paso.</strong>
                <p>
                  Construye hábitos.
                  <br />
                  El rango vendrá después.
                </p>
              </div>
              <button
                className={`nav-link ${section === "data" ? "active" : ""}`}
                onClick={() => navigate("data")}
              >
                <Database size={18} />
                <span>Datos y conexiones</span>
              </button>
              {data && !loading && (
                <ProfileSwitcher
                  data={data}
                  actionRef={accountActions}
                  onConfigureRiot={() => navigate("data")}
                />
              )}
            </div>
          </aside>
          {menu && (
            <button
              className="sidebar-overlay"
              aria-label="Cerrar menú de navegación"
              tabIndex={-1}
              onClick={() => setMenu(false)}
            />
          )}
          <div className="main-wrap">
            <header className="topbar">
              <div className="breadcrumb">
                <button
                  className="icon-btn mobile-menu"
                  aria-label="Abrir menú"
                  aria-controls="main-navigation"
                  aria-expanded={menu}
                  onClick={() => setMenu(true)}
                >
                  <Menu size={20} />
                </button>
                <span>Mi espacio</span>
                <span className="breadcrumb-divider">/</span>
                <strong>{sectionLabels[section]}</strong>
                {data?.player && (
                  <span className="breadcrumb-account">
                    {data.player.riot_id}
                  </span>
                )}
              </div>
              <div className="topbar-right">
                {data && <WorkspaceStatus />}
                <button
                  className="refresh-button"
                  onClick={() => refresh()}
                  disabled={
                    refreshing ||
                    !!refreshRetryUntil ||
                    loading ||
                    !data?.player
                  }
                >
                  <RefreshCw size={14} className={refreshing ? "spin" : ""} />
                  <span>
                    {refreshRetryUntil ||
                    (refreshing && job?.retry_after_seconds)
                      ? "Esperando a Riot"
                      : refreshing
                        ? job?.total
                          ? `Actualizando ${job.processed}/${job.total}`
                          : "Buscando partidas…"
                        : "Refrescar partidas"}
                  </span>
                </button>
                <button
                  className="help-button"
                  onClick={() => {
                    navigate("data");
                  }}
                  aria-label="Ayuda y configuración"
                >
                  <CircleHelp size={18} />
                </button>
              </div>
            </header>
            <main
              ref={main}
              id="main-content"
              className="main-content"
              tabIndex={-1}
              aria-busy={loading || sectionPending}
            >
              {loading ? (
                <div className="loading-screen">
                  <LoaderCircle size={28} className="spin" />
                  <h2>Preparando tu espacio de entrenamiento</h2>
                  <p>Recuperando partidas, objetivos y revisiones.</p>
                </div>
              ) : error ? (
                <Empty
                  icon={<AlertCircle />}
                  title="No pudimos cargar tus datos"
                  description={error}
                  action={
                    <Button
                      onClick={() => {
                        setLoading(true);
                        reload()
                          .catch((e) => setError(e.message))
                          .finally(() => setLoading(false));
                      }}
                    >
                      Volver a intentar
                    </Button>
                  }
                />
              ) : (
                data && (
                  <Suspense
                    fallback={
                      <div className="loading-screen" role="status">
                        <LoaderCircle size={28} className="spin" />
                        <p>Abriendo {sectionLabels[section]}…</p>
                      </div>
                    }
                  >
                    {!matchId && (
                      <ReviewFocus
                        key={section}
                        profileId={data.active_profile_id}
                      />
                    )}
                    <SectionView
                      data={data}
                      reload={reload}
                      notify={notify}
                      navigate={navigate}
                      openMatch={openMatch}
                      addAccount={() => accountActions.current?.create()}
                      refreshHistory={() => refresh()}
                      historyAction={refresh}
                      historyJob={
                        job?.profile_id === data.active_profile_id ? job : null
                      }
                      historyLoading={refreshing || !!refreshRetryUntil}
                    />
                  </Suspense>
                )
              )}
            </main>
            <footer className="app-footer">
              <span>
                SOLOQ / LAB <i>·</i> Tu progreso, con contexto.
              </span>
              <span>
                Datos de Riot Games <i>·</i> Entrena con intención
              </span>
            </footer>
          </div>
          {toast && (
            <div
              className={`toast ${toast.error ? "error" : ""}`}
              role={toast.error ? "alert" : "status"}
            >
              {toast.error ? <AlertCircle size={18} /> : <Check size={18} />}
              <span>{toast.text}</span>
              <button onClick={() => setToast(null)} aria-label="Cerrar aviso">
                <X size={15} />
              </button>
            </div>
          )}
          {matchId && data && (
            <Suspense
              fallback={
                <div className="detail-overlay" role="status">
                  <div className="loading-screen">
                    <LoaderCircle size={28} className="spin" />
                    <p>Abriendo el detalle de la partida…</p>
                  </div>
                </div>
              }
            >
              <MatchDetailView
                key={`${matchId}:${matchOptions.tab || "summary"}:${matchOptions.goalId || ""}:${matchOptions.review || ""}`}
                data={data}
                reload={reload}
                notify={notify}
                navigate={navigate}
                openMatch={openMatch}
                matchId={matchId}
                initial={matchOptions}
                onClose={closeMatch}
                onOpenGoal={(id) => {
                  window.history.replaceState(
                    {
                      profileId: data.active_profile_id,
                      reviewOrigin: `review-goal-${id}`,
                    },
                    "",
                    appHash("plan"),
                  );
                  setSection("plan");
                  setMatchId(null);
                }}
              />
            </Suspense>
          )}
        </div>
      </AssetProvider>
    </WorkspaceProvider>
  );
}
