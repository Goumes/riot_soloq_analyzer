import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";

export function npmCommand({
  execPath = process.execPath,
  env = process.env,
  platform = process.platform,
} = {}) {
  const candidates = [
    env.npm_execpath,
    join(dirname(execPath), "node_modules/npm/bin/npm-cli.js"),
  ];
  const cli = candidates.find(
    (path) => path && path.endsWith(".js") && existsSync(path),
  );
  if (cli) return { command: execPath, args: [cli] };
  if (platform === "win32")
    throw new Error(
      "No se encuentra npm. Instala Node.js con npm incluido y vuelve a abrir SoloQ Lab.",
    );
  return { command: "npm", args: [] };
}
export function pythonExecutable(root, platform = process.platform) {
  return platform === "win32"
    ? join(root, ".venv-windows", "Scripts", "python.exe")
    : join(root, ".venv", "bin", "python");
}
export function codexExecutable(
  root,
  {
    platform = process.platform,
    arch = process.arch,
    override = process.env.SOLOQ_CODEX,
  } = {},
) {
  if (override) {
    if (platform === "win32" && !override.toLowerCase().endsWith(".exe"))
      throw new Error(
        "SOLOQ_CODEX debe apuntar al ejecutable nativo codex.exe en Windows.",
      );
    return override;
  }
  const architectures = { x64: "x86_64", arm64: "aarch64" };
  const systems = {
    win32: "pc-windows-msvc",
    darwin: "apple-darwin",
    linux: "unknown-linux-musl",
  };
  const triple =
    architectures[arch] && systems[platform]
      ? `${architectures[arch]}-${systems[platform]}`
      : null;
  if (triple) {
    const require = createRequire(join(root, "package.json"));
    try {
      const manifest = require.resolve(
        `@openai/codex-${platform}-${arch}/package.json`,
      );
      const binary = join(
        dirname(manifest),
        "vendor",
        triple,
        "bin",
        platform === "win32" ? "codex.exe" : "codex",
      );
      if (existsSync(binary)) return binary;
    } catch {
      /* setup installs the pinned platform package before startup. */
    }
  }
  if (platform === "win32")
    throw new Error(
      "Falta el motor de coaching de Windows. Ejecuta npm run setup para preparar el entorno de desarrollo.",
    );
  return "codex";
}
