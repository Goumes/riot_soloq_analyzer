import { DatabaseSync } from "node:sqlite";

class Statement {
  constructor(db, sql, values = []) {
    this.db = db;
    this.sql = sql;
    this.values = values;
  }

  bind(...values) {
    return new Statement(this.db, this.sql, values.map((value) =>
      value instanceof ArrayBuffer ? new Uint8Array(value) : value,
    ));
  }

  execute() {
    const statement = this.db.prepare(this.sql);
    if (statement.columns().length) {
      return { success: true, results: statement.all(...this.values), meta: { changes: 0 } };
    }
    const result = statement.run(...this.values);
    return {
      success: true,
      results: [],
      meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid) },
    };
  }

  async all() {
    return this.execute();
  }

  async run() {
    return this.execute();
  }

  async first(column) {
    const row = this.db.prepare(this.sql).get(...this.values);
    if (row === undefined) return null;
    return column === undefined ? row : row[column];
  }
}

function connect(filename) {
  const db = new DatabaseSync(filename);
  try {
    db.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON");
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

function binding(db, withinTransaction = false) {
  return {
    prepare: (sql) => new Statement(db, sql),
    async batch(statements) {
      db.exec(withinTransaction ? "SAVEPOINT soloq_batch" : "BEGIN IMMEDIATE");
      try {
        const results = statements.map((statement) => statement.execute());
        db.exec(withinTransaction ? "RELEASE soloq_batch" : "COMMIT");
        return results;
      } catch (error) {
        db.exec(withinTransaction
          ? "ROLLBACK TO soloq_batch; RELEASE soloq_batch"
          : "ROLLBACK");
        throw error;
      }
    },
  };
}

export function openSQLite(filename) {
  const db = connect(filename);
  return {
    ...binding(db),
    close: () => db.close(),
    async transaction(mode, visit) {
      const connection = connect(filename);
      try {
        if (mode === "read") connection.exec("PRAGMA query_only = ON");
        connection.exec(mode === "write" ? "BEGIN IMMEDIATE" : "BEGIN");
        try {
          const result = await visit(binding(connection, true));
          connection.exec("COMMIT");
          return result;
        } catch (error) {
          connection.exec("ROLLBACK");
          throw error;
        }
      } finally {
        connection.close();
      }
    },
  };
}
