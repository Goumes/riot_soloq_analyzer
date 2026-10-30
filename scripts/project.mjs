import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { createServer } from "node:net";
import {
  childProcess,
  terminate,
  waitForExit,
  waitForReady,
} from "./processes.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const web = join(root, "web");
const python = join(
  root,
  ".venv",
  process.platform === "win32" ? "Scripts/python.exe" : "bin/python",
);
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 13))
  throw new Error("Se necesita Node.js >=22.13.");

function run(command, args, { capture = false, ...options } = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: capture ? "pipe" : "inherit",
    encoding: "utf8",
    // Windows executes npm.cmd through its command processor.
    ...(process.platform === "win32" && command === npm ? { shell: true } : {}),
    ...options,
  });
  if (result.error) throw result.error;
  if (result.status !== 0)
    throw new Error(
      `Falló ${command} ${args[0] ?? ""} (código ${result.status}).`,
    );
  return result.stdout;
}
function checkPython() {
  if (!existsSync(python))
    throw new Error(
      "Falta el entorno Python del proyecto. Ejecuta npm run setup.",
    );
}
function checkCodex() {
  try {
    run(process.env.SOLOQ_CODEX || "codex", ["--version"], { capture: true });
  } catch {
    throw new Error(
      "Instala Codex CLI (npm install -g @openai/codex) y ejecuta npm run coach:login.",
    );
  }
}
function webScript(script, args = []) {
  return run(npm, ["run", script, "--", ...args], { cwd: web });
}
function configure() {
  checkPython();
  const args = [join(root, "scripts/configure_coach.py"), "--print-urls"];
  if (process.env.SOLOQ_PORT)
    args.push("--app-url", `http://127.0.0.1:${process.env.SOLOQ_PORT}`);
  if (process.env.SOLOQ_COACH_PORT)
    args.push(
      "--bridge-url",
      `http://127.0.0.1:${process.env.SOLOQ_COACH_PORT}`,
    );
  return JSON.parse(run(python, args, { capture: true }));
}
function migrate() {
  run(
    process.execPath,
    [join(web, "scripts/migrate.mjs"), ...process.argv.slice(3)],
    { cwd: web },
  );
}
function build() {
  checkPython();
  run(python, [join(root, "scripts/build_companion.py")]);
  webScript("build");
}
async function assertPortAvailable(url) {
  const parsed = new URL(url);
  await new Promise((resolve, reject) => {
    const socket = createServer();
    socket.once("error", () =>
      reject(
        new Error(
          `El puerto ${parsed.port} está ocupado. Detén la instancia anterior o configura otro puerto.`,
        ),
      ),
    );
    socket.listen(Number(parsed.port), parsed.hostname, () =>
      socket.close(resolve),
    );
  });
}
async function services(development) {
  checkCodex();
  const config = configure();
  await assertPortAvailable(config.app_url);
  await assertPortAvailable(config.bridge_url);
  migrate();
  if (!development && !existsSync(join(web, "dist/server/wrangler.json")))
    build();
  const children = [];
  let closing = false;
  const close = async () => {
    if (closing) return;
    closing = true;
    await Promise.all(children.map((child) => terminate(child)));
  };
  let finish;
  const signalReceived = new Promise((resolve) => {
    finish = resolve;
  });
  const interrupt = () => finish({ signal: "SIGINT", code: 0 });
  const stop = () => finish({ signal: "SIGTERM", code: 0 });
  process.once("SIGINT", interrupt);
  process.once("SIGTERM", stop);
  try {
    const coach = childProcess(
      python,
      [
        join(root, "scripts/run_coach.py"),
        ...(process.env.SOLOQ_CODEX
          ? ["--codex", process.env.SOLOQ_CODEX]
          : []),
      ],
      { cwd: root },
    );
    children.push(coach);
    const coachExit = waitForExit(coach);
    const interrupted = signalReceived.then(() => {
      throw new Error("Arranque interrumpido.");
    });
    await Promise.race([
      waitForReady(`${config.bridge_url}/health`, { child: coach }),
      coachExit.then(() => {
        throw new Error("El coach terminó durante el arranque.");
      }),
      interrupted,
    ]);
    const app = childProcess(
      process.execPath,
      [
        join(
          web,
          "scripts",
          development ? "run-framework.mjs" : "start-server.mjs",
        ),
        ...(development ? ["dev"] : []),
        "--port",
        new URL(config.app_url).port,
      ],
      { cwd: web },
    );
    children.push(app);
    const appExit = waitForExit(app);
    await Promise.race([
      waitForReady(`${config.app_url}/api/bootstrap`, { child: app }),
      coachExit.then(() => {
        throw new Error("El coach terminó durante el arranque.");
      }),
      appExit.then(() => {
        throw new Error("La web terminó durante el arranque.");
      }),
      interrupted,
    ]);
    console.log(
      `\nSoloQ Lab disponible en ${config.app_url}\nWeb y coach iniciados. Ctrl+C detiene ambos servicios.\n`,
    );
    const result = await Promise.race([coachExit, appExit, signalReceived]);
    if (!closing && result.code !== 0 && !result.signal)
      process.exitCode = result.code ?? 1;
  } finally {
    process.removeListener("SIGINT", interrupt);
    process.removeListener("SIGTERM", stop);
    await close();
  }
}

try {
  switch (process.argv[2]) {
    case "setup": {
      const systemPython =
        process.env.SOLOQ_PYTHON ||
        (process.platform === "win32" ? "python" : "python3");
      run(systemPython, [
        "-c",
        "import sys; assert sys.version_info >= (3,12), 'Python >=3.12 requerido'",
      ]);
      if (!existsSync(python))
        run(systemPython, ["-m", "venv", join(root, ".venv")]);
      run(python, ["-m", "pip", "install", "-e", ".[dev]"]);
      run(npm, ["ci"], { cwd: web });
      configure();
      migrate();
      build();
      checkCodex();
      if (existsSync(join(root, ".git")))
        run(python, [join(root, "scripts/setup_repository.py")]);
      console.log(
        "\nProyecto preparado. Ejecuta npm run coach:login si aún no has conectado tu cuenta, y npm start.",
      );
      break;
    }
    case "start":
      await services(false);
      break;
    case "dev":
      await services(true);
      break;
    case "build":
      build();
      break;
    case "test":
      checkPython();
      run(python, ["-m", "unittest", "discover", "-s", "tests"]);
      run(process.execPath, [
        "--experimental-test-isolation=none",
        "--test",
        ...readdirSync(join(root, "scripts/tests"))
          .filter((name) => name.endsWith(".test.mjs"))
          .sort()
          .map((name) => join(root, "scripts/tests", name)),
      ]);
      webScript("test");
      break;
    case "typecheck":
      webScript("typecheck");
      break;
    case "lint":
      checkPython();
      run(python, [
        "-m",
        "ruff",
        "check",
        "coach_bridge",
        "riot_companion",
        "scripts",
        "tests",
      ]);
      webScript("lint");
      break;
    case "test:e2e":
      webScript("test:e2e");
      break;
    case "db:migrate":
      migrate();
      break;
    case "repo:setup":
      checkPython();
      run(python, [join(root, "scripts/setup_repository.py")]);
      break;
    case "coach:login":
      checkCodex();
      run(process.env.SOLOQ_CODEX || "codex", ["login"]);
      break;
    case "companion":
      checkPython();
      run(python, ["-m", "riot_companion", "--origin", configure().app_url]);
      break;
    default:
      throw new Error("Comando desconocido.");
  }
} catch (error) {
  console.error(`\n${error.message}`);
  process.exitCode = 1;
}
