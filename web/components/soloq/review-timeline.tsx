"use client";
import { useState } from "react";
import {
  ChevronRight,
  Download,
  Flag,
  Info,
  Search,
  Skull,
  Swords,
} from "lucide-react";
import { reviewEventEvidence } from "@/lib/domain/event-evidence";
import { gameEventLabel } from "@/lib/domain/coach-references";
import type {
  MatchSummary,
  MatchDetail,
  TimelineEvent,
} from "@/lib/domain/types";
import { Badge, Panel, PanelTitle, clock, Empty, signed } from "./shared";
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
export function TimelinePanel({
  match,
  selectedTime,
  onSelect,
  busy,
}: {
  match: MatchDetail;
  selectedTime: number | null;
  onSelect: (n: number, event?: string) => void;
  busy: boolean;
}) {
  const [filter, setFilter] = useState("important");
  const [query, setQuery] = useState("");
  const timeline = match.timeline;
  const { timeline: reviewTimeline, reason } = reviewEventEvidence(match);
  const excludedTimeline = reason !== null && reason !== "missing";
  const deaths = reviewTimeline?.player_deaths ?? [];
  const sequences = reviewTimeline?.review_sequences ?? [];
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
          subtitle="Elige un momento para revisarlo con el Coach."
          action={<Badge>{filtered.length} eventos</Badge>}
        />
        <div className="timeline-filters">
          <div className="segmented">
            <button
              aria-pressed={filter === "important"}
              onClick={() => setFilter("important")}
              className={filter === "important" ? "active" : ""}
            >
              Claves
            </button>
            <button
              aria-pressed={filter === "deaths"}
              onClick={() => setFilter("deaths")}
              className={filter === "deaths" ? "active" : ""}
            >
              Mis muertes
            </button>
            <button
              aria-pressed={filter === "purchases"}
              onClick={() => setFilter("purchases")}
              className={filter === "purchases" ? "active" : ""}
            >
              Mis compras
            </button>
            <button
              aria-pressed={filter === "all"}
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
        {excludedTimeline && (
          <p role="status">
            Cronología sin verificar. Solo se usará el minuto que elijas.
          </p>
        )}
        <div className="timeline-events">
          {filtered.slice(0, 300).map((e) => (
            <button
              key={e.event_id}
              className={`timeline-event ${e.victim_participant_id === match.participant_id ? "death" : ""} ${selectedTime === Math.floor(e.timestamp_seconds) ? "selected" : ""}`}
              disabled={busy}
              onClick={() =>
                onSelect(
                  Math.floor(e.timestamp_seconds),
                  reviewTimeline ? e.event_id : undefined,
                )
              }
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
      <details>
        <summary>Muertes y secuencias tras una ventaja</summary>{" "}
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
                disabled={busy}
                onClick={() =>
                  onSelect(Math.floor(d.timestamp_seconds), d.event_id)
                }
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
                disabled={busy}
                onClick={() => {
                  const seconds = Math.floor(s.start_seconds);
                  const event = reviewTimeline?.events.find(
                    (e) =>
                      s.anchor_event_ids.includes(e.event_id) &&
                      Math.floor(e.timestamp_seconds) === seconds,
                  );
                  onSelect(seconds, event?.event_id);
                }}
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
      </details>
    </>
  );
}
