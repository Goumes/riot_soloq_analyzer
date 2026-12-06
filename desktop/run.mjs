import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { once } from "node:events";
import { access, mkdir, mkdtemp, realpath, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { homedir, tmpdir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { childProcess, terminate, waitForExit } from "../scripts/processes.mjs";
import { web, withOptimizedWorker } from "./worker.mjs";

const desktop = fileURLToPath(new URL(".", import.meta.url));
const root = fileURLToPath(new URL("../", import.meta.url));
const windows = process.platform === "win32";
const windowsTarget = "x86_64-pc-windows-msvc";
const [command, ...args] = process.argv.slice(2);
const browser = args[0] === "--browser";
const commands = ["setup", "dev", "build", "preview", "candidate", "check", "smoke"];

function stopOnSignal() {
  let stop;
  const stopped = new Promise((resolve) => {
    stop = resolve;
  });
  const handlers = { SIGINT: () => stop(130), SIGTERM: () => stop(143) };
  for (const [signal, handler] of Object.entries(handlers))
    process.on(signal, handler);
  return {
    stopped,
    restore() {
      for (const [signal, handler] of Object.entries(handlers))
        process.off(signal, handler);
    },
  };
}

const { stopped, restore } = stopOnSignal();
let stopCode;
stopped.then((code) => {
  stopCode = code;
});

async function execute(program, args, options = {}, until = stopped) {
  if (stopCode) return;
  const child = childProcess(program, args, options);
  try {
    const result = await Promise.race([waitForExit(child), until]);
    if (typeof result === "object" && result.code !== 0)
      throw new Error(
        `${program} terminó con ${result.code ?? result.signal}.`,
      );
  } finally {
    await terminate(child);
  }
}

function npm(args, cwd = root) {
  // Windows exposes npm through a command shim. Only fixed arguments use it.
  return execute("npm", args, { cwd, shell: windows });
}

const localBase = windows
  ? process.env.LOCALAPPDATA || join(homedir(), "AppData", "Local")
  : process.env.XDG_DATA_HOME || join(homedir(), ".local", "share");
const clone = createHash("sha256")
  .update(await realpath(root))
  .digest("hex")
  .slice(0, 12);
const local = join(localBase, "SoloQ Lab", "development", clone);
const target = process.env.CARGO_TARGET_DIR
  ? resolve(process.env.CARGO_TARGET_DIR)
  : join(local, "cargo-target");
const cargoEnv = { ...process.env, CARGO_TARGET_DIR: target };
const previewEnvironment = Object.fromEntries(
  Object.entries(process.env).filter(
    ([key]) =>
      !/^(?:WEBVIEW2_.*|SOLOQ_DESKTOP_SESSION|RIOT_API_KEY|SOLOQ_COACH_BRIDGE_TOKEN|OPENAI_API_KEY)$/i.test(
        key,
      ),
  ),
);

function cargo(args) {
  return execute("cargo", args, { cwd: desktop, env: cargoEnv });
}

async function withTemporary(visit) {
  const directory = await mkdtemp(join(tmpdir(), "soloq-desktop-"));
  try {
    return await visit(directory);
  } finally {
    await rm(directory, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 100,
    });
  }
}

function executable(mode) {
  return join(target, windowsTarget, mode, "soloq-lab-desktop.exe");
}

async function show(url, dataDirectory, mode, until = stopped, session) {
  if (stopCode) return;
  console.log(`SoloQ Lab · ${url.href} · PID ${process.pid}`);
  if (browser) {
    await until;
    return;
  }
  await mkdir(dataDirectory, { recursive: true });
  const nativeEnv =
    mode === "release"
      ? previewEnvironment
      : Object.fromEntries(
          Object.entries(process.env).filter(
            ([key]) => !/^WEBVIEW2_/i.test(key),
          ),
        );
  await execute(
    executable(mode),
    [],
    {
      cwd: desktop,
      env: {
        ...nativeEnv,
        ...(session && {
          SOLOQ_DESKTOP_PERSISTENT: "1",
          SOLOQ_DESKTOP_SESSION: session,
        }),
        SOLOQ_DESKTOP_LOCAL_URL: url.href,
        SOLOQ_DESKTOP_WEBVIEW_DATA_DIR: dataDirectory,
      },
    },
    until,
  );
}

async function showWithWorker(command, dataDirectory, { args = [], env } = {}) {
  if (stopCode) return;
  // The toolchains install signal handlers. The launcher owns the temp files.
  const child = childProcess(
    process.execPath,
    [join(desktop, "server.mjs"), command, ...args],
    { cwd: web, stdio: ["inherit", "inherit", "inherit", "ipc"], env },
  );
  const finished = waitForExit(child);
  const exited = finished.then(({ code, signal }) => {
    throw new Error(`El Worker local terminó con ${code ?? signal}.`);
  });
  const until = Promise.race([stopped, exited]);
  try {
    const ready = await Promise.race([once(child, "message"), until]);
    if (!stopCode) {
      const mode = command === "dev" ? "debug" : "release";
      await show(
        new URL(ready[0]), dataDirectory, mode, until, env?.SOLOQ_DESKTOP_SESSION,
      );
    }
  } finally {
    if (child.connected) child.disconnect();
    const shutdown = await Promise.race([
      finished,
      delay(5000, undefined, { ref: false }),
    ]).catch(() => undefined);
    if (command !== "dev" && shutdown?.code !== 0)
      console.warn("El servicio local no confirmó el cierre ordenado.");
    await terminate(child);
  }
}

async function runDev() {
  if (!browser) await cargo(["build", "--locked", "--target", windowsTarget]);
  if (stopCode) return;
  const state = join(local, "worker-state");
  await mkdir(state, { recursive: true });
  Object.assign(process.env, {
    CLOUDFLARE_ENV: "",
    CLOUDFLARE_CF_FETCH_ENABLED: "false",
    CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV: "false",
    CLOUDFLARE_INCLUDE_PROCESS_ENV: "false",
    WRANGLER_SEND_METRICS: "false",
    WRANGLER_WRITE_LOGS: "false",
    WRANGLER_LOG_PATH: join(local, "logs", "wrangler.log"),
    WRANGLER_REGISTRY_PATH: join(local, "wrangler-registry"),
    MINIFLARE_REGISTRY_PATH: join(local, "miniflare-registry"),
  });
  await execute(
    process.execPath,
    ["scripts/migrate.mjs", "--persist-to", state],
    { cwd: web },
  );
  if (stopCode) return;

  await withTemporary((directory) =>
    showWithWorker("dev", join(local, "webview"), {
      args: [directory, join(local, "vite-cache")],
      env: { ...process.env, SOLOQ_DESKTOP_DEV_STATE: state },
    }),
  );
}

async function runCandidate() {
  const directory = join(localBase, "SoloQ Lab", "candidate");
  await access(executable("release"));
  await mkdir(directory, { recursive: true });
  const fingerprint = createHash("sha256")
    .update((await realpath(directory)).toLowerCase())
    .digest("hex").slice(0, 24);
  // Windows releases the named pipe when the launcher exits, including crashes.
  const instance = createServer((socket) => socket.destroy());
  instance.listen(String.raw`\\.\pipe\soloq-lab-${fingerprint}`);
  try {
    await once(instance, "listening");
  } catch (error) {
    if (error.code === "EADDRINUSE")
      throw new Error("Este candidato ya está abierto para el perfil local.");
    throw error;
  }
  try {
    const session = randomBytes(32).toString("hex");
    await showWithWorker("candidate", join(directory, "webview"), {
      args: [directory],
      env: {
        ...Object.fromEntries(Object.entries(previewEnvironment).filter(([key]) =>
          !/^(?:RIOT_.*|OPENAI_.*|SOLOQ_.*|NODE_OPTIONS)$/i.test(key))),
        SOLOQ_DESKTOP_SESSION: session,
      },
    });
  } finally {
    await new Promise((done) => instance.close(done));
  }
}

async function smoke() {
  await withOptimizedWorker(async (url) => {
    assert.equal(url.hostname, "127.0.0.1");
    const html = await fetch(url);
    assert.equal(html.status, 200);
    assert.match(await html.text(), /id="root"/);
    const health = await fetch(new URL("api/health", url));
    assert.deepEqual(await health.json(), {
      service: "soloq-lab",
      protocol: 1,
    });
    const bootstrap = await fetch(new URL("api/bootstrap", url));
    assert.equal(bootstrap.status, 200);
    assert.match(bootstrap.headers.get("cache-control") ?? "", /\bno-store\b/);
    const data = await bootstrap.json();
    assert.deepEqual(data.matches, []);
    assert.equal(data.settings.hosted, false);
    assert.equal(data.settings.riot_key_configured, false);
    for (const headers of [
      { Origin: "https://desktop.invalid" },
      { "Sec-Fetch-Site": "same-site" },
    ]) {
      const response = await fetch(new URL("api/bootstrap", url), { headers });
      assert.equal(response.status, 403);
      await response.body?.cancel();
    }
    const selection = await fetch(new URL("api/profiles/selection", url), {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: url.origin },
      body: JSON.stringify({ id: data.active_profile_id }),
    });
    assert.equal(selection.status, 200);
    await selection.body?.cancel();
  });
  console.log("App compilada, Worker y D1 local verificados.");
}

