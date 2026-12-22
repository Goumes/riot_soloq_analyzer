"use client";
import { useFormDraft } from "@/lib/client/form-drafts";
import { useWorkspaceState } from "@/lib/client/workspace";
import { reviewEventEvidence } from "@/lib/domain/event-evidence";
import { trainingRole, roleLabel } from "@/lib/domain/profiles";
import { useEffect, useId, useRef, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronRight,
  Clock3,
  Code2,
  Coins,
  Crosshair,
  Download,
  Flag,
  Info,
  LoaderCircle,
  Play,
  Search,
  Skull,
  Swords,
  Users,
  X,
} from "lucide-react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api, downloadJson } from "@/lib/client/api";
import type {
  Annotation,
  JsonRecord,
  MatchDetail,
  MatchSummary,
  TimelineEvent,
} from "@/lib/domain/types";
import {
  axisStyle,
  Badge,
  Button,
  Champion,
  ChartGradient,
  chartTooltip,
  clock,
  date,
  eligible,
  Empty,
  Field,
  Heading,
  MatchRow,
  number,
  Panel,
  PanelTitle,
  signed,
  Stat,
  type ViewProps,
} from "./shared";
import { MatchLoadout } from "./match-loadout";
import { ReplayPanel } from "./replay";
import {
  gameEventLabel,
  matchReferenceLabel,
} from "@/lib/domain/coach-references";
import { useDialogFocus } from "@/lib/client/dialog-focus";
import {
  appHash,
  readAppLocation,
  type MatchOpenOptions,
} from "@/lib/domain/navigation";

const eventLabels: Record<string, string> = {
  CHAMPION_KILL: "Eliminación",
  ELITE_MONSTER_KILL: "Objetivo neutral",
  BUILDING_KILL: "Estructura destruida",
  ITEM_PURCHASED: "Compra",
  ITEM_SOLD: "Venta",
  WARD_PLACED: "Visión colocada",
  WARD_KILL: "Visión eliminada",
  ITEM_UNDO: "Compra deshecha",
  TURRET_PLATE_DESTROYED: "Placa destruida",
  FAVORABLE_KILL_SEQUENCE: "Secuencia favorable de kills",
  TOWER_BUILDING: "Torre",
  INHIBITOR_BUILDING: "Inhibidor",
  BARON_NASHOR: "Barón",
  DRAGON: "Dragón",
  RIFTHERALD: "Heraldo",
  HORDE: "Larvas",
};
const sequenceLabels: Record<string, string> = {
  no_recorded_death_with_activity: "Sin muerte registrada, con actividad",
  no_recorded_death: "Sin muerte registrada",
  death_after_anchor: "Muerte en la ventana posterior",
  player_death_in_window: "Muerte en la ventana posterior",
  death_after_advantage_event: "Muerte después de conseguir una ventaja",
  context_only: "Jugada para revisar con su contexto",
};
const eventLabel = (event: TimelineEvent, match: MatchSummary) =>
  gameEventLabel(event, match);
const defaultMatchFilters = {
  champion: "all",
  patch: "all",
  result: "all",
  review: "all",
  query: "",
  onlyEligible: true,
} as const;

