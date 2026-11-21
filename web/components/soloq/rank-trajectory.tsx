"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, RefreshCw } from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api, ApiError } from "@/lib/client/api";
import { matchReferenceLabel } from "@/lib/domain/coach-references";
import {
  mergeRankHistory,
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
import type { Goal, JsonRecord } from "@/lib/domain/types";
import {
  axisStyle,
  Button,
  Field,
  Panel,
  PanelTitle,
  signed,
  type ViewProps,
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
const rankText = (point: RankPoint | null) =>
  point?.position
    ? `${rankLabel(point.position)} · ${point.position.leaguePoints} LP`
    : point?.status === "unranked"
      ? "Sin clasificar"
      : point
        ? "Rango sin confirmar"
        : "Sin observaciones";

function rankChangeText(change: RankChange) {
  if (change.kind === "lp") return `${signed(change.value)} LP observados`;
  if (change.kind === "position") return `${change.from} → ${change.to}`;
  return change.reason === "few"
    ? "Faltan dos observaciones comparables"
    : gapLabel[change.reason];
}

export function RankTrajectory({
  data,
  goal,
  navigate,
  openMatch,
  reload,
}: Pick<ViewProps, "data" | "navigate" | "openMatch" | "reload"> & {
  goal?: Goal;
}) {
  const [queue, setQueue] = useState<RankQueue>("RANKED_SOLO_5x5");
  const [range, setRange] = useState<RankRange>("all");
  const [season, setSeason] = useState("all");
  const [measure, setMeasure] = useState<"rank" | "lp">("rank");
  const [chosen, setChosen] = useState<number | null>(null);
  const [observations, setObservations] = useState<JsonRecord[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const model = useMemo(
    () =>
      rankTrajectory(
        observations.length
          ? mergeRankHistory(data.rank_history, observations)
          : data.rank_history,
        data.player?.platform,
        { queue, range, season },
      ),
    [
      data.rank_history,
      data.player?.platform,
      observations,
      queue,
      range,
      season,
    ],
  );
  const active =
    model.points.find((point) => point.at === chosen) ?? model.points.at(-1);
  const previous = active && model.points[model.points.indexOf(active) - 1];
  const matchingGames = useMemo(
    () =>
      active && previous
        ? rankIntervalMatches(data.matches, queue, previous.at, active.at)
        : [],
    [active, previous, data.matches, queue],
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
  const showMarker =
    goalStart != null &&
    model.points[0]?.at <= goalStart &&
    model.points.at(-1)!.at >= goalStart;

  async function capture() {
    if (request.current) return;
    const abort = new AbortController();
    request.current = abort;
    setPending(true);
    setError("");
    setSaved(false);
    try {
      const result = await api<{ rank_history: JsonRecord[] }>(
        "/api/rank/refresh",
        { method: "POST", body: "{}", signal: abort.signal },
        data.active_profile_id,
      );
      if (!abort.signal.aborted) {
        setObservations(result.rank_history);
        setChosen(null);
        setSaved(true);
        await reload().catch(() => {});
      }
    } catch (cause) {
      if (abort.signal.aborted) return;
      setError(
        cause instanceof ApiError && cause.retryAfterSeconds
          ? `${cause.message} Reintenta en ${cause.retryAfterSeconds} s.`
          : cause instanceof Error
            ? cause.message
            : "No pudimos consultar el rango.",
      );
    } finally {
      if (request.current === abort) request.current = null;
      if (!abort.signal.aborted) setPending(false);
    }
  }

  return (
    <Panel className="rank-trajectory">
      <PanelTitle
        title="Rango y LP"
        subtitle="Observaciones de Riot por cola. Úsalas como contexto para tu entrenamiento."
        action={
          data.player && data.settings.riot_key_configured ? (
            <Button
              variant="secondary"
              onClick={() => void capture()}
              loading={pending}
            >
              <RefreshCw size={15} />{" "}
              {pending ? "Consultando rango…" : "Actualizar rango"}
            </Button>
          ) : (
            <Button variant="secondary" onClick={() => navigate("data")}>
              Configurar datos de Riot
            </Button>
          )
        }
      />
      {error && <p role="alert">{error}</p>}
      {saved && <p role="status">Observación de rango guardada.</p>}
      <div className="rank-filters">
        <Field label="Cola de ranked">
          <select
            value={queue}
            onChange={(event) => {
              setQueue(event.target.value as RankQueue);
              setSeason("all");
              setChosen(null);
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
          <dt>Último rango observado</dt>
          <dd>{rankText(model.latest)}</dd>
          {model.latest && (
            <small>{capturedDate.format(model.latest.at)}</small>
          )}
        </div>
        <div>
          <dt>Cambio del periodo</dt>
          <dd>{rankChangeText(model.change)}</dd>
        </div>
        <div>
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
                >
                  Rango visible
                </button>
                <button
                  onClick={() => setMeasure("lp")}
                  aria-pressed={measure === "lp"}
                >
                  LP observados
                </button>
              </div>
              <div className="rank-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={plot}
                    margin={{ left: 0, right: 20, top: 12, bottom: 8 }}
                    onClick={(state) => {
                      const picked = Number(state?.activeLabel);
                      if (model.points.some((point) => point.at === picked))
                        setChosen(picked);
                    }}
                  >
                    <CartesianGrid vertical={false} stroke="#2b3b49" />
                    <XAxis
                      dataKey="at"
                      type="number"
                      scale="time"
                      domain={["dataMin", "dataMax"]}
                      tickCount={4}
                      tick={axisStyle}
                      tickFormatter={(at) => chartDate.format(Number(at))}
                    />
                    <YAxis
                      dataKey="value"
                      tick={axisStyle}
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
                    {showMarker && (
                      <ReferenceLine
                        x={goalStart}
                        stroke="#e2c487"
                        strokeDasharray="4 4"
                      />
                    )}
                    <Tooltip
                      content={({ active, payload }) => {
                        const point: RankPoint | null | undefined =
                          payload?.[0]?.payload?.point;
                        return active && point ? (
                          <div className="rank-tooltip">
                            <strong>{rankText(point)}</strong>
                            <small>{capturedDate.format(point.at)}</small>
                          </div>
                        ) : null;
                      }}
                    />
                    <Line
                      dataKey="value"
                      name={
                        measure === "rank" ? "Rango visible" : "LP observados"
                      }
                      stroke="#8fd8bd"
                      strokeWidth={2}
                      connectNulls={false}
                      dot={plot.length < 150}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              {showMarker && (
                <p className="source-note">
                  Marca en el gráfico: inicio de «{goal?.focus}»,{" "}
                  {capturedDate.format(goalStart)}.
                </p>
              )}
            </>
          )}
          <Field label="Observación que quieres revisar">
            <select
              value={active.at}
              onChange={(event) => setChosen(Number(event.target.value))}
            >
              {[...model.points].reverse().map((point) => (
                <option key={point.at} value={point.at}>
                  {capturedDate.format(point.at)} · {rankText(point)}
                </option>
              ))}
            </select>
          </Field>
          <p aria-live="polite" className="rank-selection">
            <strong>{rankText(active)}</strong> ·{" "}
            {capturedDate.format(active.at)} ·{" "}
            {active.source === "riot" ? "Riot League‑V4" : "Copia importada"}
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
                      <button
                        className="text-link"
                        onClick={() => openMatch(match.match_id)}
                      >
                        {matchReferenceLabel(match)}{" "}
                        <ArrowRight size={14} aria-hidden="true" />
                      </button>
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
            : "Actualiza el rango para guardar la primera observación de esta cola. Podrás comparar cuando registres una segunda."}
        </p>
      )}
      <p className="source-note">
        Cada punto representa una consulta fechada. Los huecos y reinicios
        interrumpen la línea. Los LP solo se restan entre posiciones
        comparables. Las partidas del intervalo no tienen LP asignados.
      </p>
    </Panel>
  );
}
