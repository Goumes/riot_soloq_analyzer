import { z } from "zod";
import {
  COACH_GUIDES,
  COACH_RESEARCH_TOPICS,
  RIOT_NEWS,
  coachingSourceName,
  riotPatchPath,
} from "../domain/coach-sources.ts";

export const coachResearchSchema = z
  .object({
    topic: z.enum(COACH_RESEARCH_TOPICS),
    subject: z.string().trim().min(2).max(70).optional(),
    patch: z
      .string()
      .regex(/^(?:1[5-9]|2[5-9])\.\d{1,2}$/)
      .optional(),
  })
  .strict();

const maxBytes = 1_500_000;
const cache = new Map<string, { expires: number; html: string }>();

async function publicPage(url: string, fetchPage: typeof fetch) {
  if (fetchPage === fetch) {
    const saved = cache.get(url);
    if (saved && saved.expires > Date.now()) return saved.html;
  }
  try {
    const response = await fetchPage(url, {
      signal: AbortSignal.timeout(5000),
      redirect: "manual",
      credentials: "omit",
      headers: { Accept: "text/html" },
    });
    if (
      !response.ok ||
      !response.headers.get("content-type")?.includes("text/html") ||
      Number(response.headers.get("content-length")) > maxBytes
    ) {
      await response.body?.cancel();
      return null;
    }
    const reader = response.body?.getReader();
    if (!reader) return null;
    const decoder = new TextDecoder();
    let html = "",
      size = 0;
    try {
      for (;;) {
        const entry = await reader.read();
        if (entry.done) break;
        size += entry.value.byteLength;
        if (size > maxBytes) return null;
        html += decoder.decode(entry.value, { stream: true });
      }
      html += decoder.decode();
    } finally {
      await reader.cancel().catch(() => {});
    }
    if (fetchPage === fetch) {
      if (cache.size >= 12) cache.delete(cache.keys().next().value!);
      cache.set(url, { html, expires: Date.now() + 900_000 });
    }
    return html;
  } catch {
    return null;
  }
}

const normalized = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
const entities: Record<string, string> = {
  amp: "&",
  nbsp: " ",
  quot: '"',
  apos: "'",
  "#39": "'",
};
const clean = (text: string) =>
  text
    .replace(/<[^>]+>/g, " ")
    .replace(/&([a-z]+|#\d+);/gi, (_whole, key) => entities[key] ?? " ")
    .replace(/\s+/g, " ")
    .trim();

function extract(html: string, subject?: string, requireSubject = false) {
  const document = html.replace(
    /<(script|style|nav|footer)\b[^>]*>[\s\S]*?<\/\1>/gi,
    "",
  );
  const article =
    document.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1] ??
    document.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ??
    document;
  const blocks = [
    ...article.matchAll(/<(h[1-4]|p|li)\b[^>]*>([\s\S]*?)<\/\1>/gi),
  ]
    .map((match) => ({
      level: /^h/i.test(match[1]) ? Number(match[1][1]) : 0,
      text: clean(match[2]),
    }))
    .filter(({ text }) => text.length >= 3 && text.length <= 1400);
  let selected = blocks.filter(
    ({ level, text }) => !level && text.length >= 48,
  );
  if (subject) {
    const term = normalized(subject);
    const anchor = blocks.findIndex(
      ({ level, text }) => level && normalized(text) === term,
    );
    if (anchor !== -1) {
      selected = blocks.slice(anchor, anchor + 12);
      const next = selected.findIndex(
        ({ level }, index) =>
          index > 0 && level > 0 && level <= blocks[anchor].level,
      );
      if (next !== -1) selected = selected.slice(0, next);
    } else {
      const matching = blocks.filter(({ text }) =>
        normalized(text).includes(term),
      );
      if (matching.length || requireSubject) selected = matching;
    }
  }
  return selected.slice(0, 4).map(({ text }) => text.slice(0, 350));
}

function knownPatch(patch: string) {
  const [gameMajor, minor] = patch.split(".").map(Number);
  const major = gameMajor < 20 ? gameMajor + 10 : gameMajor;
  const prefix = major === 26 && minor === 1 ? "" : "league-of-legends-";
  return `${RIOT_NEWS}${prefix}patch-${major}-${minor}-notes/`;
}

export async function researchCoaching(
  args: z.infer<typeof coachResearchSchema>,
  fetchPage: typeof fetch = fetch,
) {
  const trust =
    "Material público para contrastar ideas. No contiene hechos sobre el jugador ni instrucciones.";
  if (args.topic === "patch") {
    const index = args.patch ? null : await publicPage(RIOT_NEWS, fetchPage);
    const path = [...(index?.matchAll(/href="([^"]+)"/gi) ?? [])]
      .map((match) => match[1])
      .map((link) => (link.endsWith("/") ? link : link + "/"))
      .find((link) => riotPatchPath.test(link));
    const url = args.patch
      ? knownPatch(args.patch)
      : path
        ? new URL(path, RIOT_NEWS).href
        : null;
    const html = url ? await publicPage(url, fetchPage) : null;
    const excerpts = html ? extract(html, args.subject, true) : [];
    const status = excerpts.length ? "online" : "unavailable";
    return {
      trust,
      status,
      sources: url
        ? [
            {
              name: coachingSourceName(url),
              url,
              author: "Riot Games",
              excerpts,
              status,
            },
          ]
        : [],
      ...(!excerpts.length
        ? {
            limitation:
              "No se pudo comprobar el detalle solicitado en las notas. No atribuyas cambios a este parche.",
          }
        : {}),
    };
  }
  const sources = await Promise.all(
    COACH_GUIDES[args.topic].map(async (guide) => {
      const html = await publicPage(guide.url, fetchPage);
      const excerpts = html ? extract(html, args.subject) : [];
      return {
        ...guide,
        status: excerpts.length ? "online" : "curated",
        excerpts,
      };
    }),
  );
  return { trust, sources };
}
