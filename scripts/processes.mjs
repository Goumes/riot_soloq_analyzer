import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

/** Spawn directly so signals reach the actual service, without an npm shell. */
export function childProcess(command, args, options = {}) {
  return spawn(command, args, {
    stdio: "inherit",
    detached: process.platform !== "win32",
    ...options,
  });
}

export function waitForExit(child) {
  return new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code, signal) => resolve({ code, signal }));
  });
}

async function beforeDeadline(operation, duration) {
  const timer = new AbortController();
  try {
    return await Promise.race([
      operation,
      delay(duration, undefined, { signal: timer.signal, ref: false }),
    ]);
  } finally {
    timer.abort();
  }
}

export async function terminate(child, graceMs = 5000) {
  if (child.exitCode !== null || child.signalCode !== null || !child.pid)
    return;
  const stopped = waitForExit(child).catch(() => {});
  if (process.platform === "win32") {
    // SIGTERM on Windows kills only the parent. Close its owned process tree,
    // including the native provider and workerd, so another launch is clean.
    const killer = spawn("taskkill", ["/PID", String(child.pid), "/T", "/F"], {
      stdio: "ignore",
      windowsHide: true,
    });
    const result = await beforeDeadline(
      waitForExit(killer).catch(() => undefined),
      graceMs,
    );
    if (result?.code === 0 && (await beforeDeadline(stopped, graceMs))) return;
    if (killer.exitCode === null && killer.signalCode === null) {
      killer.kill();
      killer.unref();
    }
    if (child.exitCode !== null || child.signalCode !== null) return;
    child.kill("SIGKILL");
    await beforeDeadline(stopped, graceMs);
    if (child.exitCode === null && child.signalCode === null) child.unref();
    throw new Error(
      `No se pudo confirmar el cierre del árbol del proceso ${child.pid}.`,
    );
  }
  const signal = (value) => {
    try {
      process.kill(-child.pid, value);
    } catch (error) {
      if (error.code !== "ESRCH") throw error;
    }
  };
  signal("SIGTERM");
  const timer = setTimeout(() => {
    if (child.exitCode === null && child.signalCode === null) signal("SIGKILL");
  }, graceMs);
  timer.unref();
  try {
    await stopped;
  } finally {
    clearTimeout(timer);
  }
}

export async function waitForReady(url, { timeoutMs = 45000, child } = {}) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child && (child.exitCode !== null || child.signalCode !== null))
      throw new Error(`El servicio terminó antes de estar disponible: ${url}`);
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1500) });
      if (response.ok) {
        await response.body?.cancel();
        return;
      }
      await response.body?.cancel();
    } catch {
      /* Retry while the worker initializes. */
    }
    await delay(250);
  }
  throw new Error(
    `El servicio no está disponible tras ${timeoutMs / 1000}s: ${url}`,
  );
}