export function MatchesView({
  data,
  openMatch,
  navigate,
  addAccount,
  refreshHistory,
  historyLoading,
  historyAction,
  historyJob,
}: ViewProps) {
  const [filters, setFilters] = useWorkspaceState(
    "matches.filters",
    defaultMatchFilters,
  );
  const { champion, patch, result, review, query, onlyEligible } = filters;
  const setChampion = (champion: string) =>
    setFilters((old) => ({ ...old, champion }));
  const setPatch = (patch: string) => setFilters((old) => ({ ...old, patch }));
  const setResult = (result: string) =>
    setFilters((old) => ({ ...old, result: result as typeof old.result }));
  const setReview = (review: string) =>
    setFilters((old) => ({ ...old, review: review as typeof old.review }));
  const setQuery = (query: string) => setFilters((old) => ({ ...old, query }));
  const setOnlyEligible = (onlyEligible: boolean) =>
    setFilters((old) => ({ ...old, onlyEligible }));
  const [page, setPage] = useState(1);
  const matches = onlyEligible
    ? eligible(data.matches, trainingRole(data.context))
    : data.matches
        .slice()
        .sort((a, b) => b.game_start_timestamp - a.game_start_timestamp);
  const champions = [...new Set(matches.map((m) => m.champion))].sort();
  const patches = [...new Set(matches.map((m) => m.patch))].sort().reverse();
  const selectedChampion = champions.includes(champion) ? champion : "all";
  const selectedPatch = patches.includes(patch) ? patch : "all";
  const reviewedMatches = new Set(
    data.annotations.map((annotation) => annotation.match_id),
  );
  const filtered = matches.filter(
    (m) =>
      (selectedChampion === "all" || m.champion === selectedChampion) &&
      (selectedPatch === "all" || m.patch === selectedPatch) &&
      (result === "all" || m.win === (result === "win")) &&
      (review === "all" ||
        (review === "reviewed") === reviewedMatches.has(m.match_id)) &&
      (!query ||
        `${m.champion} ${m.match_id} ${m.lane_opponent?.champion || ""}`
          .toLowerCase()
          .includes(query.toLowerCase())),
  );
  const visible = filtered.slice(0, page * 15);
  const [onReturn, setOnReturn] = useWorkspaceState("matches.onReturn", false);
  const coverage = data.history;
  const added =
    historyJob?.added_ids?.filter((id) =>
      data.matches.some((m) => m.match_id === id),
    ) ?? [];
  const historyPanel = data.player && (
    <Panel>
      <p role="status">
        {historyLoading ? "Actualizando historial… " : ""}
        {coverage?.confirmed
          ? "Último lote confirmado el " +
            new Date(coverage.confirmed).toLocaleString("es-ES")
          : "Sin actualización confirmada"}
        .{" "}
        {coverage?.end === "limit"
          ? "Límite de Riot de 1.000 posiciones."
          : coverage?.end === "exhausted"
            ? "Fin del historial disponible en Riot."
            : "Cobertura parcial."}
        {!!coverage?.pending && " Pendientes: " + coverage.pending + "."}
        {!!coverage?.gaps && " Quedan intervalos sin enlazar."}
      </p>
      {!!added.length && (
        <details>
          <summary>
            {added.length === 1
              ? "1 partida incorporada"
              : added.length + " partidas incorporadas"}
          </summary>
          {added.map((id) => (
            <Button variant="secondary" key={id} onClick={() => openMatch(id)}>
              {id}
            </Button>
          ))}
        </details>
      )}
      {historyJob?.errors.length ? <p>{historyJob.errors[0].message}</p> : null}
      {data.settings.riot_key_configured && (
        <>
          {coverage?.pending ||
          coverage?.gaps ||
          (data.active_refresh && data.active_refresh.action !== "repair") ? (
            <Button
              disabled={historyLoading}
              onClick={() => historyAction?.("continue")}
            >
              Continuar
            </Button>
          ) : null}
          {!coverage?.end && !coverage?.gaps && (
            <Button
              variant="secondary"
              disabled={historyLoading}
              onClick={() => historyAction?.("older")}
            >
              Cargar anteriores (hasta 50)
            </Button>
          )}
          {data.matches.some(
            (m) =>
              m.role === trainingRole(data.context) &&
              m.data_quality.eligible_for_coaching &&
              !m.timeline_valid_for_events,
          ) && (
            <Button
              variant="secondary"
              disabled={historyLoading}
              onClick={() => historyAction?.("repair")}
            >
              Recuperar cronologías (hasta 10)
            </Button>
          )}
        </>
      )}
      {data.player && data.settings.riot_key_configured && (
        <label>
          <input
            type="checkbox"
            checked={onReturn}
            onChange={(event) => setOnReturn(event.target.checked)}
          />{" "}
          Actualizar al volver a SoloQ Lab tras un minuto fuera. Se comprueban
          hasta diez partidas recientes de este perfil. La comprobación al abrir
          y la actualización manual son independientes.
        </label>
      )}
    </Panel>
  );
  if (!data.matches.length) {
    const canRefresh =
      data.player && data.settings.riot_key_configured && refreshHistory;
    return (
      <>
        <Heading title="Tus partidas, con contexto" />
        {historyPanel}
        <Panel>
          <Empty
            icon={<Search />}
            title="Aún no hay partidas guardadas"
            description={
              data.player
                ? "Actualiza el historial de tu cuenta o importa tus partidas desde Datos y conexiones."
                : "Añade una cuenta de League of Legends para empezar a reunir tus partidas."
            }
            action={
              <Button
                disabled={!!canRefresh && historyLoading}
                onClick={() => {
                  if (canRefresh) canRefresh();
                  else if (!data.player && addAccount) addAccount();
                  else navigate("data");
                }}
              >
                {canRefresh
                  ? historyLoading
                    ? "Actualizando historial…"
                    : "Actualizar historial"
                  : data.player
                    ? "Abrir Datos y conexiones"
                    : "Añadir cuenta"}
              </Button>
            }
          />
        </Panel>
      </>
    );
  }
  const onlyRoleEmpty = onlyEligible && matches.length === 0;
  return (
    <>
      <Heading
        eyebrow="OBSERVA. COMPRENDE. REPITE."
        title="Tus partidas, con contexto"
        description="Abre una partida para explorar sus momentos y convertirlos en aprendizaje."
        action={
          <Badge tone="mint">{matches.length} partidas disponibles</Badge>
        }
      />
      {historyPanel}
      <Panel className="match-filters">
        <div className="search-input">
          <Search size={17} />
          <input
            aria-label="Buscar partida"
            placeholder="Buscar campeón, rival o ID…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <select
          aria-label="Filtrar campeón"
          value={selectedChampion}
          onChange={(e) => {
            setChampion(e.target.value);
            setPage(1);
          }}
        >
          <option value="all">Todos los campeones</option>
          {champions.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select
          aria-label="Filtrar parche"
          value={selectedPatch}
          onChange={(e) => {
            setPatch(e.target.value);
            setPage(1);
          }}
        >
          <option value="all">Todos los parches</option>
          {patches.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
        <select
          aria-label="Filtrar resultado"
          value={result}
          onChange={(e) => {
            setResult(e.target.value);
            setPage(1);
          }}
        >
          <option value="all">Todos los resultados</option>
          <option value="win">Victorias</option>
          <option value="loss">Derrotas</option>
        </select>
        <select
          aria-label="Filtrar revisión"
          value={review}
          onChange={(e) => {
            setReview(e.target.value);
            setPage(1);
          }}
        >
          <option value="all">Cualquier revisión</option>
          <option value="reviewed">Con notas</option>
          <option value="pending">Por revisar</option>
        </select>
      </Panel>
      <div className="list-summary">
        <span>
          {filtered.length} partidas <i>·</i> Ordenadas de más reciente a más
          antigua
        </span>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={onlyEligible}
            onChange={(e) => {
              setOnlyEligible(e.target.checked);
              setPage(1);
            }}
          />
          Solo partidas de mi entrenamiento (
          {roleLabel(trainingRole(data.context))})
        </label>
      </div>
      <Panel className="history-panel">
        {visible.length ? (
          <>
            <div className="match-table-head">
              <span>RESULTADO</span>
              <span>CAMPEÓN / FECHA</span>
              <span>K / D / A</span>
              <span>ECONOMÍA</span>
              <span>DAÑO</span>
              <span>RIVAL</span>
              <span>REVISIÓN</span>
            </div>
            {visible.map((m) => (
              <MatchRow key={m.match_id} match={m} onOpen={openMatch} />
            ))}
            {filtered.length > visible.length && (
              <div className="load-more">
                <Button
                  variant="secondary"
                  onClick={() => setPage((p) => p + 1)}
                >
                  Mostrar más partidas
                </Button>
              </div>
            )}
          </>
        ) : (
          <Empty
            icon={<Search />}
            title={
              onlyRoleEmpty
                ? "Aún no hay partidas para este entrenamiento"
                : "No hay partidas con estos filtros"
            }
            description={
              onlyRoleEmpty
                ? "Abre todo el historial para ver partidas de otros roles, colas o con datos incompletos."
                : "No hay coincidencias entre las partidas guardadas. Prueba con otros filtros."
            }
            action={
              <Button
                variant="secondary"
                onClick={() => {
                  setFilters({
                    ...defaultMatchFilters,
                    onlyEligible: onlyEligible && !onlyRoleEmpty,
                  });
                  setPage(1);
                }}
              >
                {onlyRoleEmpty ? "Ver todo el historial" : "Limpiar filtros"}
              </Button>
            }
          />
        )}
      </Panel>
      <div className="source-note">
        <Info size={14} />
        Los valores ausentes se muestran como —. Las partidas excluidas
        conservan sus datos y motivos originales.
      </div>
    </>
  );
}

type DetailTab = "summary" | "timeline" | "review" | "replay" | "raw";
export function MatchDetailView(
  props: ViewProps & {
    matchId: string;
    onClose: () => void;
    initial?: MatchOpenOptions;
    onOpenGoal: (id: string) => void;
  },
) {
  const { matchId, onClose, data } = props;
  const profileId = data.active_profile_id;
  const [retry, setRetry] = useState(0);
  const [detail, setDetail] = useState<{
    key: string;
    match?: MatchDetail;
    error?: string;
  } | null>(null);
  const detailKey = JSON.stringify([profileId, matchId, retry]);
  const resolved = detail?.key === detailKey ? detail : null;
  const match = resolved?.match;
  const error = resolved?.error;
  const [tab, setTab] = useState<DetailTab>(props.initial?.tab || "summary");
  const [selectedTime, setSelectedTime] = useState<number | null>(
    props.initial?.time ?? null,
  );
  const selectTab = (next: DetailTab) => {
    setTab(next);
    window.history.replaceState(
      window.history.state,
      "",
      appHash(readAppLocation(window.location.hash).section, matchId, {
        ...props.initial,
        tab: next,
        ...(selectedTime !== null ? { time: selectedTime } : {}),
      }),
    );
  };
  const planGoal = data.context?.active_goals?.find(
    (goal) =>
      goal.id === props.initial?.goalId &&
      goal.status === "active" &&
      (!goal.role || goal.role === trainingRole(data.context)),
  );
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  useDialogFocus(dialog, onClose);
  useEffect(() => {
    const request = new AbortController();
    api<MatchDetail>(
      `/api/matches/${encodeURIComponent(matchId)}`,
      { signal: request.signal },
      profileId,
    )
      .then((match) => {
        if (!request.signal.aborted) setDetail({ key: detailKey, match });
      })
      .catch((error: Error) => {
        if (!request.signal.aborted)
          setDetail({ key: detailKey, error: error.message });
      });
    return () => request.abort();
  }, [detailKey, matchId, profileId]);
  const tabs: { id: DetailTab; label: string; icon: typeof Swords }[] = [
    { id: "summary", label: "Resumen", icon: Swords },
    { id: "timeline", label: "Cronología", icon: Clock3 },
    { id: "review", label: "Revisión y notas", icon: BookOpen },
    { id: "replay", label: "Vídeo", icon: Play },
    { id: "raw", label: "Datos completos", icon: Code2 },
  ];
  return (
    <div
      ref={dialog}
      tabIndex={-1}
      className="detail-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Detalle de partida"
    >
      <div className="detail-top">
        <button ref={closeRef} className="back-button" onClick={onClose}>
          <ArrowLeft size={17} />
          Volver
        </button>
        <span>{match ? matchReferenceLabel(match) : "Detalle de partida"}</span>
        <button
          className="icon-btn"
          onClick={onClose}
          aria-label="Cerrar detalle"
        >
          <X size={20} />
        </button>
      </div>
      {error ? (
        <Empty
          icon={<Info />}
          title="No se pudo abrir la partida"
          description={error}
          action={
            <Button
              variant="secondary"
              onClick={() => setRetry((value) => value + 1)}
            >
              Reintentar abrir partida
            </Button>
          }
        />
      ) : !match ? (
        <div className="loading-screen" role="status">
          <LoaderCircle className="spin" size={28} />
          <p>Cargando el detalle de la partida…</p>
        </div>
      ) : (
        <div className="detail-content">
          {planGoal &&
            readAppLocation(window.location.hash).section === "evolution" && (
              <button
                className="text-link"
                onClick={() => props.onOpenGoal(planGoal.id)}
              >
                Ver objetivo en el Plan · {planGoal.focus}
              </button>
            )}

          <div
            className={`match-detail-hero ${match.win ? "victory" : "defeat"}`}
          >
            <Champion name={match.champion} size={76} patch={match.patch} />
            <div>
              <div className="detail-hero-meta">
                <Badge tone={match.win ? "mint" : "red"}>
                  {match.win ? "Victoria" : "Derrota"}
                </Badge>
                <span>
                  {date(match.game_start_timestamp)} ·{" "}
                  {clock(match.game_duration_seconds)} · Parche {match.patch}
                </span>
              </div>
              <h1>
                {match.champion}
                <span>
                  {roleLabel(match.role)} ·{" "}
                  {match.side === "BLUE" ? "Lado azul" : "Lado rojo"}
                </span>
              </h1>
            </div>
            <div className="detail-kda">
              <strong>
                {match.kills} <i>/</i> <em>{match.deaths}</em> <i>/</i>{" "}
                {match.assists}
              </strong>
              <span>KILLS / MUERTES / ASISTENCIAS</span>
            </div>
          </div>
          <div
            className="detail-tabs"
            role="tablist"
            aria-label="Contenido de partida"
          >
            {tabs.map((t) => (
              <button
                role="tab"
                id={`match-tab-${t.id}`}
                aria-controls={`match-panel-${t.id}`}
                tabIndex={tab === t.id ? 0 : -1}
                aria-selected={tab === t.id}
                key={t.id}
                className={tab === t.id ? "active" : ""}
                onClick={() => selectTab(t.id)}
                onKeyDown={(event) => {
                  const index = tabs.findIndex((option) => option.id === t.id);
                  if (
                    ["ArrowLeft", "ArrowRight", "Home", "End"].includes(
                      event.key,
                    )
                  ) {
                    event.preventDefault();
                    const next =
                      event.key === "Home"
                        ? 0
                        : event.key === "End"
                          ? tabs.length - 1
                          : (index +
                              (event.key === "ArrowRight" ? 1 : -1) +
                              tabs.length) %
                            tabs.length;
                    selectTab(tabs[next].id);
                    document
                      .getElementById(`match-tab-${tabs[next].id}`)
                      ?.focus();
                  }
                }}
              >
                <t.icon size={15} />
                {t.label}
                {t.id === "review" && (
                  <small>
                    {
                      data.annotations.filter((a) => a.match_id === matchId)
                        .length
                    }
                  </small>
                )}
              </button>
            ))}
          </div>
          <div
            role="tabpanel"
            id={`match-panel-${tab}`}
            aria-labelledby={`match-tab-${tab}`}
          >
            {tab === "summary" && (
              <MatchSummaryPanel
                match={match}
                selectedTime={selectedTime}
                onSelect={setSelectedTime}
              />
            )}
            {tab === "timeline" && (
              <TimelinePanel
                match={match}
                selectedTime={selectedTime}
                onSelect={setSelectedTime}
              />
            )}
            {tab === "review" && (
              <ReviewPanel
                {...props}
                match={match}
                selectedTime={selectedTime}
                onSelect={setSelectedTime}
              />
            )}
            {tab === "replay" && (
              <ReplayPanel
                key={JSON.stringify([
                  props.data.active_profile_id,
                  match.match_id,
                  props.initial?.review,
                  planGoal?.agreement?.id,
                ])}
                goalId={planGoal?.id}
                initialThread={props.initial?.review}
                onSelect={setSelectedTime}
                {...props}
                match={match}
                selectedTime={selectedTime}
              />
            )}
            {tab === "raw" && (
              <Panel>
                <PanelTitle
                  title="Datos originales de la partida"
                  subtitle="La fuente completa para auditar cada observación."
                  action={
                    <Button
                      variant="secondary"
                      onClick={() => downloadJson(`${matchId}.json`, match)}
                    >
                      <Download size={15} />
                      Descargar JSON
                    </Button>
                  }
                />
                <pre className="json-inspector">
                  {JSON.stringify(match, null, 2)}
                </pre>
              </Panel>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
function MatchSummaryPanel({
  match,
  selectedTime,
  onSelect,
}: {
  match: MatchDetail;
  selectedTime: number | null;
  onSelect: (n: number) => void;
}) {
  const timeline = match.timeline;
  const [metric, setMetric] = useState<"gold" | "cs" | "xp">("gold");
  const gradient = useId();
  const charts =
    timeline?.snapshots.map((s) => ({
      seconds: s.timestamp_seconds,
      lane: s.deltas_vs_lane_opponent?.[metric],
      team: metric === "gold" ? s.team_state.gold_diff : undefined,
    })) || [];
  const roster = Array.isArray(match.roster)
    ? (match.roster as JsonRecord[])
    : [];
  const checkpoints = Object.entries(timeline?.checkpoints || {});
  return (
    <>
      <div className="stats-grid detail-stats">
        <Stat
          label="CS / MINUTO"
          icon={<Crosshair size={14} />}
          value={number(match.cs_per_min)}
          note={`${number(match.cs, 0)} súbditos totales`}
        />
        <Stat
          label="DAÑO / MINUTO"
          icon={<Swords size={14} />}
          value={number(match.damage_per_min, 0)}
          note="Daño a campeones"
        />
        <Stat
          label="PARTICIPACIÓN"
          icon={<Users size={14} />}
          value={number(match.kill_participation_percent, 0)}
          suffix="%"
          note="Kills + asistencias / kills del equipo"
        />
        <Stat
          label="ORO TOTAL"
          icon={<Coins size={14} />}
          value={number(match.gold, 0)}
          note={`Daño a torres: ${number(match.turret_damage, 0)}`}
        />
      </div>
      <Panel>
        <PanelTitle
          title="La partida en perspectiva"
          subtitle="Diferencial frente a tu rival de línea y estado del equipo."
          action={
            <div className="segmented">
              {(["gold", "cs", "xp"] as const).map((k) => (
                <button
                  key={k}
                  aria-pressed={metric === k}
                  className={metric === k ? "active" : ""}
                  onClick={() => setMetric(k)}
                >
                  {{ gold: "Oro", cs: "CS", xp: "XP" }[k]}
                </button>
              ))}
            </div>
          }
        />
        {charts.some((point) => point.lane != null || point.team != null) ? (
          <>
            <div className="chart-container large league-plot">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={charts}
                  margin={{ top: 18, right: 18, left: 0, bottom: 10 }}
                  onClick={(state) => {
                    const at = Number(state?.activeLabel);
                    if (Number.isFinite(at)) onSelect(at);
                  }}
                >
                  <ChartGradient id={gradient} color="#72ddc9" />
                  <CartesianGrid
                    stroke="#26313d"
                    strokeDasharray="3 5"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="seconds"
                    type="number"
                    domain={["dataMin", "dataMax"]}
                    minTickGap={28}
                    tick={axisStyle}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={clock}
                  />
                  <YAxis
                    width={55}
                    tick={axisStyle}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    {...chartTooltip}
                    formatter={(v, name) => [
                      signed(Number(v)),
                      name === "lane" ? "Frente a rival" : "Equipo",
                    ]}
                    labelFormatter={(v) => clock(Number(v))}
                  />
                  <ReferenceLine y={0} stroke="#5b6774" strokeDasharray="3 3" />
                  {selectedTime !== null && (
                    <ReferenceLine x={selectedTime} stroke="#d6b675" />
                  )}
                  <Area
                    type="linear"
                    dataKey="lane"
                    name="lane"
                    stroke="#72ddc9"
                    fill={`url(#${gradient})`}
                    baseValue={0}
                    dot={false}
                    activeDot={{ r: 5, stroke: "#0e202c", strokeWidth: 2 }}
                    strokeWidth={2.5}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                  {metric === "gold" && (
                    <Line
                      type="linear"
                      dataKey="team"
                      name="team"
                      stroke="#e4bd77"
                      dot={false}
                      strokeWidth={1.5}
                      strokeDasharray="5 4"
                      connectNulls={false}
                      isAnimationActive={false}
                    />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <div className="chart-legend">
              <span>
                <i className="mint" />
                Diferencial vs. rival
              </span>
              {metric === "gold" && (
                <span>
                  <i className="gold" />
                  Diferencial del equipo
                </span>
              )}
              <small>Muestras discretas; no reconstruyen cada decisión.</small>
            </div>
          </>
        ) : (
          <Empty
            title={
              charts.length
                ? "Diferencial no disponible"
                : "Cronología no disponible"
            }
            description={
              charts.length
                ? "Las muestras de esta partida no incluyen el diferencial para esta métrica."
                : "Esta partida conserva sus estadísticas finales. Añade sus datos de eventos para consultar lo que pasó durante el juego."
            }
          />
        )}
      </Panel>
      <div className="detail-two-columns">
        <Panel>
          <PanelTitle
            title="Checkpoints de línea"
            subtitle="Valores de muestras cercanas al momento indicado."
          />
          {checkpoints.length ? (
            <div className="checkpoint-table">
              <div className="checkpoint-head">
                <span>MINUTO</span>
                <span>Δ ORO</span>
                <span>Δ CS</span>
                <span>Δ XP</span>
                <span>DESFASE</span>
              </div>
              {checkpoints.map(([minute, checkpoint]) => {
                const s = timeline?.snapshots.find(
                  (s) => s.snapshot_id === checkpoint.sample?.snapshot_id,
                );
                return (
                  <button
                    key={minute}
                    onClick={() => s && onSelect(s.timestamp_seconds)}
                    disabled={!s}
                    className="checkpoint-row"
                  >
                    <strong>{minute}′</strong>
                    <span
                      className={
                        typeof s?.deltas_vs_lane_opponent?.gold === "number" &&
                        s.deltas_vs_lane_opponent.gold >= 0
                          ? "mint"
                          : "red"
                      }
                    >
                      {signed(s?.deltas_vs_lane_opponent?.gold)}
                    </span>
                    <span>{signed(s?.deltas_vs_lane_opponent?.cs)}</span>
                    <span>{signed(s?.deltas_vs_lane_opponent?.xp)}</span>
                    <small>
                      {checkpoint.sample
                        ? `${signed(checkpoint.sample.offset_seconds, 1)} s`
                        : "Sin muestra"}
                    </small>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="muted">No hay checkpoints disponibles.</p>
          )}
        </Panel>
        <Panel>
          <PanelTitle title="Tu build" />
          <MatchLoadout match={match} />
          {Object.values(match.bot_lane || {}).some(
            (value) => value?.champion,
          ) ? (
            <div className="bot-matchup">
              <span>DUPLAS DE LA CALLE INFERIOR</span>
              <div>
                {Object.entries(match.bot_lane || {})
                  .filter(([, v]) => v?.champion)
                  .map(([key, v]) => (
                    <div key={key}>
                      <Champion name={v!.champion} />
                      <small>
                        {key === "ally_support"
                          ? "Tu support"
                          : key === "enemy_support"
                            ? "Support rival"
                            : key.includes("enemy")
                              ? "Rival"
                              : "Aliado"}
                      </small>
                      <strong>{v!.champion}</strong>
                    </div>
                  ))}
              </div>
            </div>
          ) : match.lane_opponent?.champion ? (
            <div className="bot-matchup">
              <span>RIVAL DEL MISMO ROL</span>
              <div>
                <Champion name={match.lane_opponent.champion} />
                <strong>{match.lane_opponent.champion}</strong>
              </div>
            </div>
          ) : null}
        </Panel>
      </div>
      {roster.length > 0 && (
        <Panel>
          <PanelTitle
            title="Los dos equipos"
            subtitle="Rendimiento final: el contexto acompaña a tus métricas."
          />
          <div className="roster-columns">
            {[match.team_id, match.team_id === 100 ? 200 : 100].map(
              (team, index) => (
                <div key={team}>
                  <div
                    className={`roster-label ${index === 0 ? "mint" : "red"}`}
                  >
                    {index === 0 ? "TU EQUIPO" : "EQUIPO RIVAL"}
                  </div>
                  {roster
                    .filter((p) => p.team_id === team)
                    .map((p) => (
                      <div
                        className={`roster-row ${p.participant_id === match.participant_id ? "you" : ""}`}
                        key={String(p.participant_id)}
                      >
                        <Champion name={String(p.champion)} size={32} />
                        <div>
                          <strong>{String(p.champion)}</strong>
                          <small>{String(p.role)}</small>
                        </div>
                        <span>
                          {String(p.kills)} / {String(p.deaths)} /{" "}
                          {String(p.assists)}
                        </span>
                        <span>
                          {number(p.damage_to_champions, 0)}
                          <small>daño</small>
                        </span>
                        <span>
                          {number(p.cs_per_min)}
                          <small>CS/min</small>
                        </span>
                      </div>
                    ))}
                </div>
              ),
            )}
          </div>
        </Panel>
      )}
      <div className="source-note">
        <Info size={14} />
        Los diferenciales no atribuyen responsabilidad individual. Los datos
        posicionales y los eventos no sustituyen una revisión de la repetición.
      </div>
    </>
  );
}
function TimelinePanel({
  match,
  selectedTime,
  onSelect,
}: {
  match: MatchDetail;
  selectedTime: number | null;
  onSelect: (n: number) => void;
}) {
  const [filter, setFilter] = useState("important");
  const [query, setQuery] = useState("");
  const timeline = match.timeline;
  const events = timeline?.events || [];
  const filtered = events
    .filter((e) =>
      filter === "all" || filter === "deaths"
        ? filter === "all" || e.victim_participant_id === match.participant_id
        : filter === "purchases"
          ? e.type === "ITEM_PURCHASED" &&
            e.participant_id === match.participant_id
          : ["CHAMPION_KILL", "BUILDING_KILL", "ELITE_MONSTER_KILL"].includes(
              e.type,
            ),
    )
    .filter(
      (e) =>
        !query ||
        eventLabel(e, match).toLowerCase().includes(query.toLowerCase()),
    );
  return (
    <>
      <Panel>
        <PanelTitle
          title="Eventos de la partida"
          subtitle="Selecciona un evento para marcar su instante de revisión."
          action={<Badge>{filtered.length} eventos</Badge>}
        />
        <div className="timeline-filters">
          <div className="segmented">
            <button
              onClick={() => setFilter("important")}
              className={filter === "important" ? "active" : ""}
            >
              Claves
            </button>
            <button
              onClick={() => setFilter("deaths")}
              className={filter === "deaths" ? "active" : ""}
            >
              Mis muertes
            </button>
            <button
              onClick={() => setFilter("purchases")}
              className={filter === "purchases" ? "active" : ""}
            >
              Mis compras
            </button>
            <button
              onClick={() => setFilter("all")}
              className={filter === "all" ? "active" : ""}
            >
              Todos
            </button>
          </div>
          <div className="search-input">
            <Search size={16} />
            <input
              placeholder="Buscar evento…"
              aria-label="Buscar evento"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>
        {selectedTime !== null && (
          <div className="selected-moment">
            <Flag size={15} />
            Momento seleccionado: <strong>{clock(selectedTime)}</strong> · Abre
            Revisión y notas para guardar una reflexión.
          </div>
        )}
        <div className="timeline-events">
          {filtered.slice(0, 300).map((e) => (
            <button
              key={e.event_id}
              className={`timeline-event ${e.victim_participant_id === match.participant_id ? "death" : ""} ${selectedTime === e.timestamp_seconds ? "selected" : ""}`}
              onClick={() => onSelect(e.timestamp_seconds)}
            >
              <time>{clock(e.timestamp_seconds)}</time>
              <span className="event-dot">
                {e.victim_participant_id === match.participant_id ? (
                  <Skull size={14} />
                ) : e.type === "CHAMPION_KILL" ? (
                  <Swords size={13} />
                ) : e.type === "ITEM_PURCHASED" ? (
                  <Download size={13} />
                ) : (
                  <Flag size={13} />
                )}
              </span>
              <span>
                <strong>{eventLabel(e, match)}</strong>
                <small>
                  {eventLabels[e.type] || "Evento de la partida"}
                  {e.victim_participant_id === match.participant_id
                    ? " · Tu muerte"
                    : ""}
                </small>
              </span>
              <ChevronRight size={14} />
            </button>
          ))}
        </div>
        {!filtered.length && (
          <Empty
            title="No hay eventos para este filtro"
            description="Prueba otra categoría. Las partidas sin cronología no incluyen eventos."
          />
        )}
        {filtered.length > 300 && (
          <p className="muted">
            Se muestran los primeros 300 eventos. Usa un filtro para acotar la
            selección.
          </p>
        )}
      </Panel>
    </>
  );
}
function ReviewPanel(
  props: ViewProps & {
    match: MatchDetail;
    initial?: MatchOpenOptions;
    selectedTime: number | null;
    onSelect: (n: number) => void;
  },
) {
  const { data, match, reload, notify, selectedTime, onSelect } = props;
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<Annotation | null>(null);
  const { draft, capture, clear } = useFormDraft(
    `note:${match.match_id}:${editing?.id || "new"}`,
  );
  const [formKey, setFormKey] = useState(0);
  const [kind, setKind] = useState<Annotation["kind"]>(
    (draft.kind as Annotation["kind"]) || "reflection",
  );
  const [eventId, setEventId] = useState<string | null>(draft.event_id || null);
  const notes = data.annotations.filter((a) => a.match_id === match.match_id);
  const { timeline: reviewTimeline, reason } = reviewEventEvidence(match);
  const excludedTimeline = reason !== null && reason !== "missing";
  const deaths = reviewTimeline?.player_deaths ?? [];
  const sequences = reviewTimeline?.review_sequences ?? [];
  const goals = data.context?.active_goals || [];
  const formRef = useRef<HTMLFormElement>(null);
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const t = String(f.get("timestamp") || "")
      .split(":")
      .map(Number);
    const seconds = t.length === 2 ? t[0] * 60 + t[1] : t[0];
    const applied = String(f.get("applied"));
    const payload = {
      match_id: match.match_id,
      event_id: eventId,
      goal_id: String(f.get("goal")) || null,
      timestamp_seconds:
        Number.isFinite(seconds) && String(f.get("timestamp")).trim()
          ? seconds
          : null,
      kind,
      body: String(f.get("body")).trim(),
      decision: String(f.get("decision") || "").trim(),
      alternative: String(f.get("alternative") || "").trim(),
      exercise_applied:
        applied === "yes" ? true : applied === "no" ? false : null,
    };
    setSaving(true);
    try {
      await api(
        editing ? `/api/annotations/${editing.id}` : "/api/annotations",
        { method: editing ? "PATCH" : "POST", body: JSON.stringify(payload) },
      );
      await reload();
      clear();
      setEditing(null);
      setFormKey((k) => k + 1);
      setEventId(null);
      notify(
        "Reflexión guardada. Puedes incluirla en tu próxima sesión de coaching.",
      );
    } catch (e) {
      notify((e as Error).message, true);
    } finally {
      setSaving(false);
    }
  }
  async function remove(note: Annotation) {
    if (
      !window.confirm("¿Eliminar esta nota? Esta acción no se puede deshacer.")
    )
      return;
    try {
      await api(`/api/annotations/${note.id}`, { method: "DELETE" });
      await reload();
      notify("Nota eliminada.");
    } catch (e) {
      notify((e as Error).message, true);
    }
  }
  function select(seconds: number, event: string | null = null) {
    onSelect(seconds);
    setEventId(event);
    setEditing(null);
    setFormKey((k) => k + 1);
    setTimeout(
      () =>
        formRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "center",
        }),
      50,
    );
  }
  return (
    <>
      <div className="review-layout">
        <div>
          <Panel>
            <PanelTitle
              title="Momentos para observar"
              subtitle="Asociaciones temporales, pendientes de tu interpretación."
            />
            {excludedTimeline && (
              <p className="muted">
                {reason === "coverage"
                  ? "La cronología tiene cobertura incompleta."
                  : reason === "scoreboard"
                    ? "Los eventos de la cronología no coinciden con el marcador."
                    : "La cronología no se ha podido validar para la revisión."}{" "}
                Puedes consultar el marcador y escribir una nota.
              </p>
            )}
            <div className="review-moment-list">
              {deaths.map((d, i) => (
                <button
                  className="review-moment"
                  key={d.event_id}
                  onClick={() => select(d.timestamp_seconds, d.event_id)}
                >
                  <span className="moment-icon red">
                    <Skull size={16} />
                  </span>
                  <div>
                    <strong>
                      Muerte {i + 1} · {clock(d.timestamp_seconds)}
                    </strong>
                    <small>
                      {d.enemy_kill_contributor_count ?? "—"} enemigos con
                      contribución registrada
                      {d.short_death_interval_under_120s
                        ? " · Intervalo corto entre muertes"
                        : ""}
                    </small>
                    <div className="sample-quality">
                      Antes:{" "}
                      {d.state_before
                        ? `${signed(d.state_before.offset_seconds, 1)} s`
                        : "sin muestra"}{" "}
                      · Después:{" "}
                      {d.state_after
                        ? `${signed(d.state_after.offset_seconds, 1)} s`
                        : "sin muestra"}
                    </div>
                  </div>
                  <ChevronRight size={15} />
                </button>
              ))}
            </div>
            {!excludedTimeline && !deaths.length && (
              <p className="muted">
                No hay muertes registradas en la cronología disponible.
              </p>
            )}
            {!excludedTimeline && (
              <div className="subsection-label">
                DESPUÉS DE CONSEGUIR UNA VENTAJA
              </div>
            )}
            <div className="review-moment-list">
              {sequences.slice(0, 14).map((s) => (
                <button
                  className="review-moment"
                  key={s.sequence_id}
                  onClick={() =>
                    select(s.start_seconds, s.anchor_event_ids[0] || null)
                  }
                >
                  <span
                    className={`moment-icon ${s.player_death_event_ids.length ? "gold" : "mint"}`}
                  >
                    <Flag size={16} />
                  </span>
                  <div>
                    <strong>
                      {eventLabels[s.anchor_type] ||
                        s.anchor_type.replaceAll("_", " ")}{" "}
                      · {clock(s.start_seconds)}
                    </strong>
                    <small>
                      {sequenceLabels[s.category] ||
                        "Jugada que necesita contexto"}
                    </small>
                    <div className="sample-quality">
                      Ventana {clock(s.review_window_seconds[0])}–
                      {clock(s.review_window_seconds[1])}
                      {!s.window_complete ? " · Incompleta" : ""}
                    </div>
                  </div>
                  <ChevronRight size={15} />
                </button>
              ))}
            </div>
            {!excludedTimeline && !sequences.length && (
              <p className="muted">No hay secuencias disponibles.</p>
            )}
            <div className="inline-note">
              <Info size={14} />
              <p>
                Los contribuidores no demuestran una inferioridad numérica. Una
                muerte posterior a una ventaja no demuestra por sí sola una mala
                decisión.
              </p>
            </div>
          </Panel>
        </div>
        <div>
          <Panel className="reflection-form-panel">
            <PanelTitle
              title={editing ? "Editar reflexión" : "Revisa una decisión"}
              subtitle="Tu explicación completa lo que las estadísticas no pueden observar."
            />
            <form
              key={formKey}
              ref={formRef}
              className="form-stack"
              onSubmit={save}
              onChange={capture}
            >
              <input type="hidden" name="event_id" value={eventId || ""} />
              <div className="form-columns">
                <Field label="Minuto (mm:ss)">
                  <input
                    name="timestamp"
                    defaultValue={
                      draft.timestamp ??
                      (editing?.timestamp_seconds !== null &&
                      editing?.timestamp_seconds !== undefined
                        ? clock(editing.timestamp_seconds)
                        : selectedTime !== null
                          ? clock(selectedTime)
                          : "")
                    }
                    placeholder="12:30"
                    pattern="[0-9]+(:[0-5][0-9])?"
                  />
                </Field>
                <Field label="Tipo de nota">
                  <select
                    name="kind"
                    value={kind}
                    onChange={(e) =>
                      setKind(e.target.value as Annotation["kind"])
                    }
                  >
                    <option value="reflection">Reflexión</option>
                    <option value="positive">Ejemplo positivo</option>
                    <option value="question">Pregunta al coach</option>
                    <option value="review">Revisión</option>
                  </select>
                </Field>
              </div>
              <Field label="¿Qué ocurrió y qué información tenías?">
                <textarea
                  name="body"
                  defaultValue={draft.body ?? editing?.body}
                  rows={4}
                  placeholder="Describe la situación sin juzgar solo por el resultado…"
                  required
                  maxLength={10000}
                />
              </Field>
              <Field label="¿Qué intentabas conseguir?">
                <textarea
                  name="decision"
                  defaultValue={draft.decision ?? editing?.decision}
                  rows={2}
                  placeholder="Mi intención era…"
                />
              </Field>
              <Field label="¿Qué alternativa encuentras?">
                <textarea
                  name="alternative"
                  defaultValue={draft.alternative ?? editing?.alternative}
                  rows={2}
                  placeholder="Podría haber…"
                />
              </Field>
              <Field label="Vincular a un objetivo">
                <select
                  name="goal"
                  defaultValue={
                    draft.goal ??
                    editing?.goal_id ??
                    props.initial?.goalId ??
                    ""
                  }
                >
                  <option value="">Sin objetivo vinculado</option>
                  {goals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.focus}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="¿Aplicaste el ejercicio?">
                <select
                  name="applied"
                  defaultValue={
                    draft.applied ??
                    (editing?.exercise_applied === true
                      ? "yes"
                      : editing?.exercise_applied === false
                        ? "no"
                        : "")
                  }
                >
                  <option value="">Sin evaluar</option>
                  <option value="yes">Sí, pude aplicarlo</option>
                  <option value="no">No, no pude aplicarlo</option>
                </select>
              </Field>
              <Button loading={saving} type="submit">
                <Check size={15} />
                Guardar reflexión
              </Button>
              {editing && (
                <Button
                  variant="ghost"
                  type="button"
                  onClick={() => {
                    setEditing(null);
                    setFormKey((k) => k + 1);
                  }}
                >
                  Cancelar edición
                </Button>
              )}
            </form>
          </Panel>
        </div>
      </div>
      <Panel>
        <PanelTitle
          title="Tu biblioteca de decisiones"
          subtitle={`${notes.length} notas conservadas para esta partida.`}
        />
        {notes.length ? (
          <div className="notes-list">
            {notes.map((note) => (
              <article key={note.id} className="saved-note">
                <div className="note-header">
                  <Badge
                    tone={
                      note.kind === "positive"
                        ? "mint"
                        : note.kind === "question"
                          ? "gold"
                          : "muted"
                    }
                  >
                    {
                      {
                        reflection: "Reflexión",
                        positive: "Ejemplo positivo",
                        question: "Pregunta",
                        review: "Revisión",
                      }[note.kind]
                    }
                  </Badge>
                  {note.timestamp_seconds !== null && (
                    <button
                      className="text-link"
                      onClick={() => onSelect(note.timestamp_seconds!)}
                    >
                      {clock(note.timestamp_seconds)}
                    </button>
                  )}
                  <span>{date(note.created_at)}</span>
                  {note.practice ? (
                    <span>
                      Registro del ejercicio ·{" "}
                      {note.practice.response === "no-opportunity"
                        ? "Sin ocasión"
                        : "Práctica"}
                    </span>
                  ) : (
                    <>
                      <button
                        className="text-link"
                        onClick={() => {
                          setEditing(note);
                          setKind(note.kind);
                          setEventId(note.event_id);
                          setFormKey((k) => k + 1);
                          setTimeout(
                            () =>
                              formRef.current?.scrollIntoView({
                                behavior: "smooth",
                              }),
                            30,
                          );
                        }}
                      >
                        Editar
                      </button>
                      <button
                        className="icon-btn"
                        aria-label="Eliminar nota"
                        onClick={() => remove(note)}
                      >
                        <X size={14} />
                      </button>
                    </>
                  )}
                </div>
                <p>{note.body}</p>
                {note.decision && (
                  <p>
                    <strong>Intención:</strong> {note.decision}
                  </p>
                )}
                {note.alternative && (
                  <p>
                    <strong>Alternativa:</strong> {note.alternative}
                  </p>
                )}
                {note.exercise_applied !== null && (
                  <small className={note.exercise_applied ? "mint" : "gold"}>
                    {note.exercise_applied
                      ? "Ejercicio aplicado"
                      : "Ejercicio no aplicado"}
                  </small>
                )}
              </article>
            ))}
          </div>
        ) : (
          <Empty
            icon={<BookOpen />}
            title="Guarda tu primera decisión"
            description="Selecciona un momento y anota lo que viste, lo que intentabas y una alternativa."
          />
        )}
      </Panel>
    </>
  );
}
