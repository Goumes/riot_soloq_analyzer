import test from "node:test";
import assert from "node:assert/strict";
import { replayAvailabilitySchema } from "../lib/domain/replays.ts";

test("an expired or unverified replay cannot claim download or playback permission", () => {
  const expired = {
    availability: "expired",
    availability_label: "Caducada",
    message: "Riot ya no ofrece esta repetición.",
    can_download: false,
    can_watch: false,
    should_poll: false,
  };
  assert.equal(replayAvailabilitySchema.safeParse(expired).success, true);
  for (const contradictory of [
    { ...expired, can_download: true },
    { ...expired, can_watch: true },
    { ...expired, should_poll: true },
    { ...expired, availability: "newState" },
    { state: "download", can_watch: false },
  ])
    assert.equal(
      replayAvailabilitySchema.safeParse(contradictory).success,
      false,
    );
});
