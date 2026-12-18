import { z } from "zod";
import { PLATFORMS } from "../lib/domain/importer.ts";
const membersSchema = z.array(z.strictObject({
  subject: z.string().regex(/^[a-f0-9]{64}$/),
  accounts: z.array(z.strictObject({
    platform: z.string().refine((value) => Object.hasOwn(PLATFORMS, value)),
    puuid: z.string().regex(/^[A-Za-z0-9_-]{1,256}$/),
    name: z.string().min(1).max(64),
    tag: z.string().min(1).max(64),
  })).min(1),
})).refine((members) => new Set(members.map(({ subject }) => subject)).size === members.length);

export async function authorizedDevice(token: string, config?: string) {
  if (!config || !/^[a-f0-9]{64}$/.test(token)) return;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  const id = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  try {
    return membersSchema.parse(JSON.parse(config)).find(member => member.subject === id);
  } catch {
    return undefined;
  }
}
