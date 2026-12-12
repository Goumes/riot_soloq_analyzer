import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import { childProcess, terminate, waitForExit } from "../scripts/processes.mjs";

const [host] = process.argv.slice(2);
const local = process.env.LOCALAPPDATA || join(homedir(), "AppData", "Local");
if (process.platform !== "win32" || process.arch !== "x64" || !host ||
    !isAbsolute(host) || !isAbsolute(local)) {
  throw new Error("La instalación de SoloQ Lab requiere Windows x64 y rutas absolutas.");
}

const candidate = childProcess(process.execPath, [
  fileURLToPath(new URL("./candidate.mjs", import.meta.url)),
  join(local, "SoloQ Lab", "candidate"),
  host,
  "--installed",
], { stdio: ["ignore", "inherit", "inherit", "ipc"], windowsHide: true });

// The native launcher owns the other end of stdin. EOF also arrives if it is killed.
function disconnect() {
  if (candidate.connected) candidate.disconnect();
}
process.stdin.once("end", disconnect);
process.stdin.once("error", disconnect);
process.stdin.resume();
// The child IPC keeps this process alive. An open native pipe must not keep it alive after that child exits.
process.stdin.unref?.();
try {
  const { code } = await waitForExit(candidate);
  process.exitCode = code ?? 1;
} finally {
  process.stdin.pause();
  process.stdin.destroy();
  await terminate(candidate);
}
