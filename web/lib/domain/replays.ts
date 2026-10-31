import { z } from "zod";

export const replayAvailabilitySchema = z
  .object({
    availability: z.enum([
      "unknown",
      "expired",
      "incompatible",
      "unavailable",
      "checking",
      "downloading",
      "downloadable",
      "downloaded",
      "disabled",
      "client_busy",
      "rate_limited",
    ]),
    availability_label: z.string().min(1),
    message: z.string().min(1),
    can_download: z.boolean(),
    can_watch: z.boolean(),
    should_poll: z.boolean(),
    download_percent: z.number().min(0).max(100).nullable().optional(),
    retry_after_seconds: z.number().int().nonnegative().optional(),
  })
  .refine(
    (value) =>
      (!value.can_download || value.availability === "downloadable") &&
      (!value.can_watch || value.availability === "downloaded") &&
      (!value.should_poll ||
        ["checking", "downloading"].includes(value.availability)),
    "El estado de la repetición no confirma una acción permitida.",
  );
export type ReplayAvailability = z.infer<typeof replayAvailabilitySchema>;
