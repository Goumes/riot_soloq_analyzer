"use client";

import { useId, useMemo, useState, type ReactNode } from "react";
import { Activity, ArrowRight } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceArea,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type DotItemDotProps,
} from "recharts";
import { matchReferenceLabel } from "@/lib/domain/coach-references";
import {
  rankIntervalMatches,
  rankLabel,
  rankLadder,
  rankTrajectory,
  RANK_GAP_DAYS,
  RANK_QUEUES,
  type RankBreak,
  type RankChange,
  type RankPoint,
  type RankQueue,
  type RankRange,
} from "@/lib/domain/rank";
import type { Goal, JsonRecord, MatchSummary } from "@/lib/domain/types";
import {
  axisStyle,
  ChartGradient,
  Field,
  Panel,
  PanelTitle,
  RankEmblem,
  signed,
} from "./shared";

const capturedDate = new Intl.DateTimeFormat("es", {
  dateStyle: "short",
  timeStyle: "short",
});
const chartDate = new Intl.DateTimeFormat("es", {
  month: "short",
  day: "numeric",
});
const gapLabel: Record<RankBreak, string> = {
  gap: `Más de ${RANK_GAP_DAYS} días entre observaciones`,
  rank_missing: "Observación sin una posición comprobable",
  riot_reset: "Intervalo que cruza un reinicio anunciado por Riot",
  counters_changed: "Los contadores de partidas retrocedieron",
};
const sourceLabel: Record<RankPoint["source"], string> = {
  riot: "Riot League‑V4 (origen declarado)",
  backup: "Copia importada",
};
const rankSourceText = (point: RankPoint) =>
  point.hasMixedSources
    ? "Registros de Riot League‑V4 y de copia importada"
    : sourceLabel[point.source];
const rankText = (point: RankPoint | null) =>
  point?.position
    ? `${rankLabel(point.position)} · ${point.position.leaguePoints} LP`
    : point?.status === "unranked"
      ? "Sin clasificar"
      : point
        ? "Rango sin confirmar"
        : "Sin observaciones";

function RankSourceDot({
  cx,
  cy,
  payload,
  demo,
}: DotItemDotProps & { demo: boolean }) {
  const point: RankPoint | null | undefined = payload?.point;
  if (cx == null || cy == null || !point?.position) return null;
  if (!demo && point.source === "backup") {
    return (
      <path
        className="rank-point-backup"
        d={`M ${cx} ${cy - 4} l 4 4 l -4 4 l -4 -4 Z`}
        fill="#e2c487"
        aria-hidden="true"
      />
    );
  }
  return (
    <circle
      className={demo ? "rank-point-demo" : "rank-point-riot"}
      cx={cx}
      cy={cy}
      r={3}
      fill="#142334"
      stroke="#a4cbff"
      aria-hidden="true"
    />
  );
}

function rankChangeText(change: RankChange) {
  if (change.kind === "lp") return `${signed(change.value)} LP observados`;
  if (change.kind === "position") return `${change.from} → ${change.to}`;
  return change.reason === "few"
    ? "Faltan dos observaciones comparables"
    : gapLabel[change.reason];
}

type RankMatch = Pick<
  MatchSummary,
  | "match_id"
  | "game_start_timestamp"
  | "game_duration_seconds"
  | "champion"
  | "win"
> & { queue_id?: unknown; game_end_timestamp?: unknown };

