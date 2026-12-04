import { existsSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { codexExecutable, pythonExecutable } from "./node-runtime.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const python = process.env.SOLOQ_PYTHON || pythonExecutable(root);
const command = process.argv[2];

function run(executable, args) {
  const result = spawnSync(executable, args, { cwd: root, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0)
    throw new Error("No se pudo preparar el Coach local.");
}

if (command === "setup") {
  if (!existsSync(python)) {
    if (process.platform === "win32")
      run("py", ["-3.12", "-m", "venv", ".venv-windows"]);
    else run("python3", ["-m", "venv", ".venv"]);
  }
  run(python, ["-m", "pip", "install", "-e", "."]);
  run(python, ["scripts/configure_coach.py"]);
} else if (command === "start") {
  if (!existsSync(python))
    throw new Error("Ejecuta npm run coach:setup primero.");
  const child = spawn(
    python,
    ["scripts/run_coach.py", "--codex", codexExecutable(root)],
    {
      cwd: root,
      stdio: "inherit",
    },
  );
  for (const signal of ["SIGINT", "SIGTERM"])
    process.on(signal, () => child.kill(signal));
  child.on("error", (error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
  child.on("exit", (code, signal) =>
    process.exit(code ?? (signal === "SIGINT" ? 130 : 1)),
  );
} else throw new Error("Usa setup o start para el Coach local.");
