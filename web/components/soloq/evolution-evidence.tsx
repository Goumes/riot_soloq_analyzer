"use client";
import { useId, useRef } from "react";
import { ArrowRight, BarChart3, Info } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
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
import {
  evolutionBlockDates,
  prepareEvolutionScope,
  type EvolutionFilters,
} from "@/lib/domain/evolution-scope";
import { CoachReviewAction } from "./coach-review-action";
import {
  axisStyle,
  Badge,
  ChartGradient,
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
function blockDates(matches: Parameters<typeof evolutionBlockDates>[0]) {
  const range = evolutionBlockDates(matches);
  if (!range) return null;
  const start = date(range.from);
  const end = date(range.through);
  return start === end ? start : `${start} – ${end}`;
}

export function EvolutionEvidence({
  model,
  filters,
  update,
  openMatch,
  navigate,
  title,
  explanation,
}: {
  model: ReturnType<typeof evolutionModel>;
  filters: EvolutionFilters;
  update: (values: Partial<EvolutionFilters>) => void;
  openMatch: ViewProps["openMatch"];
  navigate: ViewProps["navigate"];
  title?: string;
  explanation?: string;
}) {
  const { goal, selected, comparison, matches } = model;
  const { uncertainty } = comparison;
  const metricSelector = useRef<HTMLSelectElement>(null);
  const gradient = useId();
  const trajectory = metricTrajectory(matches, selected);
  const chart = trajectory.points;
  const start = goal?.after_game_start_timestamp;
  const firstPractice =
    start != null && chart[0]?.match.game_start_timestamp <= start
      ? chart.find((point) => point.match.game_start_timestamp > start)
      : undefined;
  const previousLabel = goal ? "Línea base" : "Bloque anterior";
  const currentLabel = goal ? "Durante el objetivo" : "Bloque reciente";
  const previousDates = blockDates(comparison.previousMatches);
  const currentDates = blockDates(comparison.currentMatches);
  const roundedChange =
    comparison.delta === null ? null : Number(comparison.delta.toFixed(2));
  const directionNote =
    comparison.enough &&
    !comparison.mixed &&
    selected.direction !== "context" &&
    roundedChange !== null &&
    (roundedChange === 0
      ? "El indicador se mantuvo estable en esta muestra."
      : roundedChange > 0 === (selected.direction === "up")
        ? "El indicador se movió en la dirección buscada en esta muestra."
        : "El indicador se alejó de la dirección buscada en esta muestra.");
  const cases = [
    { label: previousLabel, example: comparison.examples.previous },
    { label: currentLabel, example: comparison.examples.current },
  ];
  const examples = cases.flatMap(({ example }) => (example ? [example] : []));
  const evolutionScope = prepareEvolutionScope(model, filters);
  const formatValue = (value: number) => `${number(value, 2)} ${selected.unit}`;
  const openEvidence = (matchId: string) =>
    openMatch(matchId, goal ? { goalId: goal.id } : undefined);
  return (
    <>
      <Panel className="evolution-comparison">
        <PanelTitle
          title={
            title ||
            (goal ? "Indicadores para este objetivo" : "Contexto general")
          }
          subtitle={
            explanation ||
            "Los indicadores se calculan con los datos guardados de esta cuenta."
          }
        />
        <Field label="Indicador que quieres explorar">
          <select
            ref={metricSelector}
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
                    goal
                      ? (goal.after_game_start_timestamp ?? null)
                      : undefined,
                  );
                  return (
                    <button
                      key={metric.id}
                      onClick={() => {
                        update({ metric: metric.id });
                        metricSelector.current?.focus();
                      }}
                      className="evolution-metric"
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
        <div
          className="evolution-values"
          role="group"
          aria-label={selected.label}
        >
          <div>
            <span>{previousLabel}</span>
            <strong>
              {comparison.previous.value === null
                ? "Sin datos"
                : formatValue(comparison.previous.value)}
            </strong>
            <small>
              {comparison.previous.n} de {comparison.previousMatches.length}{" "}
              partidas con datos
            </small>
            {previousDates && <small>{previousDates}</small>}
          </div>
          <ArrowRight aria-hidden="true" size={20} />
          <div>
            <span>{currentLabel}</span>
            <strong>
              {comparison.current.value === null
                ? "Sin datos"
                : formatValue(comparison.current.value)}
            </strong>
            <small>
              {comparison.current.n} de {comparison.currentMatches.length}{" "}
              partidas con datos
            </small>
            {currentDates && <small>{currentDates}</small>}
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
                ? "Aún faltan partidas con datos"
                : selected.unit}
            </small>
            {directionNote && <small>{directionNote}</small>}
          </div>
        </div>
        <div className="inline-note">
          <Info size={16} />
          <p>
            {goal?.after_game_start_timestamp != null
              ? "La línea base termina al iniciar el objetivo. Comparamos con las partidas más recientes jugadas desde entonces. "
              : ""}
            {comparison.reason}
          </p>
        </div>
        {comparison.provenance &&
          comparison.previous.n + comparison.current.n > 0 && (
            <small aria-label="Procedencia de la comparación">
              {comparison.provenance.source === "timeline"
                ? "Cronología"
                : "Marcador"}
              {" · "}
              {comparison.provenance.definition}
              {comparison.provenance.normalization.length > 0 &&
                ` · Normalización ${comparison.provenance.normalization.join(", ")}`}
              {comparison.provenance.unknown > 0 &&
                ` · Normalización desconocida en ${comparison.provenance.unknown} partidas`}
            </small>
          )}
        {uncertainty && (
          <div
            className="inline-note"
            role="note"
            aria-label="Estimación por sesiones"
          >
            <Info size={16} aria-hidden="true" />
            {uncertainty.status === "available" ? (
              <p>
                <strong>Estimación por sesiones</strong>{" "}
                {signed(uncertainty.estimate, 5)} {uncertainty.unit}. Intervalo
                de confianza al{" "}
                {number(uncertainty.interval.confidence_level * 100)} % de{" "}
                {number(uncertainty.interval.lower, 5)} a{" "}
                {number(uncertainty.interval.upper, 5)} {uncertainty.unit}.
                <br />
                {uncertainty.previous_sessions} sesiones en el bloque anterior y{" "}
                {uncertainty.current_sessions} en el reciente. Cada sesión
                aporta la mediana de sus partidas.
                <br />
                {uncertainty.method_label} {uncertainty.limitations}
              </p>
            ) : (
              <p>
                <strong>
                  Evidencia insuficiente para estimar por sesiones.
                </strong>{" "}
                {uncertainty.reason}
              </p>
            )}
          </div>
        )}
        {selected.numerator && (
          <p className="evolution-context-note">
            Tiempo de juego usado en el cálculo:{" "}
            {number(comparison.previous.exposureMinutes)} minutos en el bloque
            anterior y {number(comparison.current.exposureMinutes)} en el
            reciente.
          </p>
        )}
        <details className="disclosure">
          <summary>Cómo leer estos valores y de dónde salen</summary>
          <p>
            {selected.timeline
              ? "Calculamos este indicador con cronologías comprobadas de las partidas de esta cuenta."
              : "Calculamos este indicador con los resúmenes de las partidas de esta cuenta."}
          </p>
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
      {examples.length > 0 && (
        <Panel className="evolution-match-comparison">
          <PanelTitle
            title="Comparar dos partidas"
            subtitle="Abre la partida con el valor más cercano al resumen de cada bloque para ver de dónde sale el dato. Dos casos ayudan a formular una pregunta para revisar."
          />
          <ul
            className="evolution-case-list"
            aria-label="Partidas de la comparación"
          >
            {cases.map(({ label, example }) => (
              <li key={label}>
                <span className="evolution-case-block">{label}</span>
                {example ? (
                  <button
                    id={`review-case-${goal?.id ?? "general"}-${selected.id}-${example.match.match_id}`}
                    className="evolution-case-button"
                    onClick={() => openEvidence(example.match.match_id)}
                  >
                    <span>
                      <strong>{formatValue(example.value)}</strong>
                      <span>{matchReferenceLabel(example.match)}</span>
                      <small>Parche {example.match.patch}</small>
                    </span>
                    <span className="evolution-case-action">
                      Abrir partida <ArrowRight size={16} aria-hidden="true" />
                    </span>
                  </button>
                ) : (
                  <p>Falta una partida de este bloque con un valor válido.</p>
                )}
              </li>
            ))}
          </ul>
          {evolutionScope && (
            <CoachReviewAction
              goal={goal ?? undefined}
              matchIds={evolutionScope.example_ids}
              navigate={navigate}
              label="Explicar estas dos partidas con el coach"
              evolutionScope={evolutionScope}
              question={`Explícame «${selected.label}» en la comparación adjunta${goal ? ` para mi objetivo «${goal.focus}»` : ""}. ¿Qué debería mirar al abrir estas partidas? Dime qué puedo comprobar en mi próxima sesión y qué requiere más evidencia.`}
            />
          )}
        </Panel>
      )}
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
              className="chart-container evolution-chart league-plot"
              role="img"
              aria-label={`Evolución de ${selected.label}. Los mismos valores están disponibles en la lista inferior.`}
            >
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={chart}
                  margin={{ top: 18, right: 18, left: 0, bottom: 10 }}
                  onClick={(state) => {
                    const point = chart.find(
                      (point) => point.index === Number(state?.activeLabel),
                    );
                    if (point?.value != null)
                      openEvidence(point.match.match_id);
                  }}
                >
                  <ChartGradient id={gradient} color="#72ddc9" />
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
                    minTickGap={25}
                    tickFormatter={(index) => {
                      const point = chart.find(
                        (entry) => entry.index === index,
                      );
                      return point
                        ? date(point.match.game_start_timestamp)
                        : "";
                    }}
                  />
                  <YAxis
                    width={47}
                    axisLine={false}
                    tickLine={false}
                    tick={axisStyle}
                  />
                  {firstPractice && (
                    <ReferenceLine
                      x={firstPractice.index}
                      stroke="#e4bd77"
                      strokeDasharray="4 4"
                    />
                  )}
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
                  <Area
                    type="linear"
                    dataKey="value"
                    stroke="#72ddc9"
                    fill={`url(#${gradient})`}
                    baseValue="dataMin"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: "#10232b", stroke: "#72ddc9" }}
                    activeDot={{ r: 5, stroke: "#10232b", strokeWidth: 2 }}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            {firstPractice && (
              <div className="chart-legend">
                <span>
                  <i className="gold" /> Primera partida del objetivo
                </span>
              </div>
            )}
          </details>
        ) : (
          <Empty
            icon={<BarChart3 />}
            title={
              trajectory.valid === 1
                ? "Una sola medición todavía no marca una tendencia"
                : "Este indicador todavía no tiene datos fiables"
            }
            description={
              selected.phaseStart
                ? `Para dibujar la tendencia hacen falta al menos dos partidas con cronología comprobada que hayan pasado del minuto ${selected.phaseStart / 60}.`
                : selected.timeline
                  ? "Para dibujar la tendencia hacen falta al menos dos partidas con este dato en una cronología comprobada."
                  : "La tendencia aparecerá cuando tu historial incluya al menos dos partidas con este dato."
            }
          />
        )}
        {chart.length > 0 && (
          <details className="disclosure" open={chart.length <= 5}>
            <summary>Ver las partidas y sus valores ({chart.length})</summary>
            <ul className="evolution-evidence-list">
              {[...chart].reverse().map((point) => (
                <li key={point.match.match_id}>
                  <button
                    id={`review-point-${goal?.id ?? "general"}-${selected.id}-${point.match.match_id}`}
                    onClick={() => openEvidence(point.match.match_id)}
                  >
                    <span>{matchReferenceLabel(point.match)}</span>
                    <strong>
                      {point.value === null
                        ? "Sin dato"
                        : `${number(point.value, 2)} ${selected.unit}`}
                    </strong>
                    <ArrowRight size={16} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </Panel>
    </>
  );
}
