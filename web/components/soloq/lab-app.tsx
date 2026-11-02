"use client";
import {
  ProfileSwitcher,
  type ProfileSwitcherHandle,
} from "./profile-switcher";
import { WorkspaceProvider, WorkspaceStatus } from "@/lib/client/workspace";
import { AssetProvider } from "@/lib/client/assets";
import { useCallback, useEffect, useRef, useState } from "react";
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
  clearTrainingProfile,
} from "@/lib/client/api";
import type { AppBootstrap, RefreshJob } from "@/lib/domain/types";
import { Button, Empty, type Section } from "./shared";
import { Dashboard } from "./overview";
import { GoalsView } from "./goals";
import { MatchesView, MatchDetailView } from "./matches";
import { EvolutionView } from "./evolution";
import { CoachView } from "./coach";
import { DataView } from "./data";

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
export function LabApp() {
  const [data, setData] = useState<AppBootstrap | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [section, setSection] = useState<Section>("home");
  const [matchId, setMatchId] = useState<string | null>(null);
  const [matchOptions, setMatchOptions] = useState<MatchOpenOptions>({});
  const [menu, setMenu] = useState(false);
  const sidebar = useRef<HTMLElement>(null);
  const main = useRef<HTMLElement>(null);
  const accountActions = useRef<ProfileSwitcherHandle>(null);
  useDialogFocus(sidebar, () => setMenu(false), menu);
  const restoreLocation = useCallback(() => {
    const location = readAppLocation(window.location.hash);
    setSection(location.section);
    setMatchId(location.matchId);
    setMatchOptions(location.options);
    setMenu(false);
  }, []);
  const openMatch = useCallback(
    (id: string, options: MatchOpenOptions = {}) => {
      const location = readAppLocation(window.location.hash);
      window.history.pushState(
        { soloqMatch: true },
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
    }
  }, []);
  const [toast, setToast] = useState<{ text: string; error: boolean } | null>(
    null,
  );
  const [job, setJob] = useState<RefreshJob | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const mounted = useRef(true);
  const refreshLock = useRef(false);
  const jobRef = useRef<RefreshJob | null>(null);
  const notify = useCallback(
    (text: string, error = false) => setToast({ text, error }),
    [],
  );
  const reload = useCallback(async () => {
    let next: AppBootstrap;
    try {
      next = await api<AppBootstrap>("/api/bootstrap");
    } catch (cause) {
      if (!(cause instanceof ApiError) || cause.status !== 404) throw cause;
      clearTrainingProfile();
      next = await api<AppBootstrap>("/api/bootstrap");
    }
    adoptTrainingProfile(next.active_profile_id);
    if (mounted.current) {
      setData(next);
      setError("");
    }
    return;
  }, []);
  const navigate = useCallback((next: Section) => {
    setSection(next);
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
  }, []);
  useEffect(() => {
    mounted.current = true;
    // Restore the external URL before loading; a late response must not close a menu just opened by the player.
    Promise.resolve()
      .then(restoreLocation)
      .then(reload)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
    return () => {
      mounted.current = false;
    };
  }, [reload, restoreLocation]);
  useEffect(() => {
    window.addEventListener("hashchange", restoreLocation);
    window.addEventListener("popstate", restoreLocation);
    return () => {
      window.removeEventListener("hashchange", restoreLocation);
      window.removeEventListener("popstate", restoreLocation);
    };
  }, [restoreLocation]);
  useEffect(() => {
    if (!toast || toast.error) return;
    const t = setTimeout(() => setToast(null), 5500);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) setMenu(false);
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, []);
  const processJob = useCallback(
    async (initial: RefreshJob) => {
      if (refreshLock.current) return;
      refreshLock.current = true;
      setRefreshing(true);
      let current = initial;
      try {
        setJob(current);
        jobRef.current = current;
        while (
          mounted.current &&
          ["pending", "processing"].includes(current.status)
        ) {
          await new Promise((r) =>
            setTimeout(r, Math.max(1, current.retry_after_seconds || 0) * 1000),
          );
          if (!mounted.current) break;
          current = await api<RefreshJob>(`/api/refresh/${current.id}/step`, {
            method: "POST",
            body: "{}",
          });
          setJob(current);
          jobRef.current = current;
        }
        if (mounted.current) {
          await reload();
          if (current.status === "completed")
            notify(
              `${current.added} partidas nuevas. Tu historial está actualizado.`,
            );
          else if (current.status === "failed")
            notify(
              current.message ||
                current.errors[0]?.message ||
                "No se pudo actualizar el historial.",
              true,
            );
        }
      } catch (e) {
        notify((e as Error).message, true);
      } finally {
        refreshLock.current = false;
        if (mounted.current) setRefreshing(false);
      }
    },
    [notify, reload],
  );
  useEffect(() => {
    if (data?.active_refresh && !jobRef.current)
      void processJob(data.active_refresh);
  }, [data?.active_refresh, processJob]);
  async function refresh() {
    if (refreshLock.current || refreshing) return;
    if (!data?.settings.riot_key_configured) {
      navigate("data");
      notify(
        "Configura RIOT_API_KEY en el servidor para actualizar las partidas.",
      );
      return;
    }
    setRefreshing(true);
    try {
      const next = await api<RefreshJob>("/api/refresh", {
        method: "POST",
        body: "{}",
      });
      await processJob(next);
    } catch (e) {
      notify((e as Error).message, true);
      setRefreshing(false);
    }
  }
  const SectionView = sectionViews[section];
  return (
    <WorkspaceProvider
      key={`${data?.active_profile_id || "loading"}`}
      profileId={data?.active_profile_id || "default"}
      initial={data?.workspace}
    >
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
                <ProfileSwitcher data={data} actionRef={accountActions} />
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
              </div>
              <div className="topbar-right">
                {data && <WorkspaceStatus />}
                <button
                  className="refresh-button"
                  onClick={refresh}
                  disabled={refreshing || loading || !data?.player}
                >
                  <RefreshCw size={14} className={refreshing ? "spin" : ""} />
                  <span>
                    {refreshing
                      ? `Actualizando ${job?.processed || 0}/${job?.total || "…"}`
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
              aria-busy={loading}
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
                  <SectionView
                    data={data}
                    reload={reload}
                    notify={notify}
                    navigate={navigate}
                    openMatch={openMatch}
                    addAccount={() => accountActions.current?.create()}
                  />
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
            <MatchDetailView
              key={`${matchId}:${matchOptions.tab || "summary"}:${matchOptions.goalId || ""}`}
              data={data}
              reload={reload}
              notify={notify}
              navigate={navigate}
              openMatch={openMatch}
              matchId={matchId}
              initial={matchOptions}
              onClose={closeMatch}
            />
          )}
        </div>
      </AssetProvider>
    </WorkspaceProvider>
  );
}
