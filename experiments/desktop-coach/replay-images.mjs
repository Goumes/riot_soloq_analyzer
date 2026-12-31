// Synthetic host-to-bridge fixture. Pipe stdout directly to the Python verifier.
import assert from "node:assert/strict";
import { HttpCoachBridge } from "../../web/lib/server/chat-bridge.ts";
import {
  coachSourceCatalog,
  replayCaptureInventory,
  validReplayReferences,
} from "../../web/lib/server/coach-evidence.ts";
import { replayRuntime } from "../../desktop/replay.mjs";

const target = {
  profile: "synthetic",
  match: "EUW1_1",
  duration: 900,
  thread: "synthetic-thread",
  seconds: 754,
  phase: "contrast",
};
const signal = new AbortController().signal;
const times = [0, 754, 900];
let clock = { paused: false, speed: 1, time: 12 };
const host = replayRuntime(
  () => ({
    downloadedReplay: true,
    liveGame: false,
    liveSpectator: false,
    compatible: true,
    instance: "fixture",
    match: target.match,
  }),
  (next) => (clock = { ...clock, ...next }),
  {
    select: () => 1,
    verified: () => true,
    capture() {
      const pixels = new Uint8Array(1920 * 1080 * 4);
      for (let i = 0; i < pixels.length; i += 4) {
        pixels[i] = clock.time % 256;
        pixels[i + 1] = (i / 4) % 1920;
        pixels[i + 2] = Math.floor(i / 4 / 1920);
        pixels[i + 3] = 255;
      }
      return {
        width: 1920,
        height: 1080,
        pixels,
        thumbWidth: 1,
        thumbHeight: 1,
        thumbnail: pixels.slice(0, 4),
      };
    },
  },
);
const { link } = await host.execute(target, { action: "link" }, signal);
const snapshotId = "00000000-0000-4000-8000-000000000001";
// Intercept the request in memory. No real bridge is started or contacted.
const token = "x".repeat(64);
const bridge = new HttpCoachBridge(
  "http://127.0.0.1:12345",
  token,
  async (_, init) => {
    process.stdout.write(init.body + "\n");
    return Response.json({ ok: true });
  },
);
for (const keep of [[], [754], times]) {
  const selection = await host.prepare(
    target,
    link,
    keep.length ? times : [],
    signal,
  );
  let visual = {};
  if (keep.length) {
    for (const time of times) if (!keep.includes(time)) selection.discard(time);
    const frames = await host.confirm(
      target,
      link,
      selection.selectionId,
      keep,
      { image_input: true, replay_image_transport: true },
      signal,
    );
    const sent = frames.map((frame) => frame.time);
    assert.deepEqual(sent, keep);
    visual = { replay_images: frames, replay_seconds: sent };
  } else selection.cancel();
  assert.deepEqual(selection.previews(), []);
  const inventory = await replayCaptureInventory(
    snapshotId,
    target.match,
    target.duration,
    keep,
  );
  const saved = {
    decision: { phase: target.phase },
    source_inventory: inventory,
    replay_seconds: keep,
  };
  assert.ok(
    await validReplayReferences(saved, snapshotId, {
      match_id: target.match,
      seconds: target.seconds,
    }),
  );
  assert.doesNotMatch(JSON.stringify(saved), /rgb|pixels|thumbnail|data:image/);
  const turn = {
    run_id: "synthetic-" + keep.length,
    app_thread_id: target.thread,
    model: "synthetic-model",
    effort: "low",
    tool_callback_url: "http://127.0.0.1:12345/api/coach/tools",
    tool_callback_token: token,
    instructions: "Separa la decisión del resultado.",
    prompt: JSON.stringify({
      question: "¿Qué opciones tenía en este instante?",
      source_inventory: coachSourceCatalog(inventory),
    }),
    ...visual,
  };
  await bridge.turn(turn);
  if (keep.length === 3)
    await assert.rejects(
      bridge.turn({ ...turn, prompt: "ñ".repeat(300000) }),
      /supera el límite/,
    );
}
host.reset();
