import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";

function git(args, options = {}) {
  const result = spawnSync("git", args, {
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
    ...options,
  });
  if (result.error) throw result.error;
  if (result.status !== 0)
    throw new Error("No se pudo inspeccionar el índice de Git.");
  return result.stdout;
}

function scan(binary, args, report) {
  const result = spawnSync(
    binary,
    [...args, "--report-format", "json", "--report-path", report],
    { stdio: "inherit" },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) {
    if (existsSync(report)) {
      for (const finding of JSON.parse(readFileSync(report, "utf8")))
        console.error(
          `${finding.File}:${finding.StartLine} (${finding.RuleID})`,
        );
    }
    throw new Error(
      "El análisis de secretos no ha pasado. El commit o push se ha bloqueado.",
    );
  }
}

try {
  const mode = process.argv[2] || "--all";
  if (!["--all", "--staged"].includes(mode) || process.argv.length > 3)
    throw new Error(
      "Uso: node scripts/check-repository.mjs [--all | --staged]",
    );
  const root = git(["rev-parse", "--show-toplevel"]).trim();
  process.chdir(root);
  const release = JSON.parse(
    readFileSync(join(root, "scripts/gitleaks-release.json"), "utf8"),
  );
  const binary =
    process.env.SOLOQ_GITLEAKS ||
    join(
      root,
      ".tools",
      `gitleaks-${release.version}`,
      process.platform === "win32" ? "gitleaks.exe" : "gitleaks",
    );
  if (!existsSync(binary))
    throw new Error(
      "Falta Gitleaks. Ejecuta npm run repo:setup antes de crear commits.",
    );

  const entries = git(["ls-files", "--stage", "-z"])
    .split("\0")
    .filter(Boolean)
    .map((entry) => {
      const tab = entry.indexOf("\t");
      const [mode, oid, stage] = entry.slice(0, tab).split(" ");
      return { mode, oid, stage, path: entry.slice(tab + 1) };
    });
  const paths = entries.map((entry) => entry.path);
  const ignored = spawnSync(
    "git",
    ["check-ignore", "--no-index", "--stdin", "-z"],
    {
      input: paths.join("\0") + "\0",
      encoding: "utf8",
      maxBuffer: 32 * 1024 * 1024,
    },
  );
  if (ignored.error) throw ignored.error;
  if (![0, 1].includes(ignored.status))
    throw new Error("No se pudieron comprobar las exclusiones de Git.");
  const privatePaths = ignored.stdout.split("\0").filter(Boolean);
  if (privatePaths.length)
    throw new Error(
      `Archivos privados o generados en el índice:\n${privatePaths.join("\n")}`,
    );
  const invalid = entries.filter(
    (entry) =>
      entry.stage !== "0" || !["100644", "100755"].includes(entry.mode),
  );
  if (invalid.length)
    throw new Error(
      `Resuelve conflictos, repositorios anidados o enlaces antes de continuar:\n${invalid.map((entry) => entry.path).join("\n")}`,
    );
  const sizes = git(["cat-file", "--batch-check=%(objectname) %(objectsize)"], {
    input: entries.map((entry) => entry.oid).join("\n") + "\n",
  })
    .trim()
    .split("\n");
  const large = new Set(
    sizes
      .filter((line) => Number(line.split(" ")[1]) > 5 * 1024 * 1024)
      .map((line) => line.split(" ")[0]),
  );
  if (large.size)
    throw new Error(
      `Archivos de más de 5 MB; comprueba que no sean exportaciones privadas:\n${entries
        .filter((entry) => large.has(entry.oid))
        .map((entry) => entry.path)
        .join("\n")}`,
    );

  const temporary = mkdtempSync(join(tmpdir(), "soloq-staged-audit-"));
  const snapshot = join(temporary, "index");
  const report = join(temporary, "report.json");
  try {
    mkdirSync(snapshot);
    // Audit the full index, including staged secrets hidden by clean unstaged edits.
    // Git's ignored-file rules are checked above even for files added with -f.
    git(["checkout-index", "--all", `--prefix=${resolve(snapshot)}${sep}`]);
    const config = join(snapshot, ".gitleaks.toml");
    if (!existsSync(config))
      throw new Error("Añade .gitleaks.toml al índice antes de continuar.");
    const flags = [
      "--config",
      config,
      "--redact=100",
      "--no-banner",
      "--no-color",
    ];
    scan(binary, ["dir", snapshot, ...flags], report);
    if (mode === "--all")
      scan(binary, ["git", ".", "--log-opts=--all", ...flags], report);
    console.log(
      `${paths.length} archivos revisados; sin archivos privados ni secretos detectados${mode === "--all" ? " en el índice y el historial" : " en el índice"}.`,
    );
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
