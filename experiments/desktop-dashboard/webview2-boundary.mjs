import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";

export async function verifyProfileBoundary(entry, matchId) {
  const origin = new URL(entry).origin;
  const endpoint = (path) => new URL(path, entry);
  const local = { Origin: origin, "Content-Type": "application/json" };
  const clean = await fetch(endpoint("api/export")).then((response) =>
    response.json(),
  );
  const note = {
    id: "desktop-shared-note",
    match_id: matchId,
    created_at: "2025-01-01T00:00:00.000Z",
    updated_at: "2025-01-01T00:00:00.000Z",
  };
  const profiles = [];
  for (const [label, role] of [
    ["Desktop A", "TOP"],
    ["Desktop B", "MIDDLE"],
  ]) {
    const identity = JSON.stringify(clean)
      .replaceAll(clean.player.puuid, `${clean.player.puuid}-${role}`)
      .replaceAll(clean.player.riot_id, `${label}#TEST`);
    const created = await fetch(endpoint("api/profiles"), {
      method: "POST",
      headers: local,
      body: JSON.stringify({
        label,
        role,
        document: {
          ...JSON.parse(identity),
          web_annotations: [{ ...note, body: label }],
        },
      }),
    });
    assert.equal(created.status, 201, await created.clone().text());
    const { id } = await created.json();
    profiles.push({ id, label });
  }
  for (const { id, label } of profiles) {
    const profile = { "X-SoloQ-Profile": id };

    for (const [path, getNotes] of [
      ["api/annotations", (value) => value],
      ["api/export", (value) => value.web_annotations],
    ]) {
      const response = await fetch(endpoint(path), { headers: profile });
      assert.equal(response.status, 200);
      const notes = getNotes(await response.json());
      assert.deepEqual(
        notes.map(({ id, body }) => [id, body]),
        [[note.id, label]],
      );
    }
    const match = await fetch(endpoint(`api/matches/${matchId}`), {
      headers: profile,
    });
    assert.equal(match.status, 200);
    assert.equal((await match.json()).match_id, matchId);
  }
  for (const headers of [
    { Origin: "https://desktop.invalid" },
    { "Sec-Fetch-Site": "cross-site" },
  ]) {
    const response = await fetch(endpoint("api/export"), { headers });
    assert.equal(response.status, 403);
    await response.body?.cancel();
  }
  const bootstrap = await fetch(endpoint("api/bootstrap")).then((response) =>
    response.json(),
  );
  assert.equal(bootstrap.settings.riot_key_configured, false);
  return {
    profiles: 2,
    sharedMatch: matchId,
    sharedNote: note.id,
    originDenied: 2,
  };
}

export async function verifyHostBoundary(page, entry) {
  const requests = [];
  const server = createServer((request, response) => {
    requests.push(`${request.method} ${request.url}`);
    response.end("Synthetic external origin");
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const otherOrigin = `http://127.0.0.1:${server.address().port}/`;
    const initial = await page.goto(entry, { waitUntil: "domcontentloaded" });
    const policy = initial.headers()["content-security-policy"].split("; ");
    for (const directive of [
      "connect-src 'self'",
      "img-src 'self' data:",
      "media-src 'self' blob:",
      "frame-src 'none'",
    ]) {
      assert(policy.includes(directive), `Falta la directiva ${directive}`);
    }
    const blockedAsset = await page.evaluate(
      (url) =>
        new Promise((resolve) => {
          const timer = setTimeout(() => resolve(false), 3_000);
          document.addEventListener("securitypolicyviolation", (event) => {
            if (
              event.effectiveDirective === "img-src" &&
              event.blockedURI.startsWith(new URL(url).origin)
            ) {
              clearTimeout(timer);
              resolve(true);
            }
          });
          const asset = new Image();
          asset.src = url;
          document.body.append(asset);
        }),
      new URL("asset", otherOrigin).href,
    );
    assert.equal(blockedAsset, true);
    await page.evaluate((url) => {
      const probe = document.createElement("a");
      probe.href = url;
      probe.textContent = "Destino de prueba";
      probe.style.cssText =
        "position:fixed;right:8px;top:8px;z-index:2147483647;padding:8px;background:white;color:black";
      document.body.append(probe);
    }, new URL("navigation", otherOrigin).href);
    await page.getByRole("link", { name: "Destino de prueba" }).click();
    assert.equal(page.url(), entry);
    const popup = await page.evaluate(
      (url) => window.open(url) === null,
      new URL("popup", otherOrigin).href,
    );
    assert.equal(popup, true);
    assert.equal(page.context().pages().length, 1);
    assert.deepEqual(requests, [], "El origen testigo recibió una solicitud.");

    const ipc = await page.evaluate(async () => {
      const invoke = window.__TAURI_INTERNALS__?.invoke;
      if (!invoke) return "unavailable";
      try {
        await invoke("plugin:window|set_title", {
          label: "main",
          value: "Synthetic boundary",
        });
        return "accepted";
      } catch {
        return "denied";
      }
    });
    assert(ipc === "denied" || ipc === "unavailable");
    return {
      navigationDenied: true,
      popupDenied: true,
      ipc,
      externalRequests: requests.length,
    };
  } finally {
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
}
