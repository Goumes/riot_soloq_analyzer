import {
  proposedGoalSchema,
  trainingPlanSchema,
  type ChatProposal,
  type ChatThread,
} from "../domain/chat.ts";
import { validateContext } from "../domain/importer.ts";
import { trainingRole } from "../domain/profiles.ts";
import type { Goal } from "../domain/types.ts";
import {
  readableCoachFields,
  readableReviewDefinition,
  citationCatalog,
  goalReference,
} from "./coach-references.ts";
import type { ChatDependencies } from "./chat.ts";
import { HttpError } from "./http.ts";
import { goalReviewBasis } from "../domain/training-review.ts";
import { prepareConversationTitle } from "./coaching-workspace.ts";

type PlanStore = Pick<ChatDependencies, "repository" | "chats">;
type GoalInput = ChatProposal["goal"];
async function proposal(
  thread: ChatThread,
  input: unknown,
): Promise<ChatProposal> {
  const parsed = proposedGoalSchema.safeParse(input);
  if (!parsed.success)
    throw new HttpError(
      400,
      "El objetivo necesita un ejercicio y unos indicadores válidos.",
    );
  const { reason, ...goal } = parsed.data;
  const hash = Array.from(
    new Uint8Array(
      await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(
          JSON.stringify([thread.active_run_id, parsed.data]),
        ),
      ),
    ),
    (n) => n.toString(16).padStart(2, "0"),
  )
    .join("")
    .slice(0, 32);
  return {
    id: `proposal-${hash}`,
    thread_id: thread.id,
    run_id: thread.active_run_id!,
    kind: "goal",
    status: "pending",
    goal: { ...goal, id: `coach-${hash}` },
    ...(reason ? { reason } : {}),
    created_at: new Date().toISOString(),
  };
}
export async function proposeCoachGoal(
  deps: PlanStore,
  thread: ChatThread,
  input: unknown,
) {
  const saved = await deps.chats.saveProposal(await proposal(thread, input));
  return {
    proposal: saved,
    message:
      "La propuesta está preparada. Todavía no está activa; el jugador puede pedir que la guardes en el chat o añadirla desde esta pantalla.",
  };
}
async function readableGoal(
  deps: PlanStore,
  input: GoalInput,
  knownIds: string[],
  role: string,
): Promise<Goal> {
  const texts = [input.focus, input.exercise, input.success_criterion || ""];
  const readable = await readableCoachFields(deps.repository, texts, knownIds);
  const goal: Goal = {
    ...input,
    ...(input.evolution_definition
      ? {
          evolution_definition: await readableReviewDefinition(
            deps.repository,
            input.evolution_definition,
            knownIds,
          ),
        }
      : {}),
    focus: readable[0],
    exercise: readable[1],
    ...(input.success_criterion
      ? {
          success_criterion: readable[2],
        }
      : {}),
    role,
    status: "active",
    after_game_start_timestamp: Date.now(),
    source: "integrated_coach",
  };
  if (goal.evolution_definition) goal.evolution_basis = goalReviewBasis(goal);
  return goal;
}
function equivalent(a: Goal, b: Goal) {
  const plain = (text?: string) =>
    (text || "").trim().replace(/\s+/g, " ").toLocaleLowerCase();
  return (
    a.status === "active" &&
    (!a.role || a.role === b.role) &&
    plain(a.focus) === plain(b.focus) &&
    plain(a.exercise) === plain(b.exercise) &&
    plain(a.champion) === plain(b.champion) &&
    a.skill === b.skill &&
    a.review_after_games === b.review_after_games &&
    plain(a.success_criterion) === plain(b.success_criterion) &&
    JSON.stringify([...(a.monitor_metrics || [])].sort()) ===
      JSON.stringify([...(b.monitor_metrics || [])].sort())
  );
}
export async function saveCoachTrainingPlan(
  deps: PlanStore,
  thread: ChatThread,
  input: unknown,
) {
  const parsed = trainingPlanSchema.safeParse(input);
  if (!parsed.success)
    throw new HttpError(
      400,
      "Prepara uno o dos objetivos con sus ejercicios e indicadores disponibles.",
    );
  const context = await deps.repository.context(),
    player = await deps.repository.player();
  if (!context || !player)
    throw new HttpError(
      400,
      "Añade tu cuenta antes de guardar el plan de entrenamiento.",
    );
  const drafts = await Promise.all(
    parsed.data.goals.map((goal) => proposal(thread, goal)),
  );
  const rename = await prepareConversationTitle(
    deps,
    thread,
    parsed.data.conversation_title,
  );
  const retained = await Promise.all(
    drafts.map((draft) => deps.chats.proposal(draft.id)),
  );
  const result = (goals: Goal[]) => ({
    goals,
    citations: citationCatalog(goals.map(goalReference)),
    message:
      "Plan guardado. Consulta el estado de cada objetivo antes de describirlo como activo. No hace falta que el jugador rellene un formulario.",
  });
  if (retained.every((item) => item?.status === "applied")) {
    const goals = retained.map((item) =>
      context.active_goals.find((goal) => goal.id === item!.goal_id),
    );
    if (goals.every((goal): goal is Goal => !!goal)) {
      if (rename)
        await deps.chats.applyGoals([], context, context, {
          rename,
          sourceRun: thread,
        });
      return result(goals);
    }
  }
  const role = trainingRole(context),
    replace = new Set(parsed.data.replace_goal_ids);
  if (
    replace.size !== parsed.data.replace_goal_ids.length ||
    [...replace].some(
      (id) =>
        !context.active_goals.some(
          (goal) =>
            goal.id === id &&
            goal.status === "active" &&
            (!goal.role || goal.role === role),
        ),
    )
  )
    throw new HttpError(
      400,
      "Sólo puedes sustituir objetivos activos de este entrenamiento. Consulta el plan actual antes de cambiarlo.",
    );
  const nextGoals: Goal[] = context.active_goals.map((goal) =>
    replace.has(goal.id)
      ? { ...goal, status: "retired", retired_at: new Date().toISOString() }
      : goal,
  );
  const history = await deps.chats.proposals(thread.id);
  const entries: { proposal: ChatProposal; goal: Goal }[] = [];
  for (const draft of drafts) {
    let candidate = await readableGoal(
      deps,
      draft.goal,
      context.active_goals.map((goal) => goal.id),
      role,
    );
    const recorded = history.find(
      (item) =>
        (item.status === "pending" &&
          equivalent({ ...item.goal, status: "active", role }, candidate)) ||
        (item.status === "applied" &&
          nextGoals.some(
            (goal) => goal.id === item.goal_id && equivalent(goal, candidate),
          )),
    );
    const chosen = recorded || draft;
    if (recorded)
      candidate = { ...candidate, id: recorded.goal_id || recorded.goal.id };
    let goal = nextGoals.find(
      (goal) => goal.id === candidate.id || equivalent(goal, candidate),
    ) || { ...candidate, proposal_id: chosen.id };
    if (candidate.evolution_definition)
      goal = {
        ...goal,
        evolution_definition: candidate.evolution_definition,
        evolution_basis: goalReviewBasis(goal),
      };
    const existingIndex = nextGoals.findIndex((item) => item.id === goal.id);
    if (existingIndex < 0) nextGoals.push(goal);
    else nextGoals[existingIndex] = goal;
    if (!entries.some((entry) => entry.goal.id === goal.id))
      entries.push({ proposal: chosen, goal });
  }
  if (
    entries.every((entry) => entry.proposal.status === "applied") &&
    JSON.stringify(nextGoals) === JSON.stringify(context.active_goals)
  ) {
    if (rename)
      await deps.chats.applyGoals([], context, context, {
        rename,
        sourceRun: thread,
      });
    return result(entries.map((entry) => entry.goal));
  }
  const next = { ...context, active_goals: nextGoals };
  validateContext(next, player);
  await deps.chats.applyGoals(entries, context, next, {
    rename,
    sourceRun: thread,
  });
  return result(entries.map((entry) => entry.goal));
}
export async function applyCoachProposal(deps: PlanStore, id: string) {
  const saved = await deps.chats.proposal(id);
  if (!saved) throw new HttpError(404, "La propuesta no existe.");
  const context = await deps.repository.context(),
    player = await deps.repository.player();
  if (!context || !player)
    throw new HttpError(400, "Añade tu cuenta antes de guardar el objetivo.");
  const existing = context.active_goals.find(
    (goal) => goal.id === (saved.goal_id || saved.goal.id),
  );
  if (saved.status === "applied" && existing)
    return { proposal: saved, goal: existing };
  const candidate = await readableGoal(
    deps,
    saved.goal,
    context.active_goals.map((goal) => goal.id),
    trainingRole(context),
  );
  const goal = existing || { ...candidate, proposal_id: saved.id };
  const next = {
    ...context,
    active_goals: existing
      ? context.active_goals
      : [...context.active_goals, goal],
  };
  validateContext(next, player);
  return (
    await deps.chats.applyGoals([{ proposal: saved, goal }], context, next)
  )[0];
}
