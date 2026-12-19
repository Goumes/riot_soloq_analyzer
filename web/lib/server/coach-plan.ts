import { personalGoal } from "../domain/training-agreement.ts";
import {
  proposedGoalSchema,
  trainingPlanSchema,
  type GoalProposal,
  type ChatThread,
} from "../domain/chat.ts";
import { validateContext } from "../domain/importer.ts";
import { trainingRole } from "../domain/profiles.ts";
import type { Goal } from "../domain/types.ts";
import {
  readableCoachFields,
  readableReviewDefinition,
} from "./coach-references.ts";
import type { ChatDependencies } from "./chat.ts";
import { HttpError } from "./http.ts";
import { goalReviewBasis } from "../domain/training-review.ts";
import {
  prepareCoachingWorkspace,
  prepareConversationTitle,
} from "./coaching-workspace.ts";
import { stageCoachMutation, versionOf } from "./coach-proposal-state.ts";

type PlanStore = Pick<ChatDependencies, "repository" | "chats">;
type GoalInput = GoalProposal["goal"];
async function proposal(
  thread: ChatThread,
  input: unknown,
  runId = thread.active_run_id!,
  contextVersion?: string,
): Promise<GoalProposal> {
  const parsed = proposedGoalSchema.safeParse(input);
  if (!parsed.success)
    throw new HttpError(
      400,
      "El objetivo necesita un ejercicio y unos indicadores válidos.",
    );
  const { reason, ...goal } = parsed.data;
  if (
    goal.terms &&
    (goal.focus !== goal.terms.priority ||
      goal.exercise !== goal.terms.exercise ||
      Object.keys(goal).some(
        (k) => !["terms", "focus", "exercise"].includes(k),
      ))
  )
    throw new HttpError(
      400,
      "La propuesta debe coincidir con el acuerdo personal.",
    );
  const hash = (
    await versionOf(
      contextVersion
        ? [runId, parsed.data, contextVersion]
        : [runId, parsed.data],
    )
  ).slice(0, 32);
  return {
    id: `proposal-${hash}`,
    thread_id: thread.id,
    run_id: runId,
    kind: "goal",
    status: "pending",
    goal: { ...goal, id: `coach-${hash}` },
    ...(reason ? { reason } : {}),
    ...(contextVersion ? { context_version: contextVersion } : {}),
    created_at: new Date().toISOString(),
  };
}
function checkAgreementRole(goal: GoalInput, role: string) {
  const selected = goal.terms?.population.role;
  if (selected && selected !== role)
    throw new HttpError(
      409,
      "El ejercicio debe corresponder al rol activo del perfil.",
    );
}
export async function proposeCoachGoal(
  deps: PlanStore,
  thread: ChatThread,
  input: unknown,
) {
  const context = await deps.repository.context();
  const draft = await proposal(
    thread,
    input,
    thread.active_run_id!,
    await versionOf(context),
  );
  checkAgreementRole(draft.goal, trainingRole(context));
  const saved = await deps.chats.saveProposal(draft);
  return {
    proposal: saved,
    message:
      "Objetivo preparado para revisión. El jugador debe confirmarlo desde la conversación.",
  };
}
async function readableGoal(
  deps: PlanStore,
  input: GoalInput,
  knownIds: string[],
  role: string,
): Promise<Goal> {
  if (input.terms) {
    checkAgreementRole(input, role);
    return {
      ...personalGoal(input.id, {
        id: input.id,
        version: 2,
        effective: Date.now(),
        previous: null,
        terms: input.terms,
      }),
      source: "integrated_coach",
    };
  }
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
    JSON.stringify(a.agreement?.terms) === JSON.stringify(b.agreement?.terms) &&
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
async function prepareCoachTrainingPlan(
  deps: PlanStore,
  thread: ChatThread,
  input: unknown,
  runId = thread.active_run_id!,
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
    parsed.data.goals.map((goal) => proposal(thread, goal, runId)),
  );
  for (const draft of drafts)
    checkAgreementRole(draft.goal, trainingRole(context));
  const rename = await prepareConversationTitle(
    deps,
    thread,
    parsed.data.conversation_title,
  );
  const retained = await Promise.all(
    drafts.map((draft) => deps.chats.proposal(draft.id)),
  );
  const prepared = { previous: context, rename, plan: parsed.data };
  if (
    retained.every(
      (item): item is GoalProposal =>
        item?.kind === "goal" && item.status === "applied",
    )
  ) {
    const goals = retained.map((item) =>
      context.active_goals.find((goal) => goal.id === item.goal_id),
    );
    if (
      goals.every((goal): goal is Goal => !!goal) &&
      new Set(goals.map(({ id }) => id)).size === goals.length
    )
      return { ...prepared, next: context, entries: [], goals };
  }
  const role = trainingRole(context),
    replace = new Set(parsed.data.replace_goal_ids);
  if (
    context.active_goals.some(
      (g) => (g.outcome || g.agreement) && replace.has(g.id),
    )
  )
    throw new HttpError(
      409,
      "Cierra primero el seguimiento del objetivo en Plan para conservar su revisión.",
    );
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
  const entries: { proposal: GoalProposal; goal: Goal }[] = [];
  for (const draft of drafts) {
    let candidate = await readableGoal(
      deps,
      draft.goal,
      context.active_goals.map((goal) => goal.id),
      role,
    );
    const recorded = history.find(
      (item): item is GoalProposal =>
        item.kind === "goal" &&
        item.status === "applied" &&
        nextGoals.some(
          (goal) => goal.id === item.goal_id && equivalent(goal, candidate),
        ),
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
    if (entries.some((entry) => entry.goal.id === goal.id))
      throw new HttpError(400, "El plan necesita objetivos distintos.");
    const existingIndex = nextGoals.findIndex((item) => item.id === goal.id);
    if (existingIndex < 0) nextGoals.push(goal);
    else nextGoals[existingIndex] = goal;
    entries.push({ proposal: chosen, goal });
  }
  const next = { ...context, active_goals: nextGoals };
  validateContext(next, player);
  const goals = entries.map(({ goal }) => goal);
  const unchanged =
    entries.every(({ proposal }) => proposal.status === "applied") &&
    JSON.stringify(nextGoals) === JSON.stringify(context.active_goals);
  return { ...prepared, next, entries: unchanged ? [] : entries, goals };
}

export async function saveCoachTrainingPlan(
  deps: PlanStore,
  thread: ChatThread,
  input: unknown,
) {
  const { previous, next, plan, rename, entries } =
    await prepareCoachTrainingPlan(deps, thread, input);
  if (!rename && !entries.length)
    return { message: "El plan actual ya contiene estos objetivos." };
  const retired = new Set(
    next.active_goals
      .filter(({ status }) => status === "retired")
      .map(({ id }) => id),
  );
  const replaces = previous.active_goals
    .filter(({ id, status }) => status === "active" && retired.has(id))
    .map(({ id, focus }) => ({ id, focus }));
  return stageCoachMutation(deps.chats, thread, previous, {
    kind: "plan",
    plan: { ...plan, conversation_title: rename?.title },
    replaces,
  });
}

async function applyGoal(
  deps: PlanStore,
  thread: ChatThread,
  saved: GoalProposal,
) {
  const context = await deps.repository.context(),
    player = await deps.repository.player();
  if (!context || !player)
    throw new HttpError(400, "Añade tu cuenta antes de guardar el objetivo.");
  if (saved.context_version !== (await versionOf(context)))
    throw new HttpError(409, "El plan cambió. Pide una nueva propuesta.");
  const existing = context.active_goals.find(
    (goal) => goal.id === (saved.goal_id || saved.goal.id),
  );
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
  const applied: GoalProposal = {
    ...saved,
    status: "applied",
    goal_id: goal.id,
    applied_at: new Date().toISOString(),
  };
  await deps.chats.applyGoals([{ proposal: saved, goal }], context, next, {
    sourceRun: thread,
    confirmation: { pending: saved, applied },
  });
  return { proposal: applied };
}

export async function decideCoachProposal(
  deps: PlanStore,
  id: string,
  decision: { profile_id: string; version: string },
  reject = false,
) {
  if (
    decision.profile_id !== deps.repository.profileId ||
    decision.profile_id !== deps.chats.profileId
  )
    throw new HttpError(409, "El perfil activo no coincide con la propuesta.");
  const saved = await deps.chats.proposal(id);
  if (!saved) throw new HttpError(404, "La propuesta no existe.");
  if (decision.version !== saved.id)
    throw new HttpError(409, "La versión de la propuesta cambió.");
  const terminal = reject ? "rejected" : "applied";
  if (saved.status === terminal) return { proposal: saved };
  if (saved.status !== "pending")
    throw new HttpError(409, "La propuesta ya tiene una decisión distinta.");
  try {
    if (reject) {
      const rejected = await deps.chats.rejectProposal(saved);
      if (rejected) return { proposal: rejected };
      throw new HttpError(409, "La propuesta cambió mientras la revisabas.");
    }
    const thread = await deps.chats.thread(saved.thread_id);
    if (!thread) throw new HttpError(404, "La conversación no existe.");
    if (saved.kind === "goal") return await applyGoal(deps, thread, saved);
    const context = await deps.repository.context();
    if (
      saved.context_version !== (await versionOf(context)) ||
      saved.title_revision !== (thread.title_revision ?? 0)
    )
      throw new HttpError(
        409,
        "El plan o el título cambió. Pide una nueva propuesta.",
      );
    if (saved.kind === "followup") {
      const origin = await deps.chats.activeMessage(thread.id, saved.run_id);
      if (origin?.status !== "completed")
        throw new HttpError(
          409,
          "El turno de esta propuesta aún no se completó.",
        );
      const applied = {
        ...saved,
        status: "applied" as const,
        applied_at: new Date().toISOString(),
      };
      await deps.chats.applyGoals([], context, context, {
        sourceRun: thread,
        confirmation: { pending: saved, applied },
        followup: {
          threadId: thread.id,
          previous: saved.previous_followup,
          next: saved.followup,
        },
      });
      return { proposal: applied };
    }
    const prepared =
      saved.kind === "plan"
        ? await prepareCoachTrainingPlan(deps, thread, saved.plan, saved.run_id)
        : await prepareCoachingWorkspace(deps, thread, saved.workspace);
    if (
      saved.context_version !== (await versionOf(prepared.previous)) ||
      saved.title_revision !== (thread.title_revision ?? 0)
    ) {
      throw new HttpError(
        409,
        "El plan o el título cambió. Pide una nueva propuesta.",
      );
    }
    const stamp = new Date().toISOString();
    const [entries, applied] =
      saved.kind === "plan" && "goals" in prepared
        ? ([
            prepared.entries,
            {
              ...saved,
              status: "applied",
              applied_at: stamp,
              goal_ids: prepared.goals.map((goal) => goal.id),
            },
          ] as const)
        : ([[], { ...saved, status: "applied", applied_at: stamp }] as const);
    await deps.chats.applyGoals(
      [...entries],
      prepared.previous,
      prepared.next,
      {
        rename: prepared.rename,
        sourceRun: thread,
        confirmation: { pending: saved, applied },
        assessmentSources: "sources" in prepared ? prepared.sources : undefined,
      },
    );
    return { proposal: applied };
  } catch (error) {
    if (!(error instanceof HttpError) || error.status !== 409) throw error;
    const concurrent = await deps.chats.proposal(id);
    if (concurrent?.status === terminal) return { proposal: concurrent };
    throw error;
  }
}
