import { coachTextParts } from "@/lib/domain/coach-references";
import type { AgreementInput, Rule } from "@/lib/domain/training-agreement";
import { trainingMetric } from "@/lib/domain/training-metrics";
import { roleLabel } from "@/lib/domain/profiles";
import { CoachMessageBody, CoachReferences } from "./coach-references";
import type { ViewProps } from "./shared";

export function agreementTexts(t: AgreementInput) {
  return [
    t.reason,
    t.situation,
    t.exercise,
    t.success,
    t.question ?? "",
    t.reviewWhen,
    t.adjustWhen,
    t.closeWhen,
  ];
}

function describe(rule: Rule) {
  const operation = {
    mean: "Media",
    count: "Conteo",
    proportion: "Proporción",
  }[rule.aggregate];
  if (rule.source === "metric") {
    const c = rule.condition;
    return [
      operation,
      trainingMetric(rule.metric)?.label,
      c &&
        `${{ lt: "<", lte: "≤", eq: "=", gte: "≥", gt: ">" }[c.operator]} ${c.value} ${c.unit}`,
    ]
      .filter(Boolean)
      .join(" · ");
  }
  const event = (e: typeof rule.reference) =>
    [
      e.type === "CHAMPION_KILL" ? "Baja" : "Captura",
      e.monster,
      e.team === "ally" ? "del equipo" : "rival",
    ]
      .filter(Boolean)
      .join(" ");
  const w = rule.exists;
  return `${operation} · ${event(rule.reference)}${w ? ` con ${event(w.event)} en ${w.includeFrom ? "[" : "("}${w.from}, ${w.through}${w.includeThrough ? "]" : ")"} s` : ""}`;
}
type SummaryProps = {
  terms: AgreementInput;
  view?: Pick<ViewProps, "data" | "openMatch" | "navigate">;
  compact?: boolean;
  measureOnly?: boolean;
};

export function AgreementSummary({
  terms: t,
  view,
  compact,
  measureOnly,
}: SummaryProps) {
  const m = t.measure,
    p = t.population;
  const hasReference = (text: string) =>
    coachTextParts(text).some((part) => part.referenceId || part.sourceUrl);
  const texts = view ? agreementTexts(t).filter(hasReference) : [];
  const line = (text: string) =>
    !view || hasReference(text) ? (
      <CoachMessageBody text={text} traceable={!!view} />
    ) : (
      <p>{text}</p>
    );
  const content = (
    <div className="stack-sm">
      {!measureOnly && (
        <>
          {line(t.reason)}
          {!compact && (
            <>
              {line("Situación · " + t.situation)}
              {line("Ejercicio · " + t.exercise)}
              {line("Éxito · " + t.success)}
            </>
          )}
          <p>
            {["Solo/Dúo", p.role && roleLabel(p.role), p.champion, p.patch]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {t.question && line(t.question)}
        </>
      )}
      {m && (
        <>
          <p>
            {describe(m.rule)} · Referencia {m.reference} {m.unit} ·{" "}
            {m.target.direction === "range"
              ? `Entre ${m.target.min} y ${m.target.max}`
              : `${m.target.direction === "up" ? "Subir" : "Bajar"} ${m.target.threshold}`}{" "}
            {m.unit}
          </p>
          <p>
            Mínimo de {m.minimumGames} partidas
            {m.windowGames && ` en bloques de ${m.windowGames}`}. El resultado
            por sí solo no demuestra que aplicaste el ejercicio.
          </p>
        </>
      )}
      {!measureOnly && (
        <>
          {line("Revisar · " + t.reviewWhen)}
          {t.reviewAfterGames && (
            <p>
              Revisión tras {t.reviewAfterGames}{" "}
              {t.reviewAfterGames === 1 ? "partida" : "partidas"}. Marca «No
              hubo ocasión» cuando no puedas practicar.
            </p>
          )}
          {line("Ajustar · " + t.adjustWhen)}
          {line("Cerrar · " + t.closeWhen)}
        </>
      )}
    </div>
  );
  return view && texts.length ? (
    <CoachReferences
      key={view.data.active_profile_id}
      {...view}
      texts={texts.map((text) => ({ text, traceable: true }))}
    >
      {content}
    </CoachReferences>
  ) : (
    content
  );
}
