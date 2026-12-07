import { z } from "zod";
import { MAX_BACKUP_MANIFEST_BYTES } from "../domain/backup-limits.ts";
import { ValidationError } from "../domain/importer.ts";
import { HttpError } from "./http.ts";

export const SEGMENTED_BACKUP_VERSION = 4;
export const MAX_BACKUP_SEGMENT_BYTES = 4 * 1024 * 1024;
export const MAX_BACKUP_SEGMENT_MATCHES = 250;
export const MAX_SEGMENTED_BACKUP_BYTES = 256 * 1024 * 1024;

const sections = [
  "profile",
  "matches",
  "rank",
  "annotations",
  "sessions",
  "chat",
] as const;
const sectionSchema = z.enum(sections);
const accountSchema = z
  .object({
    platform: z.string().regex(/^[a-z0-9]{2,12}$/),
    puuid: z.string().min(4).max(256),
  })
  .strict();
const descriptorSchema = z
  .object({
    section: sectionSchema,
    bytes: z.number().int().min(1).max(MAX_BACKUP_SEGMENT_BYTES),
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .strict();
const manifestSchema = z
  .object({
    schema_version: z.literal(SEGMENTED_BACKUP_VERSION),
    export_kind: z.literal("segmented_profile"),
    account: accountSchema,
    segments: z.array(descriptorSchema).min(1).max(1024),
  })
  .strict();

export type BackupSection = z.infer<typeof sectionSchema>;
export type BackupManifest = z.infer<typeof manifestSchema>;
const utf8 = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });

export function parseBackupJson(bytes: Uint8Array): unknown {
  try {
    return JSON.parse(decoder.decode(bytes));
  } catch {
    throw new ValidationError(
      "La copia segmentada contiene JSON o UTF-8 inválido.",
    );
  }
}

export function parseBackupManifest(bytes: Uint8Array): BackupManifest {
  if (bytes.byteLength > MAX_BACKUP_MANIFEST_BYTES)
    throw new HttpError(413, "El manifiesto de la copia es demasiado grande.");
  const result = manifestSchema.safeParse(parseBackupJson(bytes));
  if (!result.success)
    throw new ValidationError(
      "El manifiesto de la copia segmentada no es válido.",
    );
  const { segments } = result.data;
  if (segments[0].section !== "profile")
    throw new ValidationError("El primer segmento debe identificar el perfil.");
  let previousSection = 0;
  let total = bytes.byteLength + 1;
  for (const [index, segment] of segments.entries()) {
    const order = sections.indexOf(segment.section);
    if (order < previousSection || (order === 0 && index !== 0))
      throw new ValidationError("Los segmentos de la copia no están en orden.");
    previousSection = order;
    total += segment.bytes + 1;
  }
  if (total > MAX_SEGMENTED_BACKUP_BYTES)
    throw new HttpError(413, "La copia segmentada supera el límite total.");
  return result.data;
}

export async function backupDigest(
  bytes: Uint8Array<ArrayBuffer>,
): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

export async function encodeBackupSegment(
  section: BackupSection,
  account: BackupManifest["account"],
  records: unknown[],
) {
  const bytes = utf8.encode(JSON.stringify({ section, account, records }));
  if (bytes.byteLength > MAX_BACKUP_SEGMENT_BYTES)
    throw new HttpError(413, "Un segmento supera el límite de 4 MiB.");
  const descriptor = {
    section,
    bytes: bytes.byteLength,
    sha256: await backupDigest(bytes),
  };
  return { bytes, descriptor };
}

const segmentSchema = z
  .object({
    section: sectionSchema,
    account: accountSchema,
    records: z.array(z.unknown()).min(1),
  })
  .strict();

export async function verifyBackupSegment(
  manifest: BackupManifest,
  index: number,
  bytes: Uint8Array<ArrayBuffer>,
) {
  const descriptor = manifest.segments[index];
  if (
    !descriptor ||
    descriptor.bytes !== bytes.byteLength ||
    descriptor.sha256 !== (await backupDigest(bytes))
  )
    throw new ValidationError(
      "El tamaño o la huella del segmento no coincide.",
    );
  const result = segmentSchema.safeParse(parseBackupJson(bytes));
  if (!result.success || result.data.section !== descriptor.section)
    throw new ValidationError(
      "El contenido del segmento no coincide con el manifiesto.",
    );
  const { account, section, records } = result.data;
  if (
    account.platform !== manifest.account.platform ||
    account.puuid !== manifest.account.puuid
  )
    throw new ValidationError("El segmento pertenece a otro perfil.");
  if (
    (section === "profile" && records.length !== 1) ||
    (section === "matches" && records.length > MAX_BACKUP_SEGMENT_MATCHES)
  )
    throw new ValidationError(
      "El número de registros del segmento no es válido.",
    );
  return { section, records };
}

// The framing uses one UTF-8 JSON value per line. Check each declared length
// before allocating its buffer and verify original bytes before parsing.
export async function* readBackupFrames(
  stream: ReadableStream<Uint8Array>,
  firstSegment = 0,
): AsyncGenerator<Uint8Array<ArrayBuffer>> {
  const reader = stream.getReader();
  let frame = new Uint8Array(MAX_BACKUP_MANIFEST_BYTES);
  let length = 0;
  let wireBytes = 0;
  let manifest: BackupManifest | undefined;
  let index = firstSegment;
  let completed = false;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      wireBytes += value.byteLength;
      if (wireBytes > MAX_SEGMENTED_BACKUP_BYTES)
        throw new HttpError(413, "La copia segmentada supera el límite total.");
      let offset = 0;
      while (offset < value.length) {
        const separator = value.indexOf(10, offset);
        const end = separator === -1 ? value.length : separator;
        if (length + end - offset > frame.length)
          throw new HttpError(413, "Un segmento supera su tamaño declarado.");
        frame.set(value.subarray(offset, end), length);
        length += end - offset;
        if (separator === -1) break;
        if (!manifest) {
          const first = frame.slice(0, length);
          manifest = parseBackupManifest(first);
          if (
            !Number.isInteger(firstSegment) ||
            firstSegment < 0 ||
            firstSegment > manifest.segments.length
          )
            throw new ValidationError(
              "La posición de reanudación no es válida.",
            );
          yield first;
        } else {
          if (length !== manifest.segments[index]?.bytes)
            throw new ValidationError(
              "El segmento está incompleto o fuera del manifiesto.",
            );
          yield frame;
          index += 1;
        }
        frame = new Uint8Array(manifest.segments[index]?.bytes ?? 0);
        length = 0;
        offset = separator + 1;
      }
    }
    if (!manifest || index !== manifest.segments.length || length)
      throw new ValidationError("La copia segmentada está incompleta.");
    completed = true;
  } finally {
    if (!completed) await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
