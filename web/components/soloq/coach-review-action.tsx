"use client";
import { MessageSquareText } from "lucide-react";
import { useState } from "react";
import { useWorkspaceState } from "@/lib/client/workspace";
import type { Goal } from "@/lib/domain/types";
import { Button, type ViewProps } from "./shared";

/** Preparing a review never sends automatically or discards an existing draft. */
export function CoachReviewAction({
  goal,
  matchIds,
  navigate,
  label = "Revisar con el coach",
  question,
}: {
  goal?: Goal;
  matchIds: string[];
  navigate: ViewProps["navigate"];
  label?: string;
  question?: string;
}) {
  const [, setMode] = useWorkspaceState("coach.mode", "chat");
  const [, setMatches] = useWorkspaceState("coach.matchIds", []);
  const [, setGoals] = useWorkspaceState("coach.goalIds", []);
  const [draft, setDraft] = useWorkspaceState("coach.chatDraft", "");
  const [draftLimit, setDraftLimit] = useState(false);
  const prompt =
    question ??
    (goal
      ? `Revisa cómo me va con «${goal.focus}» usando estas partidas y mis notas. Cuéntame qué ha cambiado desde la última revisión y qué debería practicar ahora. Elige qué conviene mostrar en mi página de Evolución y guarda una lectura con tus conclusiones. Si necesitas ver una jugada para saberlo, dímelo.`
      : "Revisa estas partidas y mi entrenamiento actual. Señala una fortaleza, una prioridad y un siguiente paso, sin afirmar mejoras que la muestra no permita confirmar.");
  return (
    <>
      <Button
        variant="secondary"
        onClick={() => {
          const next = draft.includes(prompt)
            ? draft
            : [draft.trim(), prompt].filter(Boolean).join("\n\n");
          if (next.length > 20000) {
            setDraftLimit(true);
            return;
          }
          setDraftLimit(false);
          setMode("chat");
          setMatches(matchIds.slice(0, 30));
          setGoals(goal ? [goal.id] : []);
          setDraft(next);
          navigate("coach");
        }}
      >
        <MessageSquareText size={16} aria-hidden="true" />
        {label}
      </Button>
      {draftLimit && (
        <p role="alert">
          Acorta tu borrador en Coach para añadir esta pregunta.
        </p>
      )}
    </>
  );
}
