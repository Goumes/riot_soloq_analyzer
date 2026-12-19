import { practiceSchema } from "./personal-records.ts";
import { z } from "zod";
const id = z.string().min(1).max(150);
const safeUrl = z
  .string()
  .max(2000)
  .refine((value) => {
    try {
      const u = new URL(value);
      return (
        ["https:", "http:"].includes(u.protocol) && !u.username && !u.password
      );
    } catch {
      return false;
    }
  }, "Usa una URL de vídeo http o https.");
export const annotationInputSchema = z
  .object({
    match_id: z.string().regex(/^[A-Z0-9]+_[0-9]+$/),
    event_id: id.nullable().optional(),
    goal_id: id.nullable().optional(),
    timestamp_seconds: z.number().finite().min(0).nullable().optional(),
    kind: z
      .enum(["reflection", "positive", "question", "review"])
      .default("reflection"),
    body: z.string().trim().min(1).max(12000),
    decision: z.string().max(5000).optional(),
    alternative: z.string().max(5000).optional(),
    exercise_applied: z.boolean().nullable().optional(),
    vod_url: safeUrl.nullable().optional(),
    vod_offset_seconds: z.number().finite().min(-86400).max(86400).default(0),
  })
  .strict();
export const sessionInputSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    body: z.string().trim().min(1).max(100000),
    match_ids: z.array(id).max(100).default([]),
    goal_ids: z.array(id).max(30).default([]),
    proposals: z.array(z.record(z.string(), z.unknown())).max(20).optional(),
  })
  .strict();
export const annotationRecordSchema = annotationInputSchema
  .extend({
    practice: practiceSchema.optional(),
    body: z.string().trim().max(12000),
    id,
    created_at: z.string().datetime({ offset: true }),
    updated_at: z.string().datetime({ offset: true }),
  })
  .refine(
    (note) => !!note.body || !!note.practice,
    "La nota necesita texto o una respuesta de práctica.",
  );
export const sessionRecordSchema = sessionInputSchema.extend({
  id,
  created_at: z.string().datetime({ offset: true }),
});