export function RankTrajectoryView({
  history,
  platform,
  matches,
  goal,
  openMatch,
  action,
  status,
  demoAt,
  latestCapture,
}: {
  history: JsonRecord[];
  platform?: string;
  matches: RankMatch[];
  goal?: Goal;
  openMatch?: (id: string) => void;
  action?: ReactNode;
  status?: ReactNode;
  demoAt?: number;
  latestCapture?: JsonRecord[] | null;
}) {
  const demo = demoAt !== undefined;
  const sourceText = demo ? () => "Observación sintética" : rankSourceText;
  const [queue, setQueue] = useState<RankQueue>("RANKED_SOLO_5x5");
  const [range, setRange] = useState<RankRange>("all");
  const [season, setSeason] = useState("all");
  const [measure, setMeasure] = useState<"rank" | "lp">(demo ? "lp" : "rank");
  const [selection, setSelection] = useState<{
    at: number;
    capture: typeof latestCapture;
  } | null>(null);
  const choose = (at: number) => setSelection({ at, capture: latestCapture });
  const chosen = selection?.capture === latestCapture ? selection?.at : null;
  const gradient = useId();
  const model = useMemo(
    () => rankTrajectory(history, platform, { queue, range, season }, demoAt),
    [history, platform, queue, range, season, demoAt],
  );
  const active =
    model.points.find((point) => point.at === chosen) ?? model.points.at(-1);
  const previous = active && model.points[model.points.indexOf(active) - 1];
  const matchingGames = useMemo(
    () =>
      active && previous
        ? rankIntervalMatches(matches, queue, previous.at, active.at)
        : [],
    [active, previous, matches, queue],
  );
  const plot = useMemo(() => {
    return model.points.flatMap((point, index) => {
      const before = model.points[index - 1];
      const divisionChanged =
        measure === "lp" && before?.position && point.level !== before.level;
      const gap =
        before && (point.breakBefore || divisionChanged)
          ? [{ at: (point.at + before.at) / 2, value: null, point: null }]
          : [];
      return [
        ...gap,
        {
          at: point.at,
          value:
            measure === "rank"
              ? point.level
              : (point.position?.leaguePoints ?? null),
          point,
        },
      ];
    });
  }, [measure, model.points]);
  const goalStart = goal?.after_game_start_timestamp;
  const activeValue =
    measure === "rank" ? active?.level : active?.position?.leaguePoints;
  const showMarker =
    goalStart != null &&
    model.points[0]?.at <= goalStart &&
    model.points.at(-1)!.at >= goalStart;

  return (
    <Panel className="rank-trajectory">
      <PanelTitle
        title="Rango y LP"
        subtitle="Observaciones fechadas por cola para dar contexto a tu entrenamiento."
        action={action}
      />
      {status}
      <div className="rank-filters">
        <Field label="Cola de ranked">
          <select
            value={queue}
            onChange={(event) => {
              setQueue(event.target.value as RankQueue);
              setSeason("all");
              setSelection(null);
            }}
          >
            {Object.entries(RANK_QUEUES).map(([id, { label }]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Intervalo de rango">
          <select
            value={range}
            onChange={(event) => setRange(event.target.value as RankRange)}
          >
            <option value="all">Todo el historial</option>
            <option value="30d">Últimos 30 días</option>
            <option value="90d">Últimos 90 días</option>
          </select>
        </Field>
        {!!model.seasons.length && (
          <Field label="Temporada de ranked">
            <select
              value={season}
              onChange={(event) => setSeason(event.target.value)}
            >
              <option value="all">Todas las observaciones</option>
              {model.seasons.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.label}
                </option>
              ))}
            </select>
          </Field>
        )}
      </div>
      <dl className="rank-statistics">
        <div>
          {model.latest?.position && (
            <RankEmblem tier={model.latest.position.tier} />
          )}
          <dt>Último rango observado</dt>
          <dd>{rankText(model.latest)}</dd>
          {model.latest && (
            <small>{capturedDate.format(model.latest.at)}</small>
          )}
        </div>
        <div>
          <span className="rank-stat-trend">
            <Activity size={22} aria-hidden="true" />
          </span>
          <dt>Cambio del periodo</dt>
          <dd>{rankChangeText(model.change)}</dd>
        </div>
        <div>
          {model.peak?.position && (
            <RankEmblem tier={model.peak.position.tier} />
          )}
          <dt>Pico observado del periodo</dt>
          <dd>{rankText(model.peak)}</dd>
          {model.peak && <small>{capturedDate.format(model.peak.at)}</small>}
        </div>
      </dl>
      {active ? (
        <>
          <p className="evolution-context-note">
            {model.points.length} de {model.total} observaciones de{" "}
            {RANK_QUEUES[queue].label} ·{" "}
            {capturedDate.format(model.points[0].at)} a{" "}
            {capturedDate.format(model.points.at(-1)!.at)}
          </p>
          {model.points.some((point) => point.position) && (
            <>
              <div
                className="segmented"
                role="group"
                aria-label="Medida de la trayectoria"
              >
                <button
                  onClick={() => setMeasure("rank")}
                  aria-pressed={measure === "rank"}
                  className={measure === "rank" ? "active" : ""}
                >
                  Rango visible
                </button>
                <button
                  onClick={() => setMeasure("lp")}
                  aria-pressed={measure === "lp"}
                  className={measure === "lp" ? "active" : ""}
                >
                  LP observados
                </button>
              </div>
              <div className="rank-chart league-plot">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={plot}
                    margin={{ left: 0, right: 20, top: 12, bottom: 8 }}
                    onClick={(state) => {
                      const picked = Number(state?.activeLabel);
                      if (model.points.some((point) => point.at === picked))
                        choose(picked);
                    }}
                  >
                    <ChartGradient id={gradient} color="#8cbaf8" />
                    <CartesianGrid
                      vertical={false}
                      stroke="#314150"
                      strokeDasharray="3 5"
                    />
                    <XAxis
                      dataKey="at"
                      type="number"
                      scale="time"
                      domain={["dataMin", "dataMax"]}
                      tickCount={4}
                      tick={axisStyle}
                      axisLine={false}
                      tickLine={false}
                      minTickGap={25}
                      tickFormatter={(at) => chartDate.format(Number(at))}
                    />
                    <YAxis
                      dataKey="value"
                      tick={axisStyle}
                      axisLine={false}
                      tickLine={false}
                      width={measure === "rank" ? 92 : 46}
                      allowDecimals={false}
                      domain={
                        measure === "rank"
                          ? ["dataMin", "dataMax"]
                          : [0, "auto"]
                      }
                      tickFormatter={(value) =>
                        measure === "rank"
                          ? (rankLadder[value]?.label ?? "")
                          : String(value)
                      }
                    />
                    {model.coverageBreaks.map(({ from, through }) => (
                      <ReferenceArea
                        key={through}
                        className="rank-coverage-band"
                        x1={from}
                        x2={through}
                        fill="#e2c487"
                        fillOpacity={0.14}
                      />
                    ))}
                    {showMarker && (
                      <ReferenceLine
                        x={goalStart}
                        stroke="#e2c487"
                        strokeDasharray="4 4"
                      />
                    )}
                    <Tooltip
                      filterNull={false}
                      content={({ active, payload }) => {
                        const point: RankPoint | null | undefined =
                          payload?.[0]?.payload?.point;
                        return active && point ? (
                          <div className="rank-tooltip">
                            <strong>{rankText(point)}</strong>
                            <small>{capturedDate.format(point.at)}</small>
                            <small>{sourceText(point)}</small>
                          </div>
                        ) : null;
                      }}
                    />
                    <Area
                      type="linear"
                      dataKey="value"
                      name={
                        measure === "rank" ? "Rango visible" : "LP observados"
                      }
                      stroke="#a4cbff"
                      fill={`url(#${gradient})`}
                      baseValue="dataMin"
                      strokeWidth={2.5}
                      connectNulls={false}
                      dot={(props) => <RankSourceDot {...props} demo={demo} />}
                      activeDot={false}
                      isAnimationActive={false}
                    />
                    {active && activeValue != null && (
                      <ReferenceDot
                        x={active.at}
                        y={activeValue}
                        r={7}
                        fill="none"
                        stroke="#d2e5ff"
                      />
                    )}
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <p className="evolution-context-note">
                {demo ? (
                  "Observaciones sintéticas"
                ) : (
                  <>
                    <span aria-hidden="true">○ </span>Riot League‑V4 ·{" "}
                    <span aria-hidden="true">◆ </span>Copia importada
                  </>
                )}
                {!!model.coverageBreaks.length &&
                  " · Sombreado sin continuidad"}
              </p>
              {showMarker && (
                <p className="source-note">
                  Marca en el gráfico: inicio de «{goal?.focus}»,{" "}
                  {capturedDate.format(goalStart)}.
                </p>
              )}
            </>
          )}
          {!!model.coverageBreaks.length && (
            <details className="disclosure">
              <summary>
                Tramos sin continuidad ({model.coverageBreaks.length})
              </summary>
              <ul>
                {model.coverageBreaks.map(({ from, through, reason }) => (
                  <li key={through}>
                    {capturedDate.format(from)} a {capturedDate.format(through)}
                    {" · "}
                    {gapLabel[reason]}
                  </li>
                ))}
              </ul>
            </details>
          )}
          <Field label="Observación que quieres revisar">
            <select
              value={active.at}
              onChange={(event) => choose(Number(event.target.value))}
            >
              {[...model.points].reverse().map((point) => (
                <option key={point.at} value={point.at}>
                  {capturedDate.format(point.at)} · {rankText(point)} ·{" "}
                  {sourceText(point)}
                </option>
              ))}
            </select>
          </Field>
          <p aria-live="polite" className="rank-selection">
            <strong>{rankText(active)}</strong> ·{" "}
            {capturedDate.format(active.at)} · {sourceText(active)}
            {active.breakBefore ? ` · ${gapLabel[active.breakBefore]}` : ""}
          </p>
          {previous && (
            <details className="disclosure">
              <summary>
                Partidas conocidas entre estas observaciones (
                {matchingGames.length})
              </summary>
              <p>
                Desde {capturedDate.format(previous.at)} hasta{" "}
                {capturedDate.format(active.at)}. El historial disponible puede
                ser parcial.
              </p>
              {matchingGames.length ? (
                <ul className="rank-match-list">
                  {matchingGames.map((match) => (
                    <li key={match.match_id}>
                      {openMatch ? (
                        <button
                          className="text-link"
                          onClick={() => openMatch(match.match_id)}
                        >
                          {matchReferenceLabel(match)}{" "}
                          <ArrowRight size={14} aria-hidden="true" />
                        </button>
                      ) : (
                        matchReferenceLabel(match)
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p>
                  El historial guardado no contiene partidas de esta cola en el
                  intervalo.
                </p>
              )}
            </details>
          )}
        </>
      ) : (
        <p>
          {model.total
            ? "No hay observaciones con estos filtros. Amplía el intervalo para ver las fechas disponibles."
            : demo
              ? "La demostración no incluye observaciones de esta cola."
              : "Actualiza el rango para guardar la primera observación de esta cola. Podrás comparar cuando registres una segunda."}
        </p>
      )}
      <p className="source-note">
        Cada punto representa una observación fechada. Los LP solo se restan
        entre posiciones comparables del mismo rango y división.
      </p>
    </Panel>
  );
}
