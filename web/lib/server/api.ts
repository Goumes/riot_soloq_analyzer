import { savePersonalRecord } from "./personal-records.ts";
import { checkOutcomeEdits, confirmOutcome } from "./training-outcomes.ts";
import { analysisProvenanceCounters } from "../domain/analysis-provenance.ts";
import { z } from "zod";
import {
  annotationInputSchema,
  sessionInputSchema,
} from "../domain/records.ts";
import type {
  Annotation,
  CoachingContext,
  CoachSession,
  Goal,
} from "../domain/types.ts";
import {
  parseDocument,
  record,
  validateContext,
  ValidationError,
} from "../domain/importer.ts";
import { refreshActions } from "../domain/types.ts";
import { body, HttpError, json, route } from "./http.ts";
import {
  repository,
  profilesRepository,
  storage,
  runtimeSecret,
  localBackupRuntime,
  replayRuntime,
  replayCheck,
  replaySettings,
} from "./resources.ts";
import { buildBootstrap } from "./bootstrap.ts";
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
import {
  handleChatApi,
  handleCoachCallback,
  readCoachCallback,
} from "./chat-api.ts";
import { PROFILE_HEADER, profileIdSchema } from "../domain/profiles.ts";
import { callbackProfile, resolveProfilePlayer } from "./profiles.ts";
import { workspaceEntrySchema } from "../domain/workspace.ts";
import { evolutionMoments } from "./evolution-moments.ts";
import { requireWebOrigin, requireWorkspaceOwner } from "./identity.ts";
import { exportProfileBackup } from "./backup.ts";
import {
  exportSegmentedProfile,
  restoreSegmentedProfile,
  segmentedBackupProgress,
} from "./local-profile-backup.ts";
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
  const previous = await repo.context();
  checkOutcomeEdits(previous, next);
  await repo.saveContextRecord(next, undefined, previous);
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
export const handler = route(
  async (request, path: string[]) => {
    const [resource, identifier, action] = path;
    const method = request.method;
    if (resource === "health" && !identifier && method === "GET")
      return json({ service: "soloq-lab", protocol: 1 });
    const owner = await requireWorkspaceOwner(request, {
      team: runtimeSecret("SOLOQ_ACCESS_TEAM"),
      audience: runtimeSecret("SOLOQ_ACCESS_AUDIENCE"),
      local: runtimeSecret("SOLOQ_LOCAL_DEV"),
    });
    const desktop = runtimeSecret("SOLOQ_LOCAL_DESKTOP") === "1";
    if (desktop) {
      const origin = request.headers.get("origin");
      const site = request.headers.get("sec-fetch-site");
      if (
        (origin !== null && origin !== new URL(request.url).origin) ||
        (site !== null && site !== "same-origin" && site !== "none")
      )
        throw new HttpError(
          403,
          "La solicitud debe venir de tu espacio local.",
        );
    }
    if (owner.hosted) requireWebOrigin(request);
    const callback = await readCoachCallback(
      request,
      path,
      runtimeSecret("SOLOQ_COACH_BRIDGE_TOKEN") || "",
      owner.hosted,
    );
    if (callback) {
      const profileId = await callbackProfile(
        storage().db,
        owner.id,
        callback.threadId,
        callback.runId,
      );
      return handleCoachCallback(
        callback,
        chatDependencies(repository(profileId, owner), owner.hosted),
      );
    }
    if (desktop) requireWebOrigin(request);
    const riotSync = desktop
      ? (await import("./riot-sync-runtime.ts")).desktopRiotSync()
      : undefined;
    if (
      riotSync &&
      resource === "settings" &&
      identifier === "riot-device" &&
      path.length === 2 &&
      method === "POST"
    ) {
      parse(z.object({}).strict(), await body(request));
      return json({ id: await riotSync.deviceId() });
    }
    if (
      desktop &&
      resource === "settings" &&
      identifier === "analysis-provenance" &&
      !action &&
      path.length === 2 &&
      method === "GET"
    )
      return json(analysisProvenanceCounters());
    const persistentDesktop =
      desktop &&
      !owner.hosted &&
      runtimeSecret("SOLOQ_DESKTOP_PERSISTENT") === "1";
    const replay = persistentDesktop ? replayRuntime() : undefined;
    const diagnostic = persistentDesktop && !replay ? replayCheck() : undefined;
    const settings = persistentDesktop ? replaySettings() : undefined;
    const settingsGeneration = settings?.generation;
    const generation = replay?.generation;
    const profiles = profilesRepository(owner);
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
      replay?.reset();
      await settings?.reset();
      return json({ ok: true });
    }
    if (resource === "profiles" && !identifier && method === "POST") {
      const input = await body(request, 30 * 1024 * 1024);
      const created = await profiles.create(input, (riotId, platform) =>
        resolveProfilePlayer(
          repository(owner.homeProfile, owner),
          riotId,
          platform,
        ),
      );
      return json(created, 201);
    }
    const candidate = request.headers.get(PROFILE_HEADER);
    const profileId = await profiles.requireOwned(
      candidate || (await profiles.preferred()),
    );
    if (
      resource === "profiles" &&
      method === "PATCH" &&
      identifier === profileId
    )
      return json(await profiles.update(profileId, await body(request)));
    const repo = repository(profileId, owner);
    if (
      (resource === "replay-check" || resource === "replay-settings") &&
      identifier &&
      path.length === 2 &&
      method === "POST"
    ) {
      if (resource === "replay-check" ? !diagnostic : !settings)
        throw new HttpError(404, "Preparación no disponible.");
      if (candidate !== profileId || profileId !== (await profiles.preferred()))
        throw new HttpError(409, "Vuelve a seleccionar tu perfil.");
      const { prepareReplay } = await import("./replay-control.ts");
      return prepareReplay(
        request,
        repo,
        identifier,
        resource === "replay-check"
          ? { diagnostic, settings, generation: settingsGeneration }
          : { settings, generation: settingsGeneration },
      );
    }
    if (
      resource === "replay" &&
      identifier &&
      path.length === 2 &&
      method === "POST"
    ) {
      if (!replay)
        throw new HttpError(404, "Control de repetición no disponible.");
      if (candidate !== profileId || profileId !== (await profiles.preferred()))
        throw new HttpError(409, "Vuelve a seleccionar tu perfil.");
      const { controlReplay } = await import("./replay-control.ts");
      return controlReplay(request, repo, identifier, replay, generation);
    }
    const localBackup = desktop && localBackupRuntime();
    if (
      resource === "backup" &&
      identifier === "segmented" &&
      path.length === 2
    ) {
      if (!localBackup)
        throw new HttpError(
          404,
          "La copia segmentada requiere el almacén local.",
        );
      if (method === "GET") {
        const resume = new URL(request.url).searchParams.get("resume");
        if (resume !== null)
          return segmentedBackupProgress(localBackup, profileId, resume);
        return exportSegmentedProfile(localBackup, profileId, owner.id);
      }
      if (method === "POST")
        return restoreSegmentedProfile(
          localBackup,
          profileId,
          owner.id,
          request,
          await repo.player(),
        );
    }
    if (resource === "workspace" && method === "PATCH") {
      const value = parse(workspaceEntrySchema, await body(request));
      await repo.saveWorkspace(value.key, value.value);
      return json({ ok: true });
    }
    if (resource === "workspace" && method === "GET")
      return json(await repo.workspace());
    if (resource === "coach" && identifier !== "packet")
      return handleChatApi(request, path, chatDependencies(repo, owner.hosted));
    if (
      resource === "evolution" &&
      identifier === "moments" &&
      !action &&
      method === "POST"
    )
      return json(await evolutionMoments(repo, await body(request)));
    if (resource === "bootstrap" && method === "GET")
      return json(
        await buildBootstrap(
          repo,
          profiles,
          owner.hosted,
          runtimeSecret("RIOT_API_KEY"),
          Boolean(localBackup),
          Boolean(riotSync),
          Boolean(replay),
          Boolean(diagnostic),
        ),
      );
    if (resource === "matches" && identifier && method === "GET") {
      const match = await repo.match(identifier);
      if (!match) throw new HttpError(404, "La partida no está disponible.");
      return json(match);
    }
    if (resource === "import" && method === "POST") {
      const parsed = parseDocument(await body(request, 30 * 1024 * 1024));
      return json(await repo.importDocument(parsed));
    }
    if (
      resource === "personal-training" &&
      method === "POST" &&
      path.length === 1
    )
      return json(await savePersonalRecord(repo, await body(request)));
    if (resource === "context" && method === "GET")
      return json(await repo.context());
    if (resource === "context" && method === "PUT") {
      const player = await repo.player();
      if (!player) throw new HttpError(400, "Importa tus partidas primero.");
      const next = validateContext(await body(request), player);
      return json(await saveContext(repo, next));
    }
    if (
      resource === "training-outcomes" &&
      path.length === 1 &&
      method === "POST"
    )
      return json(
        await confirmOutcome(
          repo,
          chatRepository(profileId),
          await body(request),
        ),
      );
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
      checkOutcomeEdits(previous, context);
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
      if (old.practice)
        throw new ValidationError("Corrige este registro desde el ejercicio.");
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
        throw new HttpError(
          400,
          "Añade una cuenta para comprobar la conexión.",
        );
      await resolveProfilePlayer(repo, player.riot_id, player.platform);
      return json({ ok: true, checked_at: new Date().toISOString() });
    }
    if (resource === "refresh" && method === "POST" && !identifier) {
      const { action } = parse(
        z.object({ action: z.enum(refreshActions).optional() }).strict(),
        await body(request),
      );
      return json(publicJob(await startRefresh(repo, action)));
    }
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
      return exportProfileBackup(repo, chatRepository(profileId));
    }
    throw new HttpError(404, "Esta operación no existe.");
  },
  (type, path) =>
    type === "application/x-ndjson" &&
    path.length === 2 &&
    path[0] === "backup" &&
    path[1] === "segmented",
);
