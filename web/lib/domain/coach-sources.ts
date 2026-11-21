const moba = "https://www.mobatrainer.com/lol/";
const riot = "https://www.leagueoflegends.com/es-es/news/game-updates/";

export const COACH_GUIDES = {
  waves: [
    {
      name: "Control de oleadas · MOBA Trainer",
      url: moba + "wave-management-in-league",
      author: "Revisado por Vlad «Saviour» Dvoretskiy (Challenger)",
      application:
        "Decide si conviene retener, acumular o estrellar la oleada según el coste de abandonar la línea y la jugada que tienes disponible. Comprueba en repetición la posición y el tamaño de la próxima oleada.",
    },
    {
      name: "Prioridad de Mid · Sjorry",
      url: "https://www.mid.coach/blog/pushing-is-winning",
      author: "Sjorry, coach de Mid y Challenger",
      application:
        "Tras empujar, compara volver a base según recursos, rotar a una jugada visible o aplicar presión local. Poder moverte no implica que haya una rotación que merezca el coste.",
    },
  ],
  fights: [
    {
      name: "Cuándo iniciar una pelea · MOBA Trainer",
      url: moba + "how-to-force-fights-in-league",
      author: "Revisado por Vlad «Saviour» Dvoretskiy (Challenger)",
      application:
        "Antes de entrar, comprueba qué aliados llegan, qué recursos clave importan y qué puedes conseguir si ganas. Para estudiar la causa, separa la decisión de entrar de lo que ocurrió tras entrar.",
    },
    {
      name: "Posicionamiento en línea y peleas · MOBA Trainer",
      url: moba + "how-to-position-in-league",
      author: "Revisado por Vlad «Saviour» Dvoretskiy (Challenger)",
      application:
        "Reconstruye quién podía alcanzarte y desde dónde antes de avanzar. Distingue alcance, flancos y habilidades vistas de las amenazas que sólo podías sospechar.",
    },
  ],
  vision: [
    {
      name: "Visión y decisiones de Support · MOBA Trainer",
      url: moba + "how-to-play-support",
      author: "Revisado por Vlad «Saviour» Dvoretskiy (Challenger)",
      application:
        "Juzga un guardián por la ruta y el riesgo que tenía que cubrir. Revisa con quién podías entrar a colocar visión y qué decisiones cambiaban con esa información.",
    },
  ],
  jungle: [
    {
      name: "Decisiones de Jungla · MOBA Trainer",
      url: moba + "how-to-jungle",
      author: "Revisado por Vlad «Saviour» Dvoretskiy (Challenger)",
      application:
        "Antes de interrumpir la ruta de campamentos, contrasta estado de oleada, recursos de la línea, posición probable del rival y coste de tiempo. Revisa una jugada fallida y una que sí compensó.",
    },
    {
      name: "Cuándo rotar desde Mid · Sjorry",
      url: "https://www.mid.coach/blog/roaming-guide",
      author: "Sjorry, coach de Mid y Challenger",
      application:
        "Antes de comprometer una rotación, mira la línea destino y compara la oportunidad con lo que cedes en Mid. Revisa la decisión con la información visible en ese momento.",
    },
  ],
  objectives: [
    {
      name: "Prioridad de objetivos · MOBA Trainer",
      url: moba + "objective-priority-in-league",
      author: "Revisado por Vlad «Saviour» Dvoretskiy (Challenger)",
      application:
        "Compara disputar, ceder y sacar algo en el otro lado. Usa prioridades de líneas, tiempo para llegar y amenazas visibles para distinguir un error de preparación de una mala decisión al llegar.",
    },
  ],
  review: [
    {
      name: "Broken by Concept · We Teach League",
      url: "https://weteachleague.com/podcast/",
      author: "Coach Curtis y Nathan Mott, con invitados",
      application:
        "Usa sus conversaciones públicas como referencia de proceso. En esta app, revisa la decisión con la información de aquel momento, busca un caso comparable y acuerda una regla observable que después se pueda revisar.",
    },
  ],
} as const;

export const COACH_RESEARCH_TOPICS = [
  "waves",
  "fights",
  "vision",
  "jungle",
  "objectives",
  "review",
  "patch",
] as const;

export type CoachResearchTopic = (typeof COACH_RESEARCH_TOPICS)[number];

export const RIOT_NEWS = riot;
export const riotPatchPath =
  /^\/es-es\/news\/game-updates\/(?:league-of-legends-)?patch-\d{2}-\d{1,2}-notes\/$/;

const guideNames = new Map<string, string>(
  Object.values(COACH_GUIDES)
    .flatMap((sources) => [...sources])
    .map(({ url, name }) => [url, name]),
);

export function coachingSourceName(href: string) {
  const guide = guideNames.get(href);
  if (guide) return guide;
  if (!href.startsWith(riot)) return undefined;
  const url = new URL(href);
  if (
    url.href === href &&
    !url.search &&
    !url.hash &&
    riotPatchPath.test(url.pathname)
  ) {
    const patch = url.pathname.match(/patch-(\d{2})-(\d{1,2})/)!;
    return `Notas de Riot · ${patch[1]}.${patch[2]}`;
  }
  return undefined;
}
