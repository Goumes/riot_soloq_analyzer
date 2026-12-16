import { execFile } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { join } from "node:path";
import { promisify } from "node:util";

const callbackPort = 53682;
const redirectUri = `http://127.0.0.1:${callbackPort}/riot-sign-in`;
const run = promisify(execFile);

export function riotSyncConfiguration(value) {
  const { gateway, issuer, audience, clientId } = value ?? {};
  if (![gateway, issuer, audience, clientId].every((field) => typeof field === "string" && field.length < 512))
    throw new Error("La configuración del servicio de Riot no está completa.");
  if ([gateway, issuer, audience, clientId].some((field) => /RGAPI-[A-Za-z0-9-]{20,120}/i.test(field)))
    throw new Error("La configuración pública del instalador no admite claves de Riot.");
  const origins = [gateway, issuer].map((field) => {
    const url = new URL(field);
    if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" || url.search || url.hash)
      throw new Error("El servicio y el proveedor de sesión requieren orígenes HTTPS.");
    return url.origin;
  });
  if (!audience.trim() || !/^[\w-]{1,128}$/.test(clientId))
    throw new Error("La configuración pública de inicio de sesión no es válida.");
  return { gateway: origins[0], issuer: origins[1], audience, clientId };
}

export async function readRiotSyncConfiguration() {
  const file = await readFile(new URL("./riot-sync-config.json", import.meta.url), "utf8")
    .catch((error) => { if (error.code !== "ENOENT") throw error; });
  return file === undefined ? undefined : riotSyncConfiguration(JSON.parse(file.replace(/^\uFEFF/, "")));
}

async function openBrowser(url) {
  const shell = join(process.env.SystemRoot ?? "C:\\Windows",
    "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  await run(shell, ["-NoProfile", "-NonInteractive", "-Command", "Start-Process -FilePath $env:SOLOQ_RIOT_LOGIN_URL"], {
    env: { ...process.env, SOLOQ_RIOT_LOGIN_URL: url.href },
    timeout: 5000,
    windowsHide: true,
  });
}

function authorizationCode(url, state, signal, browser) {
  return new Promise((resolve, reject) => {
    const server = createServer((request, response) => {
      const expected = new URL(redirectUri);
      let incoming;
      try { incoming = new URL(request.url, expected); }
      catch { response.writeHead(400).end(); return; }
      if (request.method !== "GET" || request.headers.host !== expected.host ||
          incoming.origin !== expected.origin || incoming.pathname !== expected.pathname ||
          incoming.searchParams.getAll("state").length !== 1 ||
          incoming.searchParams.get("state") !== state) {
        response.writeHead(400).end();
        return;
      }
      const codes = incoming.searchParams.getAll("code");
      const code = codes.length === 1 && codes[0].length <= 4096 ? codes[0] : undefined;
      response.writeHead(code ? 200 : 400, {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
        Connection: "close",
      }).end(code ? "Puedes cerrar esta pestaña y volver a SoloQ Lab." : "No se pudo completar el inicio de sesión.");
      finish(code ? undefined : new Error("Inicio de sesión rechazado."), code);
    });

    function cancel() { finish(new Error("Inicio de sesión cancelado.")); }
    function finish(error, code) {
      signal.removeEventListener("abort", cancel);
      server.close();
      if (error) reject(error);
      else resolve(code);
    }
    if (signal.aborted) { cancel(); return; }
    signal.addEventListener("abort", cancel, { once: true });
    server.once("error", finish);
    server.listen(callbackPort, "127.0.0.1", () => {
      if (!signal.aborted) void browser(url).catch(finish);
    });
  });
}

export function createRiotSyncSession(configuration, {
  fetcher = globalThis.fetch, browser = openBrowser, now = Date.now,
} = {}) {
  const config = riotSyncConfiguration(configuration);
  let current;
  let attempt;
  function logout() {
    current = undefined;
    attempt?.controller.abort();
  }
  async function connect(controller, requestSignal) {
    const signal = AbortSignal.any([controller.signal, requestSignal, AbortSignal.timeout(180_000)]);
    const verifier = randomBytes(32).toString("base64url");
    const state = randomBytes(32).toString("base64url");
    const authorize = new URL("/authorize", config.issuer);
    for (const [name, value] of Object.entries({
      client_id: config.clientId, response_type: "code", redirect_uri: redirectUri,
      audience: config.audience, scope: "openid", state,
      code_challenge_method: "S256",
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    })) authorize.searchParams.set(name, value);
    const code = await authorizationCode(authorize, state, signal, browser);
    const token = await fetcher(new URL("/oauth/token", config.issuer), {
      method: "POST",
      body: new URLSearchParams({
        grant_type: "authorization_code", client_id: config.clientId, redirect_uri: redirectUri,
        code, code_verifier: verifier,
      }),
      redirect: "error", signal,
    });
    if (!token.ok) throw new Error("El proveedor no completó la sesión.");
    const result = await token.json();
    if (typeof result.access_token !== "string" || result.access_token.length > 8192 ||
        !/^[\w.-]+$/.test(result.access_token) || !Number.isFinite(result.expires_in) || result.expires_in <= 0)
      throw new Error("El proveedor devolvió una sesión no válida.");
    const membership = await fetcher(new URL("/v1/session", config.gateway), {
      headers: { Authorization: `Bearer ${result.access_token}` }, redirect: "error", signal,
    });
    if (!membership.ok) throw new Error("Esta cuenta no tiene acceso al grupo de SoloQ Lab.");
    const { revision } = await membership.json();
    if (typeof revision !== "string" || !/^[0-9a-f]{64}$/.test(revision))
      throw new Error("El servicio devolvió una autorización no válida.");
    signal.throwIfAborted();
    current = {
      accessToken: result.access_token, revision,
      expiresAt: now() + Math.min(3600, result.expires_in) * 1000,
    };
  }
  return {
    get identity() { return `${config.gateway}/${current?.revision ?? ""}`; },
    connected: () => Boolean(current && current.expiresAt > now()),
    login(signal = new AbortController().signal) {
      if (attempt) return attempt.promise;
      const controller = new AbortController();
      const promise = connect(controller, signal).finally(() => { attempt = undefined; });
      attempt = { controller, promise };
      return promise;
    },
    logout,
    async requestOperation(operation, signal) {
      const session = current;
      if (!session || session.expiresAt <= now()) return new Response(null, { status: 401 });
      const response = await fetcher(new URL("/v1/riot", config.gateway), {
        method: "POST", redirect: "error", signal,
        headers: { Authorization: `Bearer ${session.accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify(operation),
      });
      const revision = response.headers.get("X-SoloQ-Riot-Identity");
      if (current !== session || response.status === 401 ||
          ((response.ok || revision) && revision !== session.revision)) {
        await response.body?.cancel();
        if (current === session) current = undefined;
        return new Response(null, { status: 401 });
      }
      return response;
    },
  };
}
