import { decisionWindow } from "@/lib/domain/decision-review";
import type { MatchDetail } from "@/lib/domain/types";
import type { ReviewPoint } from "@/lib/domain/chat";
import { clock } from "./shared";

export function questionAt(match: MatchDetail, seconds: number) {
  const window = decisionWindow(match, { seconds }, false);
  const gold = window.before?.player?.current_gold;
  const last = window.events.findLast((e) =>
    [
      "WARD_PLACED",
      "CHAMPION_KILL",
      "BUILDING_KILL",
      "ELITE_MONSTER_KILL",
    ].includes(e.type ?? ""),
  );
  if (last?.type === "BUILDING_KILL")
    return "Cayó una estructura. ¿Por qué ruta podías recoger la siguiente oleada?";
  if (last?.type === "ELITE_MONSTER_KILL")
    return "Ya se había tomado un objetivo. ¿Podías aprovechar para comprar o convenía empujar?";
  if (last?.type === "CHAMPION_KILL") {
    if (last.victim_participant_id === match.participant_id)
      return "Tras caer, ¿qué zona te convenía cubrir al volver al mapa?";
    if (last.killer_participant_id === match.participant_id)
      return "Tras conseguir la baja, ¿te convenía seguir presionando o volver a base?";
    return "Tras la pelea, ¿quién podía cubrirte si avanzabas?";
  }
  if (last?.type === "WARD_PLACED")
    return "Se colocó un guardián. ¿Qué ruta podías comprobar antes de avanzar?";
  if (
    window.events.some(
      (e) =>
        e.type === "ITEM_PURCHASED" &&
        e.participant_id === match.participant_id,
    )
  )
    return "Acababas de comprar. ¿Qué ruta te permitía volver sin perder la siguiente oleada?";
  if (typeof gold === "number" && gold >= 900)
    return (
      "Tenías " +
      gold +
      " de oro en la última muestra. ¿Podías volver a base sin perder la oleada?"
    );
  if (window.before?.player?.cs != null)
    return "¿Hacia dónde iba la oleada y cuánto te costaba salir de línea?";
  return "¿Qué querías conseguir y qué rival te preocupaba?";
}

export function DecisionReview({
  match,
  point,
}: {
  match: MatchDetail;
  point: ReviewPoint;
}) {
  const evidence = decisionWindow(match, point, false);
  const sample = evidence.before;
  return (
    <details>
      <summary>¿En qué se apoya esta pregunta?</summary>
      {sample ? (
        <p>
          La partida registra tu situación a {clock(sample.timestamp_seconds)},
          unos {Math.round(-sample.offset_seconds)} s antes. Tu posición pudo
          cambiar.
          {sample.player?.current_gold != null &&
            " Tenías " + sample.player.current_gold + " de oro."}
        </p>
      ) : (
        <p>
          No podemos comprobar tu posición antes de este instante. Puedes contar
          lo que recuerdas.
        </p>
      )}
      {evidence.events.some(
        (e) =>
          e.type === "ITEM_PURCHASED" &&
          e.participant_id === match.participant_id,
      ) && <p>Habías comprado en el último minuto y medio.</p>}
      {evidence.events
        .filter((e) =>
          [
            "WARD_PLACED",
            "CHAMPION_KILL",
            "BUILDING_KILL",
            "ELITE_MONSTER_KILL",
          ].includes(e.type ?? ""),
        )
        .map((e, i) => (
          <p key={i}>
            {clock(e.timestamp_seconds)} ·{" "}
            {e.type === "ELITE_MONSTER_KILL"
              ? "Se tomó un objetivo"
              : e.type === "BUILDING_KILL"
                ? "Cayó una estructura"
                : e.type === "WARD_PLACED"
                  ? "Se colocó un guardián"
                  : "Cayó un campeón"}
          </p>
        ))}
      <p>Para comparar con el resultado, escribe «Veamos qué pasó».</p>
    </details>
  );
}
