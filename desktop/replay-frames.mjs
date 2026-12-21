// Buffers are transferred exclusively to this selection by the window adapter.
function validate(value) {
  if (!value)
    throw new Error("No se pudo verificar la captura de la repetición.");
}

function release(frame) {
  for (const pixels of [frame?.pixels, frame?.thumbnail]) {
    if (pixels instanceof Uint8Array) pixels.fill(0);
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

// No path, URL, desktop source or user-supplied window handle is accepted here.
export async function prepareFrames({
  times,
  duration,
  signal,
  playback,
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
      discard,
      cancel,
    };
  } catch (error) {
    cancel();
    throw error;
  }
}
