import { z } from "zod";

export const DEFAULT_COMPANION_URL = "http://127.0.0.1:8766";
export const companionUrlSchema = z
  .string()
  .url()
  .refine((value) => {
    const url = new URL(value);
    return (
      url.protocol === "http:" &&
      ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) &&
      !url.username &&
      !url.password &&
      !!url.port &&
      url.pathname === "/" &&
      !url.search &&
      !url.hash
    );
  }, "El Companion requiere una URL HTTP local con puerto.")
  .transform((value) => value.replace(/\/$/, ""));
