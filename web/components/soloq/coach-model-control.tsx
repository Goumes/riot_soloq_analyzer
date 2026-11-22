"use client";

import { SlidersHorizontal } from "lucide-react";
import {
  resolveCoachModel,
  type CoachChoice,
  type CoachModel,
} from "@/lib/domain/chat";
import { Field } from "./shared";

const effortLabels: Record<string, string> = {
  none: "Sin razonamiento adicional",
  minimal: "Mínimo",
  low: "Bajo",
  medium: "Medio",
  high: "Alto",
  xhigh: "Muy alto",
  max: "Máximo",
};
export const coachEffortLabel = (effort: string | null) =>
  effort ? (effortLabels[effort] ?? effort) : "Predeterminado";

export function CoachModelControl({
  models,
  choice,
  onChange,
}: {
  models: CoachModel[];
  choice: CoachChoice;
  onChange: (next: CoachChoice) => void;
}) {
  const selected = resolveCoachModel(models, choice);
  const model = models.find((entry) => entry.model === choice.model);
  const missingEffort =
    choice.effort && !model?.efforts.includes(choice.effort);
  return (
    <div className="coach-model">
      <details>
        <summary>
          <SlidersHorizontal size={14} aria-hidden="true" />
          <span>
            {selected
              ? choice.model
                ? `${selected.model.display_name} · ${coachEffortLabel(selected.effort)}`
                : `Automático · ${selected.model.display_name}`
              : "Modelo pendiente"}
          </span>
        </summary>
        <div className="coach-model-options">
          <Field label="Modelo del próximo mensaje">
            <select
              value={choice.model ?? ""}
              onChange={(event) =>
                onChange(
                  event.target.value ? { model: event.target.value } : {},
                )
              }
            >
              <option value="">Automático</option>
              {choice.model && !model && (
                <option value={choice.model} disabled>
                  Modelo guardado no disponible
                </option>
              )}
              {models.map((entry) => (
                <option key={entry.model} value={entry.model}>
                  {entry.display_name}
                </option>
              ))}
            </select>
          </Field>
          {model && model.efforts.length > 0 && (
            <Field label="Esfuerzo de razonamiento">
              <select
                value={choice.effort ?? ""}
                onChange={(event) =>
                  onChange({
                    model: model.model,
                    ...(event.target.value
                      ? { effort: event.target.value }
                      : {}),
                  })
                }
              >
                <option value="">
                  Predeterminado
                  {model.default_effort
                    ? ` · ${coachEffortLabel(model.default_effort)}`
                    : ""}
                </option>
                {missingEffort && (
                  <option value={choice.effort} disabled>
                    Esfuerzo guardado no disponible
                  </option>
                )}
                {model.efforts.map((effort) => (
                  <option key={effort} value={effort}>
                    {coachEffortLabel(effort)}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>
      </details>
      {!selected && models.length > 0 && (
        <div className="coach-model-unavailable" role="status">
          <span>
            La selección guardada ya no está disponible para tu cuenta.
          </span>
          <button
            type="button"
            className="text-link"
            onClick={() => onChange({})}
          >
            Usar Automático
          </button>
        </div>
      )}
    </div>
  );
}
