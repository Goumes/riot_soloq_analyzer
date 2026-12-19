import type { AgreementInput, Rule } from "@/lib/domain/training-agreement";
import { trainingMetric } from "@/lib/domain/training-metrics";
import { roleLabel } from "@/lib/domain/profiles";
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
export function AgreementSummary({ terms: t }: { terms: AgreementInput }) {
  const m = t.measure,
    p = t.population;
  return (
    <div className="stack-sm">
      <p>{t.reason}</p>
      <p>
        <strong>{t.situation}</strong> · {t.exercise}
      </p>
      <p>Éxito · {t.success}</p>
      <p>
        {["Solo/Dúo", p.role && roleLabel(p.role), p.champion, p.patch]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {t.question && <p>{t.question}</p>}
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
      <p>
        Revisar · {t.reviewWhen}
        {t.reviewAfterGames && ` · ${t.reviewAfterGames} partidas`}
      </p>
      <p>Ajustar · {t.adjustWhen}</p>
      <p>Cerrar · {t.closeWhen}</p>
    </div>
  );
}
