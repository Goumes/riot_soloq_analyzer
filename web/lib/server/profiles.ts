import {
  newProfileSchema,
  profileDetailsSchema,
  DEFAULT_PROFILE_ID,
  profileIdSchema,
  type TrainingProfile,
} from "../domain/profiles.ts";
import {
  defaultContext,
  parseDocument,
  PLATFORMS,
  validatePlayer,
} from "../domain/importer.ts";
import type { Player } from "../domain/types.ts";
import { HttpError } from "./http.ts";
import { Repository } from "./repository.ts";
import { RiotGateway } from "./riot.ts";
import { localOwner, type WorkspaceOwner } from "./identity.ts";
import type { PayloadStore } from "./payload-store.ts";

type ProfileRow = {
  id: string;
  label: string;
  role: TrainingProfile["role"];
  created_at: string;
  player: string | null;
};
export class ProfilesRepository {
  constructor(
    private db: D1Database,
    private bucket: PayloadStore,
    private owner: WorkspaceOwner = localOwner,
  ) {}
  async list(): Promise<TrainingProfile[]> {
    const rows = await this.db
      .prepare(
        `SELECT p.id,p.label,p.role,p.created_at,m.value AS player
      FROM profiles p LEFT JOIN app_meta m ON m.profile_id=p.id AND m.key='player'
      WHERE p.owner_id=? AND p.puuid IS NOT NULL ORDER BY p.created_at,p.id`,
      )
      .bind(this.owner.id)
      .all<ProfileRow>();
    return rows.results.map((row) => ({
      ...row,
      player: row.player ? JSON.parse(row.player) : null,
    }));
  }
  async exists(id: string) {
    return !!(await this.db
      .prepare("SELECT id FROM profiles WHERE id=? AND owner_id=?")
      .bind(id, this.owner.id)
      .first());
  }
  async requireOwned(id: string) {
    const parsed = profileIdSchema.safeParse(id);
    if (!parsed.success)
      throw new HttpError(
        400,
        "El identificador del perfil no tiene un formato válido.",
      );
    if (!(await this.exists(parsed.data)))
      throw new HttpError(
        404,
        "Este perfil ya no está disponible. Selecciona otra cuenta.",
      );
    return parsed.data;
  }
  async preferred() {
    const saved = await new Repository(
      this.db,
      this.bucket,
      this.owner.homeProfile,
      this.owner.id,
    ).meta<string>("selected_profile");
    const parsed = profileIdSchema.safeParse(saved);
    if (parsed.success && (await this.exists(parsed.data))) return parsed.data;
    if (this.owner.hosted && !(await this.exists(this.owner.homeProfile)))
      await this.db
        .prepare(
          "INSERT INTO profiles(id,label,created_at,owner_id) VALUES(?,?,?,?) ON CONFLICT(id) DO NOTHING",
        )
        .bind(
          this.owner.homeProfile,
          "Mi entrenamiento",
          new Date().toISOString(),
          this.owner.id,
        )
        .run();
    return this.owner.homeProfile;
  }
  async select(id: string) {
    if (!(await this.exists(id)))
      throw new HttpError(404, "Esta cuenta no está disponible.");
    await new Repository(
      this.db,
      this.bucket,
      this.owner.homeProfile,
      this.owner.id,
    ).setMeta("selected_profile", id);
  }
  async update(id: string, input: unknown) {
    const value = profileDetailsSchema.safeParse(input);
    if (!value.success)
      throw new HttpError(400, "Revisa el nombre y el rol del entrenamiento.");
    const repo = new Repository(this.db, this.bucket, id, this.owner.id);
    const context = await repo.context();
    if (!context)
      throw new HttpError(404, "El entrenamiento no está disponible.");
    await repo.saveContextRecord(
      {
        ...context,
        player_profile: {
          ...context.player_profile,
          main_role: value.data.role,
        },
      },
      value.data.label,
    );
    return (await this.list()).find((profile) => profile.id === id)!;
  }
  async create(
    input: unknown,
    resolvePlayer?: (riotId: string, platform: string) => Promise<Player>,
  ) {
    const parsed = newProfileSchema.safeParse(input);
    if (!parsed.success)
      throw new HttpError(
        400,
        "Revisa el nombre del entrenamiento, el rol y la cuenta.",
      );
    const value = parsed.data;
    let document;
    if (value.document !== undefined) document = parseDocument(value.document);
    else {
      if (
        !value.riot_id ||
        !value.platform ||
        !PLATFORMS[value.platform] ||
        !resolvePlayer
      )
        throw new HttpError(
          400,
          "Indica Riot ID y región, o importa un JSON completo de esa cuenta.",
        );
      const player = validatePlayer(
        await resolvePlayer(value.riot_id, value.platform),
      );
      document = parseDocument({
        schema_version: 3,
        player,
        matches: [],
        coaching_context: defaultContext(player, value.role),
      });
    }
    const id = crypto.randomUUID();
    const repo = new Repository(this.db, this.bucket, id, this.owner.id);
    await repo.importDocument(document, {
      label: value.label,
      role: value.role,
    });
    return (await this.list()).find((profile) => profile.id === id)!;
  }
}

/** Shared Riot credentials and cooldown; account resolution never changes the selected profile. */
export async function resolveProfilePlayer(
  repo: Repository,
  riotId: string,
  platform: string,
) {
  const { riotKey } = await import("./riot-credentials.ts");
  const { runtimeSecret } = await import("./resources.ts");
  const client = new RiotGateway(riotKey(runtimeSecret("RIOT_API_KEY")), {
    beforeRequest: async () => {
      const until = await repo.meta<number>("riot_not_before");
      if (until && until > Date.now())
        throw new HttpError(
          429,
          "Riot ha pedido esperar antes de continuar.",
          Math.max(1, Math.ceil((until - Date.now()) / 1000)),
        );
    },
    rateLimited: (until) => repo.extendRiotCooldown(until),
  });
  return client.resolveAccount(riotId, platform);
}

/** Provider callbacks are bound to their persisted conversation, never a browser's selection. */
export async function callbackProfile(
  db: D1Database,
  threadId: string,
  runId?: string,
) {
  if (runId) {
    const active = await db
      .prepare(
        "SELECT profile_id FROM chat_threads WHERE id=? AND active_run_id=?",
      )
      .bind(threadId, runId)
      .all<{ profile_id: string }>();
    if (active.results.length === 1) return active.results[0].profile_id;
    if (active.results.length > 1)
      throw new HttpError(409, "El turno del callback es ambiguo.");
  }
  const rows = await db
    .prepare(
      `SELECT DISTINCT profile_id FROM chat_threads WHERE id=?
    ${runId ? "AND EXISTS (SELECT 1 FROM chat_messages m WHERE m.profile_id=chat_threads.profile_id AND m.thread_id=chat_threads.id AND m.run_id=?)" : ""}`,
    )
    .bind(...(runId ? [threadId, runId] : [threadId]))
    .all<{ profile_id: string }>();
  if (rows.results.length > 1)
    throw new HttpError(409, "La conversación del callback es ambigua.");
  return rows.results[0]?.profile_id || DEFAULT_PROFILE_ID;
}
