"use client";
import { MessageSquareText } from "lucide-react";
import { useWorkspaceState } from "@/lib/client/workspace";
import type { Goal } from "@/lib/domain/types";
import { Button, type ViewProps } from "./shared";

/** Preparing a review never sends automatically or discards an existing draft. */
export function CoachReviewAction({
  goal,
  matchIds,
  navigate,
  label = "Revisar con el coach",
}: {
  goal?: Goal;
  matchIds: string[];
  navigate: ViewProps["navigate"];
  label?: string;
}) {
  const [, setMode] = useWorkspaceState("coach.mode", "chat");
  const [, setMatches] = useWorkspaceState("coach.matchIds", []);
  const [, setGoals] = useWorkspaceState("coach.goalIds", []);
  const [, setDraft] = useWorkspaceState("coach.chatDraft", "");
  return (
    <Button
      variant="secondary"
      onClick={() => {
        setMode("chat");
        setMatches(matchIds.slice(0, 30));
        setGoals(goal ? [goal.id] : []);
        const question = goal
          ? `Revisa cómo me va con «${goal.focus}» usando estas partidas y mis notas. Cuéntame qué ha cambiado desde la última revisión y qué debería practicar ahora. Elige qué conviene mostrar en mi página de Evolución y guarda una lectura con tus conclusiones. Si necesitas ver una jugada para saberlo, dímelo.`
          : "Revisa estas partidas y mi entrenamiento actual. Señala una fortaleza, una prioridad y un siguiente paso, sin afirmar mejoras que la muestra no permita confirmar.";
        setDraft((old) =>
          old.includes(question)
            ? old
            : old.trim()
              ? `${old.trim()}\n\n${question}`
              : question,
        );
        navigate("coach");
      }}
    >
      <MessageSquareText size={16} />
      {label}
    </Button>
  );
}
