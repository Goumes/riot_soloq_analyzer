import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { withLocalService } from "../../desktop/local-service.mjs";
import { verifyReview } from "../desktop-dashboard/webview2-smoke.mjs";
import { syntheticDocument } from "../desktop-dashboard/worker.mjs";

const require = createRequire(
  new URL("../../web/package.json", import.meta.url),
);
const { chromium } = require("@playwright/test");
const directory = await mkdtemp(join(tmpdir(), "soloq-review-browser-"));
const session = randomBytes(32).toString("hex");
const headers = { "X-SoloQ-Desktop-Session": session };
const client = globalThis.fetch;
try {
  await withLocalService(directory, session, async (entry) => {
    const document = await syntheticDocument();
    const response = await client(new URL("api/import", entry), {
      method: "POST",
      headers: {
        ...headers,
        "X-SoloQ-Profile": "default",
        Origin: entry.origin,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(document),
      signal: AbortSignal.timeout(15000),
    });
    assert(response.ok, "Importación sintética fallida");
    await response.body?.cancel();
    const browser = await chromium.launch();
    try {
      // verifyReview allows requests to the local origin only.
      const page = await browser.newPage({
        extraHTTPHeaders: headers,
        serviceWorkers: "block",
      });
      const ids = document.matches.map((match) => match.match_id);
      await verifyReview(page, entry.href, ids);
      console.log(
        "OK · revisión manual, borrado, vídeo sin conexión y respaldo en SQLite",
      );
    } finally {
      await browser.close();
    }
  });
} finally {
  await rm(directory, { recursive: true, force: true });
}
