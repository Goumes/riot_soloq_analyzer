import { execFile } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const script = fileURLToPath(new URL("./check-replay-connection.ps1", import.meta.url));

export function connectionCheck(run = promisify(execFile)) {
  let busy = false;
  return async (signal) => {
    if (busy || signal.aborted) return "unavailable";
    busy = true;
    try {
      const shell = join(process.env.SystemRoot ?? "C:\\Windows",
        "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
      const { stdout } = await run(shell, ["-NoProfile", "-NonInteractive", "-File", script], {
        timeout: 15000, windowsHide: true, signal, maxBuffer: 4096,
      });
      const result = stdout.trim();
      return !signal.aborted && /^(process|elevated|connection|owner|certificate|tls)$/.test(result)
        ? result : "unavailable";
    } catch {
      return "unavailable";
    } finally {
      busy = false;
    }
  };
}
