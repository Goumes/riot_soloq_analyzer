import {
  integer,
  sqliteTable,
  text,
  index,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
export const appMeta = sqliteTable("app_meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: text("updated_at").notNull(),
});
export const matches = sqliteTable(
  "matches",
  {
    id: text("id").primaryKey(),
    payloadKey: text("payload_key").notNull(),
    summary: text("summary").notNull(),
    startTime: integer("start_time").notNull(),
    champion: text("champion").notNull(),
    role: text("role").notNull(),
    patch: text("patch").notNull(),
    reviewStatus: text("review_status").notNull().default("pending"),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [index("matches_start_idx").on(t.startTime)],
);
export const annotations = sqliteTable(
  "annotations",
  {
    id: text("id").primaryKey(),
    matchId: text("match_id")
      .notNull()
      .references(() => matches.id),
    payload: text("payload").notNull(),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [index("annotations_match_idx").on(t.matchId)],
);
export const sessions = sqliteTable("coach_sessions", {
  id: text("id").primaryKey(),
  payload: text("payload").notNull(),
  createdAt: text("created_at").notNull(),
});
export const refreshJobs = sqliteTable("refresh_jobs", {
  id: text("id").primaryKey(),
  status: text("status").notNull(),
  payload: text("payload").notNull(),
  updatedAt: text("updated_at").notNull(),
  leaseUntil: integer("lease_until").notNull().default(0),
});
export const chatThreads = sqliteTable("chat_threads", {
  id: text("id").primaryKey(),
  payload: text("payload").notNull(),
  activeRunId: text("active_run_id"),
  leaseUntil: integer("lease_until").notNull().default(0),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});
export const chatMessages = sqliteTable(
  "chat_messages",
  {
    id: text("id").primaryKey(),
    threadId: text("thread_id")
      .notNull()
      .references(() => chatThreads.id),
    role: text("role").notNull(),
    requestId: text("request_id").notNull(),
    runId: text("run_id").notNull(),
    payload: text("payload").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    index("chat_messages_thread_idx").on(t.threadId),
    uniqueIndex("chat_messages_request_role_idx").on(
      t.threadId,
      t.requestId,
      t.role,
    ),
  ],
);
export const chatSnapshots = sqliteTable("chat_snapshots", {
  id: text("id").primaryKey(),
  threadId: text("thread_id")
    .notNull()
    .references(() => chatThreads.id),
  runId: text("run_id").notNull(),
  payloadKey: text("payload_key").notNull(),
  createdAt: text("created_at").notNull(),
});
export const chatProposals = sqliteTable("chat_proposals", {
  id: text("id").primaryKey(),
  threadId: text("thread_id")
    .notNull()
    .references(() => chatThreads.id),
  runId: text("run_id").notNull(),
  payload: text("payload").notNull(),
  createdAt: text("created_at").notNull(),
});
