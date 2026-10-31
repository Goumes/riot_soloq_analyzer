import { z } from "zod";

export const leagueDirectorySchema = z
  .string()
  .trim()
  .max(4096)
  .refine(
    (value) =>
      !/[\0\r\n]/.test(value) &&
      !value.startsWith("\\\\") &&
      !value.startsWith("//") &&
      (value.startsWith("/") || /^[A-Za-z]:[\\/]/.test(value)),
    "Indica una carpeta local absoluta de League of Legends.",
  );
export const leagueSettingsSchema = z
  .object({
    league_dir: leagueDirectorySchema.nullable(),
  })
  .strict();
export type LeagueSettings = z.infer<typeof leagueSettingsSchema>;
export interface LeagueStatus {
  connected: boolean;
  host_supported?: boolean;
  error?: { code: string; message: string };
  client_region?: string | null;
}
