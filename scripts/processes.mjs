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
    await waitForExit(killer);
    await stopped;
    return;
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
