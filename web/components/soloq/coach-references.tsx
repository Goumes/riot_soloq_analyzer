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
import { coachingSourceName } from "@/lib/domain/coach-sources";
import { roleLabel } from "@/lib/domain/profiles";
import {
  coachTextParts,
  gameEventLabel,
  inlineEvidenceLabel,
  matchReferenceLabel,
  momentTime,
  readableCoachText,
  referenceHref,
  unverifiedSourceId,
  unverifiedLabel,
  type CoachReference,
  type ReferenceMap,
} from "@/lib/domain/coach-references";
import { Badge, Button, Modal, number, signed, type ViewProps } from "./shared";

const isTurnSource = (id: string) =>
  id.startsWith("source:") || id === unverifiedSourceId;

const References = createContext<{
  refs: ReferenceMap;
  knownIds: string[];
  failed: Record<string, boolean>;
  open: (id: string) => void;
}>({ refs: {}, knownIds: [], failed: {}, open: () => {} });

export function CoachReferences({
  data,
  texts,
  openMatch,
  navigate,
  children,
}: Pick<ViewProps, "data" | "openMatch" | "navigate"> & {
  texts: { text: string; streaming?: boolean; traceable?: boolean }[];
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
        ...(data.context?.active_goals ?? [])
          .filter((goal) => !isTurnSource(goal.id))
          .map(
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
      texts
        .filter((item) => !item.streaming)
        .flatMap((item) =>
          coachTextParts(item.text, item.traceable ? [] : knownIds).flatMap(
            (part) => (part.referenceId ? [part.referenceId] : []),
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
        failed,
        open: (id) => {
          setSelected(id);
          if (isTurnSource(id) || (!refs[id] && failed[id])) void retry(id);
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
              <LoaderCircle size={16} className="spin" /> Cargando la evidencia…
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
  historical = false,
}: {
  reference: CoachReference;
  onMatch: (id: string) => void;
  onPlan: () => void;
  historical?: boolean;
}) {
  if (ref.kind === "unverified")
    return <p>Respaldo sin verificar para este turno.</p>;
  if (ref.kind === "source")
    return <EvidenceDetail reference={ref} onMatch={onMatch} onPlan={onPlan} />;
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
      <Button onClick={() => onMatch(match.match_id)}>
        {historical ? "Abrir partida actual" : "Abrir partida"}
      </Button>
    </div>
  );
}

function EvidenceDetail({
  reference: { source, freshness },
  onMatch,
  onPlan,
}: {
  reference: Extract<CoachReference, { kind: "source" }>;
  onMatch: (id: string) => void;
  onPlan: () => void;
}) {
  const types = {
    riot: "Dato de Riot",
    replay: "Captura de la repetición",
    metric: "Indicador calculado",
    player: "Declaración del jugador",
    public: "Material público",
  };
  const status = {
    current: "Versión vigente",
    changed:
      "Hay datos más recientes. Se muestra el registro que recibió este turno.",
    unknown: "Vigencia sin confirmar",
  };
  const publicName = source.url && coachingSourceName(source.url);
  const { aggregation, role, champion, timestamp_seconds, data_source } =
    source.context ?? {};
  const date = new Intl.DateTimeFormat("es-ES", {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  const validDate = (time: unknown): time is number =>
    typeof time === "number" && Number.isFinite(new Date(time).getTime());
  return (
    <div className="coach-reference-detail">
      <Badge>{types[source.type]}</Badge>
      <h3>{source.label}</h3>
      {source.definition && <p>{source.definition}</p>}
      {source.type === "replay" ? (
        <p>
          La imagen se descartó después de la consulta. Solo se conserva el
          instante que recibió el Coach.
        </p>
      ) : (
        <p>{status[freshness]}</p>
      )}
      <dl>
        <dt>Versión usada</dt>
        <dd title={source.version}>{source.version.slice(0, 12)}</dd>
        {source.type === "metric" && (
          <>
            <dt>Versión de la definición</dt>
            <dd>{source.provenance?.definition ?? "Desconocida"}</dd>
            <dt>Normalización</dt>
            <dd>
              {source.provenance?.normalization.join(", ") || "Desconocida"}
              {!!source.provenance?.unknown &&
                ` · Sin versión en ${source.provenance.unknown} partidas`}
            </dd>
          </>
        )}
        {source.unit && (
          <>
            <dt>Unidad</dt>
            <dd>{source.unit}</dd>
          </>
        )}
        {typeof aggregation === "string" && (
          <>
            <dt>Agregación</dt>
            <dd>
              {aggregation === "mean"
                ? "Media"
                : aggregation === "median"
                  ? "Mediana"
                  : aggregation}
            </dd>
          </>
        )}
        {typeof role === "string" && (
          <>
            <dt>Rol</dt>
            <dd>{roleLabel(role)}</dd>
          </>
        )}
        {typeof champion === "string" && (
          <>
            <dt>Campeón</dt>
            <dd>{champion}</dd>
          </>
        )}
        {typeof data_source === "string" && (
          <>
            <dt>Datos de origen</dt>
            <dd>{data_source}</dd>
          </>
        )}
        {typeof timestamp_seconds === "number" && (
          <>
            <dt>Minuto de partida</dt>
            <dd>{momentTime(timestamp_seconds)}</dd>
          </>
        )}
      </dl>
      {source.coverage && <p>{source.coverage}</p>}
      {source.samples?.map((sample) => (
        <section key={sample.label} aria-label={sample.label}>
          <h3>{sample.label}</h3>
          <dl>
            <dt>Valor</dt>
            <dd>{number(sample.value)}</dd>
            <dt>Partidas con datos</dt>
            <dd>
              {sample.n} de {sample.total}
            </dd>
            {sample.exposure_minutes != null && (
              <>
                <dt>Minutos observados</dt>
                <dd>{number(sample.exposure_minutes)}</dd>
              </>
            )}
            {validDate(sample.from) &&
              validDate(sample.through) &&
              sample.from <= sample.through && (
                <>
                  <dt>Periodo</dt>
                  <dd>{date.formatRange(sample.from, sample.through)}</dd>
                </>
              )}
          </dl>
        </section>
      ))}
      {publicName && (
        <a
          className="coach-reference-link"
          href={source.url}
          target="_blank"
          rel="noopener noreferrer"
        >
          {publicName}
        </a>
      )}
      {typeof source.record === "string" && <p>{source.record}</p>}
      {source.record && typeof source.record !== "string" && (
        <ReferenceDetail
          reference={source.record}
          onMatch={onMatch}
          onPlan={onPlan}
          historical={freshness === "changed"}
        />
      )}
    </div>
  );
}

/** Safe, small Markdown renderer: HTML and arbitrary URL schemes are never executed. */
export function CoachMessageBody({
  text,
  streaming = false,
  playerText = false,
  traceable = false,
}: {
  text: string;
  streaming?: boolean;
  playerText?: boolean;
  traceable?: boolean;
}) {
  const { refs, knownIds, failed, open } = useContext(References);
  const parts = playerText
    ? [{ text }]
    : coachTextParts(text, traceable ? [] : knownIds, streaming);
  const unverified = (id?: string) =>
    !!id && (id === unverifiedSourceId || refs[id]?.kind === "unverified");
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
        if (reference?.sourceUrl && streaming) return reference.text;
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
        if (streaming)
          return (
            <span className="coach-reference-unavailable" key={index}>
              Comprobando respaldo…
            </span>
          );
        if (unverified(id))
          return (
            <span className="coach-reference-unavailable" key={index}>
              {unverifiedLabel(parts[Number(marker[1]) - 1]?.text ?? "")}
            </span>
          );
        if (!ref && id.startsWith("source:"))
          return failed[id] ? (
            <button type="button" key={index} onClick={() => open(id)}>
              Reintentar referencia
            </button>
          ) : (
            <span className="coach-reference-unavailable" key={index}>
              Comprobando respaldo…
            </span>
          );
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
            aria-label={ref?.label}
            title={ref?.label}
            href={referenceHref(id)}
            onClick={(event) => {
              event.preventDefault();
              open(id);
            }}
          >
            <Link2 size={11} aria-hidden="true" />
            {ref
              ? inlineEvidenceLabel(
                  ref,
                  parts[Number(marker[1]) - 1]?.text ?? "",
                )
              : "Ver momento de partida"}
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
  return (
    <div className="coach-chat-message-text">
      {nodes}
      {!streaming && parts.some((p) => unverified(p.referenceId)) && (
        <p className="coach-reference-unavailable">
          <strong>Respaldo sin verificar</strong> · No pudimos comprobar las
          citas marcadas en esta respuesta.
        </p>
      )}
    </div>
  );
}

export function CopyCoachResponse({
  text,
  onCopy,
  traceable = false,
}: {
  text: string;
  onCopy: (value: string) => void;
  traceable?: boolean;
}) {
  const { refs, knownIds } = useContext(References);
  return (
    <button
      type="button"
      className="coach-chat-copy text-link"
      onClick={() =>
        onCopy(readableCoachText(text, refs, traceable ? [] : knownIds))
      }
    >
      <Copy size={12} />
      Copiar respuesta
    </button>
  );
}
