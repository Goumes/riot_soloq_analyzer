import { z } from "zod";
import type { ChatThread } from "../domain/chat.ts";
import { validateContext } from "../domain/importer.ts";
import { trainingRole } from "../domain/profiles.ts";
import {
  coachAssessmentInputSchema,
  evolutionSourceVersion,
  goalReviewBasis,
  reviewDefinitionSchema,
} from "../domain/training-review.ts";
import type { ChatDependencies } from "./chat.ts";
import { HttpError } from "./http.ts";
import {
  readableCoachFields,
  readableReviewDefinition,
} from "./coach-references.ts";

type Store = Pick<ChatDependencies, "repository" | "chats">;
export async function prepareConversationTitle(
  deps: Store,
  thread: ChatThread,
  title?: string,
) {
  if (!title) return undefined;
  const [current, messages] = await Promise.all([
    deps.chats.thread(thread.id),
    deps.chats.messages(thread.id),
  ]);
  if (!current) throw new HttpError(404, "La conversación no existe.");
  if (current.active_run_id !== thread.active_run_id)
    throw new HttpError(409, "La conversación cambió de turno.");
  const normal = (text: string) =>
    text
      .trim()
      .toLocaleLowerCase()
      .replace(/[¿?¡!.]/g, "");
  if (
    title.length > 80 ||
    title.length < 3 ||
    /\b[A-Z0-9]+_\d+|:snapshot:|:event:|soloq:\/\//.test(title) ||
    /^(nueva (conversación|sesión)|coaching|entrenamiento|chat|sin título)$/i.test(
      title,
    ) ||
    messages.some(
      (m) => m.role === "user" && normal(m.content) === normal(title),
    )
  )
    throw new HttpError(
      400,
      "Elige un título breve que describa el tema, sin copiar la pregunta.",
    );
  const turn = messages.filter((message) => message.role === "user").length;
  if (
    title === current.title ||
    current.title_source !== "automatic" ||
    (current.title_auto_updates ?? 0) >= 2 ||
    ((current.title_auto_updates ?? 0) > 0 &&
      turn - (current.title_auto_turn ?? 0) < 2)
  )
    return undefined;
  return { thread: current, title, userTurn: turn };
}
const workspaceSchema = z
  .object({
    conversation_title: z.string().trim().min(3).max(80).optional(),
    evolution_reviews: z
      .array(
        z
          .object({
            goal_id: z.string().min(1).max(150),
            definition: reviewDefinitionSchema.optional(),
            assessment: coachAssessmentInputSchema.optional(),
          })
          .strict()
          .refine((item) => !!item.definition || !!item.assessment),
      )
      .min(1)
      .max(2)
      .optional(),
  })
  .strict()
  .refine((item) => !!item.conversation_title || !!item.evolution_reviews);

/** Only saved presentation and dated interpretations change here; exercise/status never do. */
export async function updateCoachingWorkspace(
  deps: Store,
  thread: ChatThread,
  input: unknown,
) {
  const parsed = workspaceSchema.safeParse(input);
  if (!parsed.success)
    throw new HttpError(
      400,
      "La revisión necesita secciones e indicadores disponibles.",
    );
  const { evolution_reviews: updates, conversation_title: title } = parsed.data;
  const rename = await prepareConversationTitle(deps, thread, title);
  if (updates) {
    if (new Set(updates.map((u) => u.goal_id)).size !== updates.length)
      throw new HttpError(400, "No repitas objetivos.");
    const [context, player, matches, notes] = await Promise.all([
      deps.repository.context(),
      deps.repository.player(),
      deps.repository.listMatches(),
      deps.repository.listAnnotations(),
    ]);
    if (!context || !player)
      throw new HttpError(400, "Conecta tu cuenta para guardar la revisión.");
    const role = trainingRole(context);
    const goals = [...context.active_goals];
    for (const update of updates) {
      const index = goals.findIndex(
        (g) =>
          g.id === update.goal_id &&
          g.status === "active" &&
          (!g.role || g.role === role),
      );
      if (index < 0)
        throw new HttpError(
          404,
          "Ese objetivo no está activo en este entrenamiento.",
        );
      const goal = goals[index];
      const knownIds = goals.map((g) => g.id);
      const definition = update.definition
        ? await readableReviewDefinition(
            deps.repository,
            update.definition,
            knownIds,
          )
        : undefined;
      const assessmentText = update.assessment
        ? await readableCoachFields(
            deps.repository,
            [update.assessment.summary, update.assessment.recommendation],
            knownIds,
          )
        : [];
      if (update.assessment) {
        const allowed = new Set(
          matches
            .filter(
              (m) =>
                m.role === role &&
                (!goal.champion || m.champion === goal.champion),
            )
            .map((m) => m.match_id),
        );
        if (update.assessment.match_ids.some((id) => !allowed.has(id)))
          throw new HttpError(
            400,
            "La lectura incluye partidas ajenas al objetivo.",
          );
        if (
          update.assessment.source_version !==
          (await evolutionSourceVersion(
            goal,
            matches.filter((m) => m.role === role),
            notes,
            role,
          ))
        )
          throw new HttpError(
            409,
            "Han cambiado las partidas, las notas o el objetivo. Consulta el entrenamiento antes de guardar la lectura.",
          );
      }
      goals[index] = {
        ...goal,
        ...(update.definition
          ? {
              evolution_definition: definition!,
              evolution_basis: goalReviewBasis(goal),
            }
          : {}),
        ...(update.assessment
          ? {
              coach_assessment: {
                ...update.assessment,
                summary: assessmentText[0],
                recommendation: assessmentText[1],
                created_at: new Date().toISOString(),
              },
            }
          : {}),
      };
    }
    const next = { ...context, active_goals: goals };
    validateContext(next, player);
    await deps.chats.applyGoals([], context, next, {
      rename,
      sourceRun: thread,
    });
  } else if (rename) {
    await deps.chats.automaticTitle(
      rename.thread,
      rename.title,
      rename.userTurn,
    );
  }
  const saved = (await deps.chats.thread(thread.id))!;
  return {
    conversation_title: saved.title,
    updated_goal_ids: updates?.map((u) => u.goal_id) ?? [],
    message:
      "Vista de evolución guardada. Los valores se calculan con los datos disponibles; las lecturas del coach conservan su fecha.",
  };
}
