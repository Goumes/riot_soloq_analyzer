"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Copy, Link2, LoaderCircle } from "lucide-react";
import { api } from "@/lib/client/api";
import {
  coachTextParts,
  gameEventLabel,
  matchReferenceLabel,
  momentTime,
  readableCoachText,
  referenceHref,
  type CoachReference,
  type ReferenceMap,
} from "@/lib/domain/coach-references";
import { Badge, Button, Modal, number, signed, type ViewProps } from "./shared";

const References = createContext<{
  refs: ReferenceMap;
  knownIds: string[];
  open: (id: string) => void;
}>({ refs: {}, knownIds: [], open: () => {} });

export function CoachReferences({
  data,
  texts,
  openMatch,
  navigate,
  children,
}: Pick<ViewProps, "data" | "openMatch" | "navigate"> & {
  texts: { text: string; streaming?: boolean }[];
  children: ReactNode;
}) {
  const [resolved, setResolved] = useState<ReferenceMap>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const cache = useRef<ReferenceMap>({});
  const base = useMemo<ReferenceMap>(
    () =>
      Object.fromEntries([
        ...data.matches.map(
          (match) =>
            [
              match.match_id,
              {
                id: match.match_id,
                kind: "match",
                label: matchReferenceLabel(match),
                match,
              },
            ] as const,
        ),
        ...(data.context?.active_goals ?? []).map(
          (goal) =>
            [
              goal.id,
              { id: goal.id, kind: "goal", label: goal.focus, goal },
            ] as const,
        ),
      ]),
    [data.matches, data.context],
  );
  const knownIds = Object.keys(base);
  const ids = [
    ...new Set(
      texts.flatMap((item) =>
        coachTextParts(item.text, knownIds, item.streaming).flatMap((part) =>
          part.referenceId ? [part.referenceId] : [],
        ),
      ),
    ),
  ];
  const key = JSON.stringify(ids);
  useEffect(() => {
    const controller = new AbortController();
    const wanted = (JSON.parse(key) as string[]).filter(
      (id) => !Object.hasOwn(base, id) && !Object.hasOwn(cache.current, id),
    );
    if (!wanted.length) return;
    async function load() {
      try {
        for (let start = 0; start < wanted.length; start += 100) {
          const result = await api<{ references: CoachReference[] }>(
            "/api/coach/references",
            {
              method: "POST",
              body: JSON.stringify({ ids: wanted.slice(start, start + 100) }),
              signal: controller.signal,
            },
          );
          if (controller.signal.aborted) return;
          const refs = Object.fromEntries(
            result.references.map((ref) => [ref.id, ref]),
          );
          cache.current = { ...cache.current, ...refs };
          setResolved((current) => ({ ...current, ...refs }));
        }
      } catch {
        if (!controller.signal.aborted)
          setFailed((current) => ({
            ...current,
            ...Object.fromEntries(
              wanted
                .filter((id) => !Object.hasOwn(cache.current, id))
                .map((id) => [id, true]),
            ),
          }));
      }
    }
    // Coalesce new references while a response streams without querying on every token.
    const timer = setTimeout(() => void load(), 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key, base]);

  async function retry(id: string) {
    setFailed((current) => ({ ...current, [id]: false }));
    try {
      const result = await api<{ references: CoachReference[] }>(
        "/api/coach/references",
        { method: "POST", body: JSON.stringify({ ids: [id] }) },
      );
      const refs = Object.fromEntries(
        result.references.map((ref) => [ref.id, ref]),
      );
      cache.current = { ...cache.current, ...refs };
      setResolved((current) => ({ ...current, ...refs }));
    } catch {
      setFailed((current) => ({ ...current, [id]: true }));
    }
  }
  // A model-supplied ID such as "constructor" cannot resolve through Object.prototype.
  const refs: ReferenceMap = Object.assign(Object.create(null), resolved, base);
  return (
    <References.Provider
      value={{
        refs,
        knownIds,
        open: (id) => {
          setSelected(id);
          if (!refs[id] && failed[id]) void retry(id);
        },
      }}
    >
      {children}
      {selected && (
        <Modal
          title="Detalle de la referencia"
          onClose={() => setSelected(null)}
        >
          {refs[selected] ? (
            <ReferenceDetail
              reference={refs[selected]}
              onMatch={(id) => {
                setSelected(null);
                openMatch(id);
              }}
              onPlan={() => {
                setSelected(null);
                navigate("plan");
              }}
            />
          ) : failed[selected] ? (
            <div role="alert">
              <p>
                No se pudo cargar esta referencia. Tu conversación sigue
                guardada.
              </p>
              <Button onClick={() => void retry(selected)}>
                Volver a intentar
              </Button>
            </div>
          ) : (
            <p role="status">
              <LoaderCircle size={16} className="spin" /> Cargando los datos de
              la jugada…
            </p>
          )}
        </Modal>
      )}
    </References.Provider>
  );
}

function ReferenceDetail({
  reference: ref,
  onMatch,
  onPlan,
}: {
  reference: CoachReference;
  onMatch: (id: string) => void;
  onPlan: () => void;
}) {
  if (ref.kind === "unavailable")
    return (
      <p>
        Esta referencia ya no está disponible en esta cuenta. No se han
        encontrado datos con los que comprobarla.
      </p>
    );
  if (ref.kind === "goal")
    return (
      <div className="coach-reference-detail">
        <Badge>
          {
            {
              active: "En práctica",
              completed: "Completado",
              paused: "En pausa",
              retired: "Archivado",
            }[ref.goal.status]
          }
        </Badge>
        <h3>{ref.goal.focus}</h3>
        {ref.goal.exercise && <CoachMessageBody text={ref.goal.exercise} />}
        {ref.goal.success_criterion && (
          <p>
            <strong>Cómo comprobarlo: </strong>
            {ref.goal.success_criterion}
          </p>
        )}
        {ref.goal.review_after_games && (
          <p>
            Revisa este ejercicio tras {ref.goal.review_after_games} partidas.
          </p>
        )}
        <Button onClick={onPlan}>Ver mi plan</Button>
      </div>
    );
  const match = ref.match;
  return (
    <div className="coach-reference-detail">
      <Badge tone={match.win ? "mint" : "red"}>
        {match.win ? "Victoria" : "Derrota"} con {match.champion}
      </Badge>
      <p>{matchReferenceLabel(match)}</p>
      {ref.kind === "match" && (
        <dl>
          <dt>Bajas / muertes / asistencias</dt>
          <dd>
            {match.kills} / {match.deaths} / {match.assists}
          </dd>
          <dt>Duración</dt>
          <dd>{momentTime(match.game_duration_seconds)}</dd>
          <dt>Súbditos por minuto</dt>
          <dd>{number(match.cs_per_min)}</dd>
        </dl>
      )}
      {ref.kind === "event" && (
        <>
          <h3>{gameEventLabel(ref.event, match)}</h3>
          <p>
            Minuto <strong>{momentTime(ref.event.timestamp_seconds)}</strong>
          </p>
          <p>
            Es un evento registrado por Riot. Para juzgar la decisión, el
            posicionamiento o la visión necesitas revisar la jugada.
          </p>
        </>
      )}
      {ref.kind === "snapshot" && (
        <>
          <h3>Situación a {momentTime(ref.snapshot.timestamp_seconds)}</h3>
          <dl>
            <dt>Tus súbditos</dt>
            <dd>{number(ref.snapshot.player?.cs, 0)}</dd>
            <dt>Tu oro total</dt>
            <dd>{number(ref.snapshot.player?.total_gold, 0)}</dd>
            <dt>Súbditos frente a tu rival de línea</dt>
            <dd>{signed(ref.snapshot.deltas_vs_lane_opponent?.cs)}</dd>
            <dt>Oro frente a tu rival de línea</dt>
            <dd>{signed(ref.snapshot.deltas_vs_lane_opponent?.gold)}</dd>
            <dt>Diferencia de oro de tu equipo</dt>
            <dd>{signed(ref.snapshot.team_state.gold_diff)}</dd>
          </dl>
          <p>
            Datos de ese instante. No describen todo lo que pasó entre dos
            mediciones. «—» indica que no hay un dato disponible.
          </p>
        </>
      )}
      {ref.kind === "sequence" && (
        <>
          <h3>
            Jugada de {momentTime(ref.sequence.start_seconds)} a{" "}
            {momentTime(ref.sequence.end_seconds)}
          </h3>
          <dl>
            <dt>Tus muertes en esta ventana</dt>
            <dd>{ref.sequence.player_death_event_ids.length}</dd>
            <dt>Bajas en las que participaste</dt>
            <dd>{ref.sequence.player_takedown_event_ids.length}</dd>
          </dl>
          <p>
            {ref.sequence.window_complete
              ? "Se dispone de datos de toda esta ventana."
              : "La ventana de observación está incompleta; no se puede valorar todo el tramo."}{" "}
            La cercanía entre eventos no demuestra que uno causara otro.
          </p>
        </>
      )}
      <Button onClick={() => onMatch(match.match_id)}>Abrir partida</Button>
    </div>
  );
}

/** Safe, small Markdown renderer: HTML and arbitrary URL schemes are never executed. */
export function CoachMessageBody({
  text,
  streaming = false,
  playerText = false,
}: {
  text: string;
  streaming?: boolean;
  playerText?: boolean;
}) {
  const { refs, knownIds, open } = useContext(References);
  const parts = playerText
    ? [{ text }]
    : coachTextParts(text, knownIds, streaming);
  const source = parts
    .map((part, i) =>
      part.referenceId || part.sourceUrl ? `\uE000${i}\uE001` : part.text,
    )
    .join("");
  function inline(value: string): ReactNode[] {
    return value
      .split(/(\*\*[^*]+\*\*|`[^`]+`|\uE000\d+\uE001)/g)
      .map((part, index) => {
        if (part.startsWith("**"))
          return <strong key={index}>{inline(part.slice(2, -2))}</strong>;
        if (part.startsWith("`"))
          return <code key={index}>{inline(part.slice(1, -1))}</code>;
        const marker = part.match(/^\uE000(\d+)\uE001$/);
        if (!marker) return part;
        const reference = parts[Number(marker[1])];
        if (reference?.sourceUrl)
          return (
            <a
              key={index}
              className="coach-reference-link"
              href={reference.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Link2 size={11} aria-hidden="true" />
              {reference.text}
            </a>
          );
        const id = reference?.referenceId;
        if (!id) return null;
        const ref = refs[id];
        if (ref?.kind === "unavailable")
          return (
            <span
              className="coach-reference-unavailable"
              key={index}
              title="No hay datos de esta referencia en esta cuenta"
            >
              Referencia no disponible
            </span>
          );
        return (
          <a
            key={index}
            className="coach-reference-link"
            href={referenceHref(id)}
            onClick={(event) => {
              event.preventDefault();
              open(id);
            }}
          >
            <Link2 size={11} aria-hidden="true" />
            {ref?.label || "Ver momento de partida"}
          </a>
        );
      });
  }
  const lines = source.split("\n");
  const nodes: ReactNode[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith("```")) {
      const code: string[] = [];
      while (++i < lines.length && !lines[i].startsWith("```"))
        code.push(lines[i]);
      nodes.push(
        <pre key={`code-${i}`}>
          <code>{inline(code.join("\n"))}</code>
        </pre>,
      );
    } else if (
      line.startsWith("|") &&
      /^\s*\|?[\s:|-]+\|\s*$/.test(lines[i + 1] || "")
    ) {
      const cells = (value: string) =>
        value
          .trim()
          .replace(/^\||\|$/g, "")
          .split("|");
      const rows: string[][] = [];
      const headers = cells(line);
      i += 2;
      while (i < lines.length && lines[i].startsWith("|"))
        rows.push(cells(lines[i++]));
      i--;
      nodes.push(
        <div className="coach-chat-table" key={`table-${i}`}>
          <table>
            <thead>
              <tr>
                {headers.map((cell, c) => (
                  <th key={c}>{inline(cell.trim())}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, r) => (
                <tr key={r}>
                  {row.map((cell, c) => (
                    <td key={c}>{inline(cell.trim())}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
    } else {
      const heading = line.match(/^#{1,4}\s+(.+)/);
      nodes.push(
        <div
          className={
            heading
              ? "coach-chat-text-heading"
              : line
                ? undefined
                : "coach-chat-text-space"
          }
          key={i}
        >
          {inline(heading?.[1] ?? line)}
        </div>,
      );
    }
  }
  return <div className="coach-chat-message-text">{nodes}</div>;
}

export function CopyCoachResponse({
  text,
  onCopy,
}: {
  text: string;
  onCopy: (value: string) => void;
}) {
  const { refs, knownIds } = useContext(References);
  return (
    <button
      type="button"
      className="coach-chat-copy text-link"
      onClick={() => onCopy(readableCoachText(text, refs, knownIds))}
    >
      <Copy size={12} />
      Copiar respuesta
    </button>
  );
}
