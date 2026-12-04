/** Real SQLite behind the D1 surface used by Repository; no SQL string matching. */
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';

class SQLiteStatement {
  database: SQLiteD1;
  sql: string;
  values: unknown[];
  constructor(database: SQLiteD1, sql: string, values: unknown[] = []) {
    this.database = database; this.sql = sql; this.values = values;
  }
  bind(...values: unknown[]) {
    return new SQLiteStatement(this.database, this.sql, values.map((value) =>
      value instanceof ArrayBuffer ? new Uint8Array(value) : value,
    ));
  }
  execute() {
    const statement = this.database.sqlite.prepare(this.sql);
    if (statement.columns().length)
      return { success: true, meta: { changes: 0 }, results: statement.all(...this.values as never[]) };
    const result = statement.run(...this.values as never[]);
    return { success: true, meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid) }, results: [] };
  }
  async run() { return this.execute(); }
  async all<T>() {
    return { success: true, results: this.database.sqlite.prepare(this.sql).all(...this.values as never[]) as T[], meta: { changes: 0 } };
  }
  async first<T>(column?: string): Promise<T | null> {
    const result = this.database.sqlite.prepare(this.sql).get(...this.values as never[]);
    return (result === undefined ? null : column ? result[column] : result) as T | null;
  }
}

export class SQLiteD1 {
  sqlite = new DatabaseSync(':memory:');
  failBatchAt: number | null = null;
  constructor(seed?: { before: string; insert(sqlite: DatabaseSync): void }) {
    this.sqlite.exec('PRAGMA foreign_keys = ON');
    const directory = new URL('../../drizzle/', import.meta.url);
    const migrations = readdirSync(directory).filter(name => /^\d+.*\.sql$/.test(name)).sort();
    if (!migrations.length) throw new Error('Generate the actual migration with npm run db:generate before testing repository persistence.');
    if (seed && !migrations.includes(seed.before)) throw new Error(`Missing migration: ${seed.before}`);
    for (const file of migrations) {
      if (seed?.before === file) seed.insert(this.sqlite);
      this.sqlite.exec(readFileSync(new URL(file, directory), 'utf8'));
    }
  }
  prepare(sql: string) { return new SQLiteStatement(this, sql); }
  async batch(statements: SQLiteStatement[]) {
    const failAt = this.failBatchAt;
    if (failAt !== null && failAt < statements.length) this.failBatchAt = null;
    this.sqlite.exec('BEGIN IMMEDIATE');
    try {
      const result = statements.map((statement, index) => {
        if (index === failAt) throw new Error('Injected database batch failure');
        return statement.execute();
      });
      this.sqlite.exec('COMMIT');
      return result;
    } catch (error) { this.sqlite.exec('ROLLBACK'); throw error; }
  }
  asD1() { return this as unknown as D1Database; }
  close() { this.sqlite.close(); }
}

export class MemoryR2 {
  objects = new Map<string, string>();
  puts = 0;
  failPutAt: number | null = null;
  async put(key: string, value: string) {
    this.puts++;
    if (this.puts === this.failPutAt) throw new Error('Injected R2 write failure');
    this.objects.set(key, value);
    return { key };
  }
  async get(key: string) {
    const text = this.objects.get(key);
    return text === undefined ? null : { text: async () => text };
  }
  asR2() { return this as unknown as R2Bucket; }
}
