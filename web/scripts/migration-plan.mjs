import { createHash } from "node:crypto";

export function migrationHash(sql) {
  return createHash("sha256").update(sql).digest("hex");
}

function canonicalSql(sql) {
  return sql
    .replace(/[`\"]/g, "")
    .replace(/\bIF\s+NOT\s+EXISTS\b/gi, "")
    .replace(/\s+/g, "")
    .replace(/;$/, "")
    .toLowerCase();
}

/** Adopt only a complete, structurally identical schema created before the ledger. */
export function planMigrations(files, objects, applied, checksums) {
  const byName = new Map(files.map((file) => [file.name, file]));
  for (const name of applied) {
    if (!byName.has(name))
      throw new Error(
        `Falta una migración aplicada: ${name}. Restaura el archivo antes de continuar.`,
      );
    const hash = checksums.get(name);
    if (hash && hash !== migrationHash(byName.get(name).sql))
      throw new Error(
        `La migración aplicada ${name} ha cambiado. Añade una nueva migración en su lugar.`,
      );
  }
  const schema = new Map(objects.map((object) => [object.name, object.sql]));
  const adopt = [];
  for (const file of files) {
    if (applied.has(file.name)) continue;
    // Only CREATE-only bootstrap migrations can be adopted from a legacy schema.
    // A later table rebuild legitimately reuses existing index names.
    if (
      /(?:^|;)\s*(?:--[^\n]*\n\s*)*(?:ALTER|DROP|INSERT|UPDATE|DELETE|PRAGMA)\b/i.test(
        file.sql,
      )
    )
      continue;
    const definitions = [
      ...file.sql.matchAll(
        /CREATE\s+(?:UNIQUE\s+)?(?:TABLE|INDEX)\s+[`\"]?(\w+)[`\"]?[^;]*;/gi,
      ),
    ];
    if (!definitions.length) continue;
    const existing = definitions.filter((match) => schema.has(match[1]));
    if (!existing.length) continue;
    if (
      existing.length !== definitions.length ||
      existing.some(
        (match) =>
          canonicalSql(match[0]) !== canonicalSql(schema.get(match[1]) || ""),
      )
    )
      throw new Error(
        `La base existente no coincide con ${file.name}. No se ha recreado ni eliminado ninguna tabla.`,
      );
    adopt.push(file.name);
  }
  return { adopt };
}
