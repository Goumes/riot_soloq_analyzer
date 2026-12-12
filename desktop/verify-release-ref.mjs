import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";

const [version, tag, source, ...extra] = process.argv.slice(2);
const expectedVersion = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-rc\.(0|[1-9][0-9]*))?$/;

function git(args, error) {
  try {
    return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    throw new Error(error);
  }
}

try {
  if (extra.length || !expectedVersion.test(version ?? "") || tag !== `v${version}`) {
    throw new Error("El tag debe coincidir con una versión estable X.Y.Z o candidata X.Y.Z-rc.N.");
  }
  const [baseVersion, candidate] = version.split("-rc.");
  const { version: packageVersion } = JSON.parse(await readFile("package.json", "utf8"));
  if (packageVersion !== baseVersion) {
    throw new Error("La versión del paquete debe coincidir con la versión base del tag.");
  }
  const validSource = candidate === undefined
    ? source === "refs/remotes/origin/master"
    : source?.startsWith("refs/remotes/origin/release/");
  if (!validSource) {
    throw new Error("La versión estable debe proceder de master y la candidata de una rama release/*.");
  }
  git(["check-ref-format", source], "La referencia de origen no es válida.");
  const head = git(["rev-parse", "--verify", "HEAD"], "Falta el commit del checkout.");
  const tagged = git(["rev-parse", "--verify", `refs/tags/${tag}^{commit}`], "No se encontró el tag local.");
  if (head !== tagged) throw new Error("El checkout debe coincidir con el commit que señala el tag.");
  git(["show-ref", "--verify", source], "Falta la referencia remota de procedencia.");
  git(["merge-base", "--is-ancestor", head, source], "El tag queda fuera de la rama de procedencia esperada.");
  if (git(["status", "--porcelain"], "No se pudo comprobar el estado del checkout.")) {
    throw new Error("El empaquetado por tag requiere un checkout limpio.");
  }
  console.log(`Verificada la procedencia de ${tag} (${head}).`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
