"use client";
import { trainingRole, roleLabel } from "@/lib/domain/profiles";
import { useWorkspaceState } from "@/lib/client/workspace";
import { BarChart3, Info, Layers3 } from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { cohortStats, compareWindows } from "@/lib/domain/analytics";
import {
  axisStyle,
  Badge,
  chartTooltip,
  date,
  eligible,
  Empty,
  Heading,
  number,
  Panel,
  PanelTitle,
  signed,
  type ViewProps,
} from "./shared";

const metrics = [
  { key: "cs_per_min", label: "CS / minuto", unit: "CS/min", positive: true },
  {
    key: "damage_per_min",
    label: "Daño / minuto",
    unit: "daño/min",
    positive: true,
  },
  {
    key: "deaths",
    label: "Muertes por partida",
    unit: "muertes",
    positive: false,
  },
  {
    key: "kill_participation_percent",
    label: "Participación en kills",
    unit: "%",
    positive: true,
  },
  {
    key: "gold_per_min",
    label: "Oro / minuto",
    unit: "oro/min",
    positive: true,
  },
];
export function EvolutionView({ data, openMatch }: ViewProps) {
  const [filters, setFilters] = useWorkspaceState("evolution.filters", {
    champion: "all",
    patch: "all",
    size: 10,
    metric: "cs_per_min",
    mode: "median",
  });
  const { champion, patch, size, metric, mode } = filters;
  const setChampion = (champion: string) =>
    setFilters((old) => ({ ...old, champion }));
  const setPatch = (patch: string) => setFilters((old) => ({ ...old, patch }));
  const setSize = (size: number) =>
    setFilters((old) => ({ ...old, size: size as typeof old.size }));
  const setMetric = (metric: string) =>
    setFilters((old) => ({ ...old, metric: metric as typeof old.metric }));
  const setMode = (mode: "mean" | "median") =>
    setFilters((old) => ({ ...old, mode }));
  const all = eligible(data.matches, trainingRole(data.context));
  const matches = all.filter(
    (m) =>
      (champion === "all" || m.champion === champion) &&
      (patch === "all" || m.patch === patch),
  );
  const comparison = compareWindows(matches, size);
  const stats = cohortStats(matches);
  const selected = metrics.find((m) => m.key === metric)!;
  const chart = matches
    .slice(0, 40)
    .reverse()
    .map((m, i) => ({
      index: i + 1,
      value:
        typeof m[metric] === "number"
          ? m[metric]
          : (m.metrics?.[metric] ?? null),
      id: m.match_id,
      champion: m.champion,
      date: date(m.game_start_timestamp),
    }));
  const champions = [...new Set(all.map((m) => m.champion))].sort();
  const patches = [...new Set(all.map((m) => m.patch))].sort().reverse();
  return (
    <>
      <Heading
        eyebrow="EL PROGRESO NECESITA PERSPECTIVA"
        title="Observa tu evolución"
        description="Compara bloques distintos, revisa la muestra y encuentra las partidas que explican el cambio."
      />
      <Panel className="evolution-filters">
        <select
          aria-label="Campeón de evolución"
          value={champion}
          onChange={(e) => setChampion(e.target.value)}
        >
          <option value="all">Todos los campeones</option>
          {champions.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select
          aria-label="Parche de evolución"
          value={patch}
          onChange={(e) => setPatch(e.target.value)}
        >
          <option value="all">Todos los parches</option>
          {patches.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
        <div className="segmented">
          {[5, 10, 20].map((n) => (
            <button
              key={n}
              onClick={() => setSize(n)}
              className={size === n ? "active" : ""}
            >
              Bloques de {n}
            </button>
          ))}
        </div>
        <Badge tone="mint">
          {matches.length} {roleLabel(trainingRole(data.context))} elegibles
        </Badge>
      </Panel>
      <div className="cohort-explainer">
        <Layers3 size={19} />
        <div>
          <strong>Dos bloques. Ninguna partida repetida.</strong>
          <p>
            Últimas {comparison.current.n} frente a las {comparison.reference.n}{" "}
            anteriores con los mismos filtros. Mismo jugador, población visible.
          </p>
        </div>
        <Badge>Sin solapamiento</Badge>
      </div>
      <Panel>
        <PanelTitle
          title="¿Qué está cambiando?"
          subtitle="Las variaciones describen este historial; no prueban el efecto de un ejercicio."
          action={
            <div className="segmented">
              <button
                className={mode === "median" ? "active" : ""}
                onClick={() => setMode("median")}
              >
                Mediana
              </button>
              <button
                className={mode === "mean" ? "active" : ""}
                onClick={() => setMode("mean")}
              >
                Media
              </button>
            </div>
          }
        />
        <div className="comparison-table">
          <div className="comparison-head">
            <span>MÉTRICA</span>
            <span>
              BLOQUE ANTERIOR<small>{comparison.reference.n} partidas</small>
            </span>
            <span>
              BLOQUE RECIENTE<small>{comparison.current.n} partidas</small>
            </span>
            <span>CAMBIO</span>
          </div>
          {metrics.map((m) => {
            const c = comparison.current.metrics[m.key];
            const r = comparison.reference.metrics[m.key];
            const cv = c?.[mode];
            const rv = r?.[mode];
            const delta =
              typeof cv === "number" && typeof rv === "number" ? cv - rv : null;
            return (
              <button
                className={`comparison-row ${metric === m.key ? "selected" : ""}`}
                key={m.key}
                onClick={() => setMetric(m.key)}
              >
                <strong>{m.label}</strong>
                <span>
                  {number(rv)}
                  <small>n = {r?.n || 0}</small>
                </span>
                <span>
                  {number(cv)}
                  <small>n = {c?.n || 0}</small>
                </span>
                <span
                  className={
                    delta === null || delta === 0
                      ? "muted"
                      : delta > 0 === m.positive
                        ? "mint"
                        : "gold"
                  }
                >
                  {signed(delta, 2)}
                  <small>{m.unit}</small>
                </span>
              </button>
            );
          })}
        </div>
        {comparison.reference.n < size && (
          <div className="inline-note">
            <Info size={14} />
            <p>
              El bloque anterior está incompleto ({comparison.reference.n}/
              {size}). Amplía el historial o usa un bloque más pequeño antes de
              interpretar cambios.
            </p>
          </div>
        )}
      </Panel>
      <Panel>
        <PanelTitle
          title={selected.label}
          subtitle="Partidas en orden cronológico. Haz clic en un punto para abrir el detalle."
          action={<Badge>Últimas {chart.length}</Badge>}
        />
        {chart.length ? (
          <div className="chart-container large">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={chart}
                margin={{ top: 15, right: 20, left: -10, bottom: 10 }}
                onClick={(state) => {
                  if (state?.activeLabel) {
                    const point = chart.find(
                      (p) => p.index === Number(state.activeLabel),
                    );
                    if (point) openMatch(point.id);
                  }
                }}
              >
                <CartesianGrid
                  stroke="#26313d"
                  vertical={false}
                  strokeDasharray="3 5"
                />
                <XAxis
                  dataKey="index"
                  axisLine={false}
                  tickLine={false}
                  tick={axisStyle}
                />
                <YAxis axisLine={false} tickLine={false} tick={axisStyle} />
                <Tooltip
                  {...chartTooltip}
                  formatter={(v) => [number(Number(v), 2), selected.unit]}
                  labelFormatter={(i) => {
                    const p = chart.find((x) => x.index === Number(i));
                    return p ? `${p.champion} · ${p.date}` : `Partida ${i}`;
                  }}
                />
                <Line
                  type="linear"
                  dataKey="value"
                  stroke="#82ceb8"
                  strokeWidth={2}
                  dot={{ r: 3, fill: "#10232b", stroke: "#82ceb8" }}
                  connectNulls={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <Empty
            icon={<BarChart3 />}
            title="Todavía no hay puntos que comparar"
            description="Importa partidas o cambia los filtros para consultar la evolución."
          />
        )}
      </Panel>
      <div className="detail-two-columns">
        <Panel>
          <PanelTitle
            title="Supervivencia tardía"
            subtitle="Tasas agregadas con sus minutos de exposición."
          />
          <div className="late-death-stats">
            <div>
              <span>DESDE EL MINUTO 20</span>
              <strong>
                {number(stats.death_rates.post20, 2)}
                <small>muertes / 10 min</small>
              </strong>
            </div>
            <div>
              <span>DESPUÉS DEL MINUTO 14</span>
              <strong>
                {number(stats.death_rates.post14, 2)}
                <small>muertes / 10 min</small>
              </strong>
            </div>
          </div>
          <p className="muted">
            Se divide el total de muertes de la fase entre sus minutos
            disponibles. La exposición incluye el tiempo de respawn. Una partida
            sin timeline válido no participa en esta tasa.
          </p>
        </Panel>
        <Panel>
          <PanelTitle
            title="La composición importa"
            subtitle="Revisa qué población respalda la comparación."
          />
          <div className="sample-detail">
            <div>
              <span>Partidas en el historial filtrado</span>
              <strong>{matches.length}</strong>
            </div>
            <div>
              <span>Con timeline válido para eventos</span>
              <strong>
                {matches.filter((m) => m.timeline_available).length}
              </strong>
            </div>
            <div>
              <span>Campeones representados</span>
              <strong>{new Set(matches.map((m) => m.champion)).size}</strong>
            </div>
            <div>
              <span>Parches representados</span>
              <strong>
                {[...new Set(matches.map((m) => m.patch))].join(" · ") || "—"}
              </strong>
            </div>
          </div>
          <p className="muted">
            Si cambia el campeón o el parche entre bloques, parte de la
            variación puede proceder de esa composición.
          </p>
        </Panel>
      </div>
    </>
  );
}
