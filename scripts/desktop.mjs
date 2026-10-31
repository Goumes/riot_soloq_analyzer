import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { projectLease } from "./project-lease.mjs";
import { fingerprints, preparationPlan } from "./desktop-plan.mjs";
import { childProcess, terminate, waitForExit } from "./processes.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
let lease, child;
try {
  if (process.platform !== "win32")
    throw new Error(
      "Este lanzador está preparado para Windows. Usa npm start para desarrollar en otro sistema.",
    );
  const [major, minor] = process.versions.node.split(".").map(Number);
  if (major < 22 || (major === 22 && minor < 13))
    throw new Error(
      "Instala Node.js 22.13 o posterior y vuelve a abrir SoloQ Lab.",
    );
  lease = projectLease(root);
  const env = {
    ...process.env,
    SOLOQ_LAUNCH_ID: lease.id,
    SOLOQ_OPEN_BROWSER: "1",
  };
  let stopping = false;
  const stop = () => {
    stopping = true;
    if (child) void terminate(child);
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  const stamp = join(root, ".runtime/windows-setup.json");
  let saved = null;
  try {
    saved = JSON.parse(readFileSync(stamp, "utf8"));
  } catch {
    /* first launch */
  }
  const current = fingerprints(root);
  for (const task of [...preparationPlan(root, saved, current), "start"]) {
    if (stopping) break;
    console.log(
      task === "setup"
        ? "Preparando SoloQ Lab para este Windows; solo es necesario al instalar o actualizar dependencias."
        : task === "build"
          ? "Aplicando la actualización de SoloQ Lab..."
          : "Iniciando SoloQ Lab con coaching y League integrados...",
    );
    child = childProcess(
      process.execPath,
      [join(root, "scripts/project.mjs"), task],
      { cwd: root, env },
    );
    const result = await waitForExit(child);
    child = null;
    if (result.code !== 0 || result.signal)
      throw new Error(
        `SoloQ Lab no pudo completar ${task}. Consulta el mensaje anterior.`,
      );
    if (task !== "start") {
      mkdirSync(join(root, ".runtime"), { recursive: true });
      writeFileSync(stamp, JSON.stringify(fingerprints(root)), { mode: 0o600 });
    }
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  if (child) await terminate(child);
  lease?.release();
}
