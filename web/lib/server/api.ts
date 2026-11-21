import { z } from "zod";
import {
  annotationInputSchema,
  sessionInputSchema,
} from "../domain/records.ts";
import type {
  Annotation,
  AppBootstrap,
  CoachingContext,
  CoachSession,
  Goal,
  JsonRecord,
} from "../domain/types.ts";
import {
  parseDocument,
  record,
  validateContext,
  ValidationError,
} from "../domain/importer.ts";
import { body, HttpError, json, params, route } from "./http.ts";
import {
  repository,
  profilesRepository,
  storage,
  runtimeSecret,
} from "./resources.ts";
import { keyStatus } from "./riot-credentials.ts";
import {
  publicJob,
  refreshRank,
  startRefresh,
  stepRefresh,
} from "./refresh.ts";
import { coachPacket } from "./coach.ts";
import { buildPlayerContext } from "./coach-context.ts";
import { evolutionScopeSchema } from "../domain/evolution-scope.ts";
import type { Repository } from "./repository.ts";
import { chatDependencies, chatRepository } from "./chat-resources.ts";
import { handleChatApi, validCoachToken } from "./chat-api.ts";
import { PROFILE_HEADER, profileIdSchema } from "../domain/profiles.ts";
import { callbackProfile, resolveProfilePlayer } from "./profiles.ts";
import { workspaceEntrySchema } from "../domain/workspace.ts";
import { handleLeagueApi, leagueSettings } from "./league-api.ts";
import { HttpLeagueBridge } from "./league-bridge.ts";
import { evolutionMoments } from "./evolution-moments.ts";
const id = z.string().min(1).max(150);
const noteSchema = annotationInputSchema;
const sessionSchema = sessionInputSchema;
function parse<S extends z.ZodTypeAny>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (!result.success)
    throw new ValidationError(
      result.error.issues
        .map((e) => e.message)
        .slice(0, 3)
        .join(" "),
    );
  return result.data;
}
async function saveContext(repo: Repository, next: CoachingContext) {
  await repo.saveContextRecord(next);
  return next;
}
async function noteWithRelations(
  repo: Repository,
  value: unknown,
  previous?: Annotation,
) {
  const parsed = parse(noteSchema, value);
  const match = await repo.match(parsed.match_id);
  if (!match)
    throw new HttpError(404, "La partida de esta nota no está disponible.");
  if (
    parsed.event_id &&
    !match.timeline?.events.some((e) => e.event_id === parsed.event_id)
  )
    throw new ValidationError("El evento no pertenece a la partida.");
  if (
    parsed.timestamp_seconds != null &&
    parsed.timestamp_seconds > match.game_duration_seconds + 60
  )
    throw new ValidationError("El minuto está fuera de la partida.");
  const context = await repo.context();
  if (
    parsed.goal_id &&
    !context?.active_goals.some((g) => g.id === parsed.goal_id)
  )
    throw new ValidationError("El objetivo de esta nota no existe.");
  const timestamp = new Date().toISOString();
  return {
    ...parsed,
    id: previous?.id || crypto.randomUUID(),
    event_id: parsed.event_id ?? null,
    goal_id: parsed.goal_id ?? null,
    timestamp_seconds: parsed.timestamp_seconds ?? null,
    exercise_applied: parsed.exercise_applied ?? null,
    vod_url: parsed.vod_url ?? null,
    created_at: previous?.created_at || timestamp,
    updated_at: timestamp,
  } as Annotation;
}
export const handler = route(async (request, ctx) => {
  const routeParams = await params(ctx);
  const path = Array.isArray(routeParams.path)
    ? routeParams.path
    : String(routeParams.path || "").split("/");
  const [resource, identifier, action] = path;
  const method = request.method;
  if (resource === "health" && !identifier && method === "GET")
    return json({ service: "soloq-lab", protocol: 1 });
  const profiles = profilesRepository();
  let profileId = parse(
    profileIdSchema,
    request.headers.get(PROFILE_HEADER) || (await profiles.preferred()),
  );
  if (resource === "profiles" && !identifier && method === "GET")
    return json(await profiles.list());
  if (
    resource === "profiles" &&
    identifier === "selection" &&
    method === "POST"
  ) {
    const input = parse(
      z.object({ id: profileIdSchema }).strict(),
      await body(request),
    );
    await profiles.select(input.id);
    return json({ ok: true });
  }
  if (resource === "profiles" && !identifier && method === "POST") {
    const input = await body(request, 30 * 1024 * 1024);
    const created = await profiles.create(input, (riotId, platform) =>
      resolveProfilePlayer(repository(), riotId, platform),
    );
    return json(created, 201);
  }
  const isCallback =
    resource === "coach" &&
    method === "POST" &&
    (identifier === "tools" ||
      (identifier === "runs" && path[3] === "complete"));
  if (isCallback) {
    if (
      !(await validCoachToken(
        request,
        runtimeSecret("SOLOQ_COACH_BRIDGE_TOKEN") || "",
      ))
    )
      throw new HttpError(401, "La conexión del agente no está autorizada.");
    const value = record(await body(request.clone() as Request));
    if (typeof value.thread_id !== "string")
      throw new HttpError(400, "Falta la conversación del callback.");
    const run =
      identifier === "runs"
        ? path[2]
        : typeof value.run_id === "string"
          ? value.run_id
          : undefined;
    profileId = await callbackProfile(storage().db, value.thread_id, run);
  }
  if (!(await profiles.exists(profileId)))
    throw new HttpError(
      404,
      "Este perfil ya no está disponible. Selecciona otra cuenta.",
    );
  if (resource === "profiles" && method === "PATCH" && identifier === profileId)
    return json(await profiles.update(profileId, await body(request)));
  const repo = repository(profileId);
  const installation = repository();
  const defaultDirectory = runtimeSecret("SOLOQ_LEAGUE_DIR");
  if (resource === "league")
    return handleLeagueApi(request, path, {
      installation,
      account: repo,
      defaultDirectory,
      bridge: new HttpLeagueBridge(
        runtimeSecret("SOLOQ_COACH_BRIDGE_URL") || "http://127.0.0.1:8767",
        runtimeSecret("SOLOQ_COACH_BRIDGE_TOKEN") || "",
      ),
    });
  if (resource === "workspace" && method === "PATCH") {
    const value = parse(workspaceEntrySchema, await body(request));
    await repo.saveWorkspace(value.key, value.value);
    return json({ ok: true });
  }
  if (resource === "workspace" && method === "GET")
    return json(await repo.workspace());
  if (resource === "coach" && identifier !== "packet")
    return handleChatApi(request, path, chatDependencies(profileId));
  if (
    resource === "evolution" &&
    identifier === "moments" &&
    !action &&
    method === "POST"
  )
    return json(await evolutionMoments(repo, await body(request)));
  if (resource === "bootstrap" && method === "GET") {
    const [
      player,
      context,
      matches,
      annotations,
      sessions,
      ranks,
      staticData,
      settings,
      active,
      updated,
      availableProfiles,
      workspace,
      league,
    ] = await Promise.all([
      repo.player(),
      repo.context(),
      repo.listMatches(),
      repo.listAnnotations(),
      repo.listSessions(),
      repo.rankHistory(),
      repo.meta<Record<string, JsonRecord>>("static_data"),
      keyStatus(runtimeSecret("RIOT_API_KEY")),
      repo.activeJob(),
      repo.meta<string>("updated_at"),
      profiles.list(),
      repo.workspace(),
      leagueSettings({ installation, defaultDirectory }),
    ]);
    const counts = new Map<string, number>();
    annotations.forEach((n) =>
      counts.set(n.match_id, (counts.get(n.match_id) || 0) + 1),
    );
    const value: AppBootstrap = {
      profiles: availableProfiles,
      active_profile_id: profileId,
      workspace,
      player,
      context,
      matches: matches.map((m) => ({
        ...m,
        note_count: counts.get(m.match_id) || 0,
      })),
      annotations,
      sessions,
      rank_history: ranks,
      static_data: staticData || {},
      settings: {
        ...settings,
        league_dir: league.league_dir,
      },
      active_refresh: active ? publicJob(active) : null,
      updated_at: updated,
    };
    return json(value);
  }
  if (resource === "matches" && identifier && method === "GET") {
    const match = await repo.match(identifier);
    if (!match) throw new HttpError(404, "La partida no está disponible.");
    return json(match);
  }
  if (resource === "import" && method === "POST") {
    const parsed = parseDocument(await body(request, 30 * 1024 * 1024));
    const active = await repo.activeJob();
    if (active)
      throw new HttpError(
        409,
        "Espera a que termine la actualización antes de importar.",
      );
    return json(await repo.importDocument(parsed));
  }
  if (resource === "context" && method === "GET")
    return json(await repo.context());
  if (resource === "context" && method === "PUT") {
    const player = await repo.player();
    if (!player) throw new HttpError(400, "Importa tus partidas primero.");
    const next = validateContext(await body(request), player);
    return json(await saveContext(repo, next));
  }
  if (resource === "goals" && (method === "POST" || method === "PATCH")) {
    const previous = await repo.context(),
      player = await repo.player();
    if (!previous || !player)
      throw new HttpError(400, "Importa tu perfil primero.");
    const context = { ...previous, active_goals: [...previous.active_goals] };
    const value = record(await body(request));
    let next: Goal;
    if (method === "POST") {
      next = {
        id: typeof value.id === "string" ? value.id : crypto.randomUUID(),
        status: "active",
        focus: "",
        after_game_start_timestamp: Date.now(),
        ...value,
      } as Goal;
      if (context.active_goals.some((g) => g.id === next.id))
        throw new ValidationError(
          "Ya existe un objetivo con ese identificador.",
        );
      context.active_goals.push(next);
    } else {
      const existing = context.active_goals.find((g) => g.id === identifier);
      if (!existing) throw new HttpError(404, "El objetivo no existe.");
      next = { ...existing, ...value, id: existing.id } as Goal;
      context.active_goals = context.active_goals.map((g) =>
        g.id === identifier ? next : g,
      );
    }
    validateContext(context, player);
    await chatRepository(profileId).applyGoals([], previous, context);
    return json(next, method === "POST" ? 201 : 200);
  }
  if (resource === "annotations" && method === "GET")
    return json(await repo.listAnnotations());
  if (resource === "annotations" && method === "POST") {
    const note = await noteWithRelations(repo, await body(request));
    await repo.saveAnnotation(note);
    return json(note, 201);
  }
  if (resource === "annotations" && identifier && method === "PATCH") {
    const old = await repo.annotation(identifier);
    if (!old) throw new HttpError(404, "La anotación no existe.");
    const value = record(await body(request));
    const fields = parse(noteSchema.strip(), old);
    const note = await noteWithRelations(repo, { ...fields, ...value }, old);
    await repo.saveAnnotation(note);
    return json(note);
  }
  if (resource === "annotations" && identifier && method === "DELETE") {
    await repo.deleteAnnotation(identifier);
    return json({ ok: true });
  }
  if (resource === "sessions" && method === "GET")
    return json(await repo.listSessions());
  if (resource === "sessions" && method === "POST") {
    const value = parse(sessionSchema, await body(request));
    const known = new Set((await repo.listMatches()).map((m) => m.match_id));
    if (value.match_ids.some((mid) => !known.has(mid)))
      throw new ValidationError(
        "La sesión contiene una partida no disponible.",
      );
    const session: CoachSession = {
      ...value,
      id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
    };
    await repo.saveSession(session);
    return json(session, 201);
  }
  if (resource === "coach" && identifier === "packet" && method === "POST") {
    const selection = parse(
      z
        .object({
          match_ids: z.array(id).max(30).optional(),
          goal_ids: z.array(id).max(30).optional(),
          question: z.string().max(5000).optional(),
          evolution_scope: evolutionScopeSchema.optional(),
        })
        .strict(),
      await body(request),
    );
    if (!selection.evolution_scope)
      return json(await coachPacket(repo, selection));
    const { packet } = await buildPlayerContext(
      repo,
      {
        match_ids: selection.match_ids ?? [],
        goal_ids: selection.goal_ids ?? [],
      },
      selection.question ?? "",
      [],
      [],
      { evolutionScope: selection.evolution_scope },
    );
    return json(packet);
  }
  if (
    resource === "settings" &&
    identifier === "riot-check" &&
    method === "POST"
  ) {
    parse(z.object({}).strict(), await body(request));
    const player = await repo.player();
    if (!player)
      throw new HttpError(400, "Añade una cuenta para comprobar la conexión.");
    await resolveProfilePlayer(repo, player.riot_id, player.platform);
    return json({ ok: true, checked_at: new Date().toISOString() });
  }
  if (resource === "refresh" && method === "POST" && !identifier)
    return json(publicJob(await startRefresh(repo)));
  if (
    resource === "rank" &&
    identifier === "refresh" &&
    !action &&
    method === "POST"
  ) {
    parse(z.object({}).strict(), await body(request));
    return json({ rank_history: await refreshRank(repo) });
  }
  if (
    resource === "refresh" &&
    identifier &&
    method === "POST" &&
    action === "step"
  )
    return json(publicJob(await stepRefresh(repo, identifier)));
  if (resource === "refresh" && identifier && method === "GET") {
    const job = await repo.job(identifier);
    if (!job) throw new HttpError(404, "La actualización no existe.");
    return json(publicJob(job));
  }
  if (resource === "export" && method === "GET") {
    const player = await repo.player();
    if (!player) throw new HttpError(400, "No hay datos para exportar.");
    const summaries = await repo.listMatches();
    const matches = [];
    for (const m of summaries) matches.push(await repo.match(m.match_id));
    return json({
      schema_version: 3,
      export_kind: "full_analysis",
      generated_at: new Date().toISOString(),
      player,
      coaching_context: await repo.context(),
      matches,
      rank_history: await repo.rankHistory(),
      static_data: (await repo.meta("static_data")) || {},
      web_annotations: await repo.listAnnotations(),
      web_sessions: await repo.listSessions(),
      web_coaching: await chatRepository(profileId).backup(),
      web_workspace: await repo.workspace(),
    });
  }
  throw new HttpError(404, "Esta operación no existe.");
});
