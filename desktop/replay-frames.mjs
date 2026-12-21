// Buffers are transferred exclusively to this selection by the window adapter.
function validate(value) {
  if (!value)
    throw new Error("No se pudo verificar la captura de la repetición.");
}

function release(frame) {
  for (const pixels of [frame?.pixels, frame?.thumbnail]) {
    if (pixels instanceof Uint8Array && pixels.byteLength) pixels.fill(0);
  }
}

function validPixels(pixels, width, height, maxWidth, maxHeight) {
  return (
    Number.isInteger(width) &&
    width > 0 &&
    width <= maxWidth &&
    Number.isInteger(height) &&
    height > 0 &&
    height <= maxHeight &&
    pixels instanceof Uint8Array &&
    pixels.buffer instanceof ArrayBuffer &&
    pixels.byteOffset === 0 &&
    pixels.buffer.byteLength === pixels.byteLength &&
    pixels.byteLength === 4 * width * height
  );
}

// Only opaque RGB leaves the adapter. Bound the raw size before base64 encoding.
function encode(time, { width, height, pixels }) {
  const scale = Math.min(1, 480 / width, 270 / height);
  const w = Math.max(1, Math.floor(width * scale));
  const h = Math.max(1, Math.floor(height * scale));
  const rgb = Buffer.alloc(3 * w * h);
  try {
    for (let y = 0; y < h; y++) {
      const row = Math.floor(((y + 0.5) * height) / h) * width;
      for (let x = 0; x < w; x++) {
        const offset = (row + Math.floor(((x + 0.5) * width) / w)) * 4;
        validate(pixels[offset + 3] === 255);
        rgb.set(pixels.subarray(offset, offset + 3), (y * w + x) * 3);
      }
    }
    return { time, width: w, height: h, rgb: rgb.toString("base64") };
  } finally {
    rgb.fill(0);
  }
}

// No path, URL, desktop source or user-supplied window handle is accepted here.
export async function prepareFrames({
  times,
  duration,
  signal,
  playback,
  verifyCapture,
  window,
  instance,
}) {
  validate(
    Array.isArray(times) &&
      times.length <= 3 &&
      new Set(times).size === times.length &&
      times.every((t) => Number.isSafeInteger(t) && t >= 0 && t <= duration),
  );
  const points = [...times];
  const frames = new Map();
  function discard(time) {
    release(frames.get(time));
    frames.delete(time);
  }
  function cancel() {
    signal.removeEventListener("abort", cancel);
    for (const time of frames.keys()) discard(time);
  }
  signal.throwIfAborted();
  signal.addEventListener("abort", cancel, { once: true });
  try {
    if (points.length) {
      const handle = await window.select(instance, signal);
      validate(
        handle && (await window.verified(instance, handle, signal)) === true,
      );
      signal.throwIfAborted();
      const original = await playback();
      signal.throwIfAborted();
      try {
        for (const time of points) {
          signal.throwIfAborted();
          const current = await playback({ time, paused: true });
          validate(current.paused && Math.floor(current.time) === time);
          validate((await window.verified(instance, handle, signal)) === true);
          await verifyCapture();
          signal.throwIfAborted();
          const frame = await window.capture(instance, handle, signal);
          try {
            signal.throwIfAborted();
            validate(
              validPixels(
                frame.pixels,
                frame.width,
                frame.height,
                1920,
                1080,
              ) &&
                validPixels(
                  frame.thumbnail,
                  frame.thumbWidth,
                  frame.thumbHeight,
                  320,
                  180,
                ),
            );
            frames.set(time, frame);
            validate(
              (await window.verified(instance, handle, signal)) === true,
            );
            signal.throwIfAborted();
            const after = await playback();
            signal.throwIfAborted();
            validate(after.paused && Math.floor(after.time) === time);
          } catch (error) {
            release(frame);
            throw error;
          }
        }
      } finally {
        const restored = await playback(original);
        validate(
          restored.paused === original.paused &&
            restored.speed === original.speed &&
            Math.abs(restored.time - original.time) < 1,
        );
      }
    }
    signal.throwIfAborted();
    return {
      previews: () =>
        Array.from(frames, ([time, f]) => ({
          time,
          width: f.thumbWidth,
          height: f.thumbHeight,
          pixels: f.thumbnail,
        })),
      consume(confirmed) {
        try {
          signal.throwIfAborted();
          const times = [...frames.keys()];
          validate(
            times.length > 0 &&
              Array.isArray(confirmed) &&
              confirmed.length === times.length &&
              times.every((time, index) => confirmed[index] === time),
          );
          return times.map((time) => encode(time, frames.get(time)));
        } finally {
          cancel();
        }
      },
      discard,
      cancel,
    };
  } catch (error) {
    cancel();
    throw error;
  }
}
