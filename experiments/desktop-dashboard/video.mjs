import assert from "node:assert/strict";
import { createHash } from "node:crypto";

// Same canvas/VP8 workload as the offline web test. Generate a single WebM per
// benchmark and give the exact same bytes to all engines.
export async function makeSyntheticVideo(page) {
  const contents = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const context = canvas.getContext("2d");
    const stream = canvas.captureStream(20);
    try {
      const recorder = new MediaRecorder(stream, {
        mimeType: "video/webm;codecs=vp8",
      });
      const chunks = [];
      recorder.ondataavailable = ({ data }) => chunks.push(data);
      const stopped = new Promise((resolve) => {
        recorder.onstop = resolve;
      });
      recorder.start();
      for (let frame = 0; frame < 25; frame++) {
        context.fillStyle = frame % 2 ? "#111111" : "#aaaaaa";
        context.fillRect(0, 0, 64, 64);
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      recorder.stop();
      await stopped;
      return Array.from(new Uint8Array(await new Blob(chunks).arrayBuffer()));
    } finally {
      stream.getTracks().forEach((track) => track.stop());
    }
  });
  const buffer = Buffer.from(contents);
  assert(buffer.length > 200, "Expected a synthetic VP8 WebM");
  return {
    bytes: buffer.length,
    sha256: createHash("sha256").update(buffer).digest("hex"),
    file: {
      name: "synthetic-dashboard-vod.webm",
      mimeType: "video/webm",
      buffer,
    },
  };
}

export async function checkOfflineVideo(page, detail, fixture) {
  const localFile = detail.locator('input[type="file"]');
  const video = detail.locator("video");
  await page.context().setOffline(true);
  try {
    await localFile.setInputFiles(fixture.file);
    const source = await video.getAttribute("src", { timeout: 8_000 });
    assert(source?.startsWith("blob:"));
    await video.evaluate((element) => {
      element.muted = true;
      return element.play();
    });
    await page.waitForFunction(
      () => document.querySelector("video")?.currentTime > 0.1,
      null,
      { timeout: 8_000 },
    );
    await video.evaluate((element) => {
      element.pause();
      element.currentTime = 0.7;
    });
    await page.waitForFunction(
      () => {
        const element = document.querySelector("video");
        return (
          element &&
          !element.seeking &&
          Math.abs(element.currentTime - 0.7) < 0.1
        );
      },
      null,
      { timeout: 8_000 },
    );
    await localFile.setInputFiles([]);
    assert.equal(await video.getAttribute("src"), source);
    return {
      bytes: fixture.bytes,
      sha256: fixture.sha256,
      playedOffline: true,
      seekSeconds: 0.7,
      emptySelectionRetainedVideo: true,
    };
  } finally {
    await page.context().setOffline(false);
  }
}
