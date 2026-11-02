/** Preserve an explicitly empty selection; replace a wholly stale selection after a role/data change. */
export function availableSelection(
  stored: string[],
  available: string[],
  fallback: string[] = available,
) {
  const allowed = new Set(available);
  const current = [...new Set(stored)].filter((id) => allowed.has(id));
  return stored.length > 0 && current.length === 0
    ? fallback.filter((id) => allowed.has(id))
    : current;
}