try {
  if (
    !commands.includes(command) ||
    (args.length &&
      (!browser ||
        args.length > 1 ||
        !["dev", "build", "preview"].includes(command)))
  )
    throw new Error(
      "Uso: node desktop/run.mjs setup|dev|build|preview|candidate|check|smoke. dev, build y preview admiten --browser.",
    );
  if (command === "candidate" && (!windows || process.arch !== "x64"))
    throw new Error("El candidato requiere Windows x64 nativo.");
  if (!windows && !browser && ["dev", "build", "preview"].includes(command))
    throw new Error(
      "El host de escritorio necesita Windows nativo. Añade --browser para usar la aplicación desde el Dev Container.",
    );
  assert.ok(
    isAbsolute(local),
    "La ruta de datos de desarrollo debe ser absoluta.",
  );
  switch (command) {
    case "setup":
      await npm(["ci", "--include=dev"]);
      await npm(["ci", "--include=dev"], web);
      await execute(
        windows ? "py" : "python3",
        windows
          ? ["-3", "scripts/setup_repository.py"]
          : ["scripts/setup_repository.py"],
        { cwd: root },
      );
      if (windows)
        await execute("rustup", ["target", "add", windowsTarget], {
          cwd: desktop,
        });
      break;
    case "dev":
      await runDev();
      break;
    case "build":
      await npm(["run", "build"]);
      if (!browser)
        await cargo([
          "build",
          "--release",
          "--locked",
          "--target",
          windowsTarget,
        ]);
      break;
    case "preview":
      if (!browser) await access(executable("release"));
      await withTemporary((directory) =>
        showWithWorker("preview", join(directory, "webview"), {
          env: previewEnvironment,
        }),
      );
      break;
    case "candidate":
      await runCandidate();
      break;
    case "check":
      await npm(["run", "typecheck"]);
      await npm(["run", "lint"]);
      await npm(["test"]);
      await npm(["run", "spec:check"]);
      await npm(["run", "build"]);
      if (!stopCode) await smoke();
      if (windows) {
        await cargo(["fmt", "--check"]);
        await cargo(["test", "--locked", "--target", windowsTarget]);
      }
      break;
    case "smoke":
      await smoke();
      break;
  }
  process.exitCode = stopCode ?? 0;
} catch (error) {
  console.error(error.message);
  process.exitCode = stopCode ?? 1;
} finally {
  restore();
}
