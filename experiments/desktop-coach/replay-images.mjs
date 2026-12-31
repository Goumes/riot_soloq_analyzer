// Synthetic host-to-bridge fixture. Pipe stdout directly to the Python verifier.
import { prepareFrames } from "../../desktop/replay-frames.mjs";

let clock = { paused: false, speed: 1, time: 12 };
const selection = await prepareFrames({
  times: [0, 754, 900],
  duration: 900,
  signal: new AbortController().signal,
  instance: "fixture",
  verifyCapture: () => true,
  playback: (next) => (clock = next ?? clock),
  window: {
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
});
process.stdout.write(JSON.stringify(selection.consume([0, 754, 900])));
