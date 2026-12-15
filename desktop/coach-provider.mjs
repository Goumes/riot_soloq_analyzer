import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { access } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { codexExecutable, pythonExecutable } from "../scripts/node-runtime.mjs";
import { childProcess, terminate, waitForExit } from "../scripts/processes.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const loopbackFetch = globalThis.fetch;

export async function startCoachProvider(app, directory, { installed = false, signal } = {}) {
  const python = installed ? join(root, "python", "python.exe") : pythonExecutable(root);
  let provider;
  let reader;
  const bounded = (milliseconds) => {
    const timeout = AbortSignal.timeout(milliseconds);
    return signal ? AbortSignal.any([signal, timeout]) : timeout;
  };
  try {
    await access(python);
    signal?.throwIfAborted();
    const codex = codexExecutable(root);
    const token = randomBytes(32).toString("hex");
    provider = childProcess(python, [
      ...(installed ? ["-I"] : []),
      "-m", "coach_bridge", "--desktop", "--port", "0",
      "--app-url", app.href, "--runtime", join(directory, "coach"),
      "--codex", codex,
    ], {
      cwd: root,
      windowsHide: true,
      stdio: ["ignore", "pipe", "ignore"],
      env: { ...process.env, SOLOQ_COACH_BRIDGE_TOKEN: token },
    });
    const exited = waitForExit(provider).then(() => {
      throw new Error("El puente terminó antes de escuchar.");
    });
    reader = createInterface({ input: provider.stdout, terminal: false });
    const [line] = await Promise.race([
      once(reader, "line", { signal: bounded(8000) }),
      exited,
    ]);
    const match = /^Coach local de SoloQ Lab en (http:\/\/127\.0\.0\.1:[1-9]\d{0,4})\.$/.exec(line);
    if (!match) throw new Error("No se pudo identificar el puerto del puente.");
    const url = new URL(match[1]);
    const health = await loopbackFetch(new URL("health", url), {
      redirect: "error", signal: bounded(3000),
    });
    const identity = health.ok ? await health.json() : null;
    if (identity?.service !== "soloq-coach-bridge" || identity?.protocol !== 1)
      throw new Error("El puente no confirmó su identidad.");
    return { token, url: url.href, close: () => terminate(provider) };
  } catch {
    if (provider) await terminate(provider);
    if (!signal?.aborted) console.warn("El Coach local todavía no está disponible en esta instalación.");
    return undefined;
  } finally {
    reader?.close();
    provider?.stdout.resume();
  }
}
