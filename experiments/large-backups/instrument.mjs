export function trackDatabase(db) {
  const calls = { prepared: 0, batches: 0, batchStatements: 0, largestBatch: 0 };
  instrument(db);
  const transaction = db.transaction?.bind(db);
  if (transaction) db.transaction = (mode, visit) => transaction(mode, (connection) => {
    instrument(connection);
    return visit(connection);
  });
  return () => ({ ...calls });

  function instrument(connection) {
    const prepare = connection.prepare.bind(connection);
    const batch = connection.batch.bind(connection);
    connection.prepare = (sql) => {
      calls.prepared++;
      return prepare(sql);
    };
    connection.batch = (statements) => {
      calls.batches++;
      calls.batchStatements += statements.length;
      calls.largestBatch = Math.max(calls.largestBatch, statements.length);
      return batch(statements);
    };
  }
}
