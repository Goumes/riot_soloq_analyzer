import {
  integer,
  blob,
  sqliteTable,
  text,
  index,
  uniqueIndex,
  primaryKey,
  foreignKey,
} from "drizzle-orm/sqlite-core";
export const profiles = sqliteTable(
  "profiles",
  {
    id: text("id").primaryKey(),
    label: text("label").notNull(),
    role: text("role").notNull().default("BOTTOM"),
    puuid: text("puuid"),
    platform: text("platform"),
    createdAt: text("created_at").notNull(),
    ownerId: text("owner_id").notNull().default("local"),
    ingestionRevision: integer("ingestion_revision").notNull().default(0),
  },
  (t) => [
    uniqueIndex("profiles_owner_account_idx").on(t.ownerId, t.puuid, t.platform),
    index("profiles_owner_idx").on(t.ownerId, t.createdAt, t.id),
  ],
);
export const payloadParts = sqliteTable(
  "payload_parts",
  {
    key: text("key").notNull(),
    part: integer("part").notNull(),
    bytes: blob("bytes", { mode: "buffer" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.key, t.part] })],
);
export const appMeta = sqliteTable(
  "app_meta",
  {
    profileId: text("profile_id").notNull().default("default"),
    key: text("key").notNull(),
    value: text("value").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.profileId, t.key] })],
);
export const matches = sqliteTable(
  "matches",
  {
    profileId: text("profile_id").notNull().default("default"),
    id: text("id").notNull(),
    payloadKey: text("payload_key").notNull(),
    summary: text("summary").notNull(),
    startTime: integer("start_time").notNull(),
    champion: text("champion").notNull(),
    role: text("role").notNull(),
    patch: text("patch").notNull(),
    reviewStatus: text("review_status").notNull().default("pending"),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.profileId, t.id] }),
    index("matches_start_idx").on(t.profileId, t.startTime),
  ],
);
export const annotations = sqliteTable(
  "annotations",
  {
    profileId: text("profile_id").notNull().default("default"),
    id: text("id").notNull(),
    matchId: text("match_id").notNull(),
    payload: text("payload").notNull(),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.profileId, t.id] }),
    index("annotations_match_idx").on(t.profileId, t.matchId),
    foreignKey({
      columns: [t.profileId, t.matchId],
      foreignColumns: [matches.profileId, matches.id],
    }),
  ],
);
export const sessions = sqliteTable(
  "coach_sessions",
  {
    profileId: text("profile_id").notNull().default("default"),
    id: text("id").notNull(),
    payload: text("payload").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.profileId, t.id] })],
);
export const refreshJobs = sqliteTable(
  "refresh_jobs",
  {
    profileId: text("profile_id").notNull().default("default"),
    id: text("id").notNull(),
    status: text("status").notNull(),
    payload: text("payload").notNull(),
    updatedAt: text("updated_at").notNull(),
    leaseUntil: integer("lease_until").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.profileId, t.id] })],
);
export const chatThreads = sqliteTable(
  "chat_threads",
  {
    profileId: text("profile_id").notNull().default("default"),
    id: text("id").notNull(),
    payload: text("payload").notNull(),
    activeRunId: text("active_run_id"),
    leaseUntil: integer("lease_until").notNull().default(0),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.profileId, t.id] })],
);
export const chatMessages = sqliteTable(
  "chat_messages",
  {
    profileId: text("profile_id").notNull().default("default"),
    id: text("id").notNull(),
    threadId: text("thread_id").notNull(),
    role: text("role").notNull(),
    requestId: text("request_id").notNull(),
    runId: text("run_id").notNull(),
    payload: text("payload").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.profileId, t.id] }),
    foreignKey({
      columns: [t.profileId, t.threadId],
      foreignColumns: [chatThreads.profileId, chatThreads.id],
    }),
    index("chat_messages_thread_idx").on(t.profileId, t.threadId),
    uniqueIndex("chat_messages_request_role_idx").on(
      t.profileId,
      t.threadId,
      t.requestId,
      t.role,
    ),
  ],
);
export const chatSnapshots = sqliteTable(
  "chat_snapshots",
  {
    profileId: text("profile_id").notNull().default("default"),
    id: text("id").notNull(),
    threadId: text("thread_id").notNull(),
    runId: text("run_id").notNull(),
    payloadKey: text("payload_key").notNull(),
    sourceBatches: text("source_batches").notNull().default("[]"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.profileId, t.id] }),
    foreignKey({
      columns: [t.profileId, t.threadId],
      foreignColumns: [chatThreads.profileId, chatThreads.id],
    }),
  ],
);
export const chatProposals = sqliteTable(
  "chat_proposals",
  {
    profileId: text("profile_id").notNull().default("default"),
    id: text("id").notNull(),
    threadId: text("thread_id").notNull(),
    runId: text("run_id").notNull(),
    payload: text("payload").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.profileId, t.id] }),
    foreignKey({
      columns: [t.profileId, t.threadId],
      foreignColumns: [chatThreads.profileId, chatThreads.id],
    }),
  ],
);
