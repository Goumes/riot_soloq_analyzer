import { DurableObject } from "cloudflare:workers";
import type { SyncState } from "./service.ts";

const GLOBAL_PER_SECOND = 20;
const GLOBAL_PER_WINDOW = 100;
const MEMBER_PER_WINDOW = 45;
const WINDOW_MS = 120_000;

export class RiotSyncCoordinator extends DurableObject<unknown> implements SyncState {
  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env);
    ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS requests (
        id INTEGER PRIMARY KEY,
        subject TEXT NOT NULL,
        at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS requests_at ON requests(at);
      CREATE TABLE IF NOT EXISTS cooldown (
        id INTEGER PRIMARY KEY CHECK(id = 1),
        until_ms INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS matches (
        account TEXT NOT NULL,
        match_id TEXT NOT NULL,
        PRIMARY KEY(account, match_id)
      );
    `);
  }

  async reserve(member: string, now: number) {
    const { sql } = this.ctx.storage;
    return this.ctx.storage.transactionSync(() => {
      const pause = sql.exec<{ until_ms: number }>("SELECT until_ms FROM cooldown WHERE id = 1").toArray()[0];
      if (pause && pause.until_ms > now) return pause.until_ms;

      sql.exec("DELETE FROM requests WHERE at <= ?", now - WINDOW_MS);
      const active = sql.exec<{ subject: string; at: number }>(
        "SELECT subject, at FROM requests ORDER BY at, id",
      ).toArray();
      const lastSecond = active.filter((sample) => sample.at > now - 1000);
      const byMember = active.filter((sample) => sample.subject === member);
      const waitUntil = Math.max(
        lastSecond.length >= GLOBAL_PER_SECOND ? lastSecond[0].at + 1000 : now,
        active.length >= GLOBAL_PER_WINDOW ? active[0].at + WINDOW_MS : now,
        byMember.length >= MEMBER_PER_WINDOW ? byMember[0].at + WINDOW_MS : now,
      );
      if (waitUntil === now) sql.exec("INSERT INTO requests(subject, at) VALUES (?, ?)", member, now);
      return waitUntil;
    });
  }

  async pause(until: number) {
    this.ctx.storage.sql.exec(`
      INSERT INTO cooldown(id, until_ms) VALUES (1, ?)
      ON CONFLICT(id) DO UPDATE SET until_ms = max(until_ms, excluded.until_ms)
    `, until);
  }

  async remember(account: string, matchIds: string[]) {
    this.ctx.storage.transactionSync(() => {
      for (const id of matchIds)
        this.ctx.storage.sql.exec("INSERT OR IGNORE INTO matches VALUES (?, ?)", account, id);
    });
  }

  async hasMatch(account: string, matchId: string) {
    return this.ctx.storage.sql.exec(
      "SELECT 1 FROM matches WHERE account = ? AND match_id = ?",
      account, matchId,
    ).toArray().length > 0;
  }
}
