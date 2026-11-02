"use client";
import { ArrowRight, BarChart3, Info } from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  metricComparison,
  metricTrajectory,
  type evolutionModel,
} from "@/lib/domain/evolution";
import { matchReferenceLabel } from "@/lib/domain/coach-references";
import type { Workspace } from "@/lib/domain/workspace";
import {
  axisStyle,
  Badge,
  chartTooltip,
  date,
  Empty,
  Field,
  number,
  Panel,
  PanelTitle,
  signed,
  type ViewProps,
} from "./shared";
type Filters = NonNullable<Workspace["evolution.filters"]>;
export function EvolutionEvidence({
  model,
  filters,
  update,
  openMatch,
}: {
  model: ReturnType<typeof evolutionModel>;
  filters: Filters;
  update: (values: Partial<Filters>) => void;
  openMatch: ViewProps["openMatch"];
}) {
  const { goal, selected, comparison, matches } = model;
  const trajectory = metricTrajectory(matches, selected);
  const chart = trajectory.points;
  return (
    <>
      <Panel className="evolution-comparison">
        <PanelTitle
          title={
            goal && model.plan?.metrics.length
              ? "Indicadores para este objetivo"
              : "Contexto general"
          }
          subtitle={
            goal && !model.plan?.metrics.length
              ? "Este objetivo se sigue revisando decisiones. Estos indicadores generales aportan contexto y no miden esa habilidad."
              : model.plan?.inferred
                ? "Incluye indicadores relacionados con el contenido del objetivo. Puedes cambiar lo que mides en el plan; no equivalen a comprobar la habilidad."
                : "Los indicadores se calculan con los datos guardados de esta cuenta."
          }
        />
        <Field label="Indicador que quieres explorar">
          <select
            value={selected.id}
            onChange={(event) => update({ metric: event.target.value })}
          >
            {model.metrics.map((metric) => (
              <option value={metric.id} key={metric.id}>
                {metric.label}
              </option>
            ))}
          </select>
        </Field>
        {model.metrics.length > 1 && (
          <details className="disclosure">
            <summary>
              Ver los otros indicadores ({model.metrics.length - 1})
            </summary>
            <div
              className="evolution-metric-list"
              role="group"
              aria-label="Indicadores de evolución"
            >
              {model.metrics
                .filter((metric) => metric.id !== selected.id)
                .map((metric) => {
                  const value = metricComparison(
                    matches,
                    metric,
                    filters.size,
                    filters.mode,
                    goal?.after_game_start_timestamp ?? undefined,
                  );
                  return (
                    <button
                      key={metric.id}
                      aria-pressed={selected.id === metric.id}
                      onClick={() => update({ metric: metric.id })}
                      className={`evolution-metric ${selected.id === metric.id ? "selected" : ""}`}
                    >
                      <span>{metric.label}</span>
                      <strong>
                        {number(value.current.value, 2)}{" "}
                        <small>{metric.unit}</small>
                      </strong>
                      <small>
                        {value.current.n} partidas con este dato
                        {value.current.value === null ? " · no disponible" : ""}
                      </small>
                    </button>
                  );
                })}
            </div>
          </details>
        )}
        <div className="evolution-reading">
          <div>
            <h3>{selected.label}</h3>
            <p>{selected.description}</p>
          </div>
          {!selected.numerator && (
            <div
              className="segmented"
              role="group"
              aria-label="Resumen del indicador"
            >
              {(["median", "mean"] as const).map((mode) => (
                <button
                  key={mode}
                  aria-pressed={filters.mode === mode}
                  className={filters.mode === mode ? "active" : ""}
                  onClick={() => update({ mode })}
                >
                  {mode === "median" ? "Mediana" : "Media"}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="evolution-values">
          <div>
            <span>Bloque anterior</span>
            <strong>{number(comparison.previous.value, 2)}</strong>
            <small>
              {comparison.previous.n} de {comparison.previousMatches.length}{" "}
              partidas con datos
            </small>
          </div>
          <ArrowRight aria-hidden="true" size={20} />
          <div>
            <span>Bloque reciente</span>
            <strong>{number(comparison.current.value, 2)}</strong>
            <small>
              {comparison.current.n} de {comparison.currentMatches.length}{" "}
              partidas con datos
            </small>
          </div>
          <div className="evolution-change">
            <span>Cambio observado</span>
            <strong>
              {comparison.delta === null
                ? "Por comprobar"
                : signed(comparison.delta, 2)}
            </strong>
            <small>
              {comparison.delta === null
                ? "Todavía no hay muestra suficiente"
                : selected.unit}
            </small>
          </div>
        </div>
        <div className="inline-note">
          <Info size={16} />
          <p>
            {goal?.after_game_start_timestamp != null
              ? "El bloque reciente sólo incluye partidas posteriores al inicio del objetivo. "
              : ""}
            {comparison.reason}
          </p>
        </div>
        {selected.numerator && (
          <p className="evolution-context-note">
            Tasa conjunta según el tiempo disponible:{" "}
            {number(comparison.previous.exposureMinutes)} minutos en el bloque
            anterior y {number(comparison.current.exposureMinutes)} en el
            reciente.
          </p>
        )}
        <details className="disclosure">
          <summary>Cómo leer estos valores y de dónde salen</summary>
          <p>
            {selected.numerator
              ? "Se suman las muertes y los minutos de todas las partidas con datos de esta fase; no se promedian tasas de partidas con distinta duración."
              : filters.mode === "median"
                ? "La mediana es el valor central de las partidas con datos. Reduce el efecto de una partida excepcional."
                : "La media es la suma de los valores dividida entre las partidas con datos."}{" "}
            Los datos ausentes no cuentan como cero.
          </p>
          <p>
            Los bloques son distintos y no repiten partidas. Las estadísticas no
            demuestran la calidad del posicionamiento, la visión ni el control
            de una oleada sin revisar las jugadas.
          </p>
        </details>
      </Panel>
      <Panel>
        <PanelTitle
          title="La trayectoria, partida a partida"
          subtitle="Selecciona un punto o una partida de la lista para consultar los datos que explican el resultado."
          action={<Badge>{chart.length} partidas</Badge>}
        />
        {trajectory.valid > 1 ? (
          <details
            className="disclosure metric-chart-disclosure"
            open={!trajectory.constant}
            key={`${selected.id}:${trajectory.constant}`}
          >
            <summary>
              {trajectory.constant
                ? `Sin variación: ${number(trajectory.value, 2)} ${selected.unit} en las ${trajectory.valid} partidas con datos. Ver gráfico`
                : "Mostrar u ocultar el gráfico"}
            </summary>
            <div
              className="chart-container evolution-chart"
              role="img"
              aria-label={`Evolución de ${selected.label}. Los mismos valores están disponibles en la lista inferior.`}
            >
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={chart}
                  margin={{ top: 15, right: 15, left: -5, bottom: 10 }}
                  onClick={(state) => {
                    const point = chart.find(
                      (point) => point.index === Number(state?.activeLabel),
                    );
                    if (point) openMatch(point.match.match_id);
                  }}
                >
                  <CartesianGrid
                    stroke="#314150"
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
                    formatter={(value) => [
                      value == null ? "Sin dato" : number(Number(value), 2),
                      selected.unit,
                    ]}
                    labelFormatter={(index) => {
                      const point = chart.find(
                        (point) => point.index === Number(index),
                      );
                      return point
                        ? `${point.match.champion} · ${date(point.match.game_start_timestamp)}`
                        : "";
                    }}
                  />
                  <Line
                    type="linear"
                    dataKey="value"
                    stroke="#84cdb5"
                    strokeWidth={2}
                    dot={{ r: 4, fill: "#10232b", stroke: "#84cdb5" }}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </details>
        ) : (
          <Empty
            icon={<BarChart3 />}
            title={
              trajectory.valid === 1
                ? "Una sola medición todavía no marca una tendencia"
                : "Este indicador todavía no tiene datos fiables"
            }
            description="Conservamos el objetivo y mostramos las partidas disponibles. Añade datos completos o revisa el ejercicio con tus reflexiones; no rellenamos el gráfico con ceros."
          />
        )}
        <details className="disclosure" open={chart.length <= 5}>
          <summary>Ver las partidas y sus valores ({chart.length})</summary>
          <ul className="evolution-evidence-list">
            {[...chart].reverse().map((point) => (
              <li key={point.match.match_id}>
                <button onClick={() => openMatch(point.match.match_id)}>
                  <span>{matchReferenceLabel(point.match)}</span>
                  <strong>
                    {point.value === null
                      ? "Sin dato"
                      : `${number(point.value, 2)} ${selected.unit}`}
                  </strong>
                  <ArrowRight size={16} />
                </button>
              </li>
            ))}
          </ul>
        </details>
      </Panel>
    </>
  );
}
