"use client";
import { useWorkspaceState } from "@/lib/client/workspace";
import { trainingRole, roleLabel } from "@/lib/domain/profiles";
import { useEffect, useId, useRef, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  Code2,
  Coins,
  Crosshair,
  Download,
  Info,
  LoaderCircle,
  Search,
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
import type { JsonRecord, MatchDetail } from "@/lib/domain/types";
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
import { matchReferenceLabel } from "@/lib/domain/coach-references";
import { useDialogFocus } from "@/lib/client/dialog-focus";
import {
  appHash,
  readAppLocation,
  type MatchOpenOptions,
} from "@/lib/domain/navigation";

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

type DetailTab = "summary" | "review" | "raw";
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
  const [tab, setTab] = useState<DetailTab>(
    props.initial?.tab === "replay" || props.initial?.tab === "timeline"
      ? "review"
      : (props.initial?.tab ?? "summary"),
  );
  const [selectedTime, setSelectedTime] = useState<number | null>(
    props.initial?.time ?? null,
  );
  const [selectedThread, setSelectedThread] = useState(props.initial?.review);
  function updateLocation(
    next: DetailTab,
    time: number | null,
    review?: string,
  ) {
    window.history.replaceState(
      window.history.state,
      "",
      appHash(readAppLocation(window.location.hash).section, matchId, {
        ...props.initial,
        tab: next,
        time: time ?? undefined,
        review,
      }),
    );
  }
  function selectTab(next: DetailTab) {
    setTab(next);
    updateLocation(next, selectedTime, selectedThread);
  }
  function selectMoment(time: number, review?: string) {
    setSelectedTime(time);
    setSelectedThread(review);
    updateLocation(tab, time, review);
  }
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
    { id: "review", label: "Revisión", icon: BookOpen },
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
                onSelect={selectMoment}
              />
            )}
            {tab === "review" && (
              <ReplayPanel
                key={JSON.stringify([
                  props.data.active_profile_id,
                  match.match_id,
                  props.initial?.review,
                  planGoal?.agreement?.id,
                ])}
                goalId={planGoal?.id}
                selectedThread={selectedThread}
                initialTool={
                  selectedThread
                    ? undefined
                    : props.initial?.tab === "timeline"
                      ? "timeline"
                      : props.initial?.tab === "review" && props.initial.goalId
                        ? "notes"
                        : undefined
                }
                onSelect={selectMoment}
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
