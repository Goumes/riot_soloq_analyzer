/** One bound profile value shared by all predicates, including nested subqueries. */
export function profileStatement(
  db: D1Database,
  profileId: string,
  sql: string,
  ...values: unknown[]
): D1PreparedStatement {
  return db
    .prepare(`WITH current_profile(profile_id) AS (SELECT ?) ${sql}`)
    .bind(profileId, ...values);
}
