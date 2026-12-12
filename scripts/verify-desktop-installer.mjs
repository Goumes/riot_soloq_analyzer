import { createHash } from "node:crypto";
import { open, readFile, writeFile } from "node:fs/promises";

const versionNumber = "(?:0|[1-9][0-9]*)";
const releaseVersion = new RegExp(
  `^${versionNumber}\\.${versionNumber}\\.${versionNumber}(?:-rc\\.${versionNumber})?$`,
);
const gitSha = /^[0-9a-f]{40}$/;
const sha256 = /^[0-9a-f]{64}$/;

async function installerDigest(installerPath) {
  const installer = await open(installerPath, "r");
  try {
    const stat = await installer.stat();
    if (!stat.isFile() || stat.size === 0) {
      throw new Error("El instalador debe ser un archivo con contenido.");
    }

    const hash = createHash("sha256");
    for await (const chunk of installer.createReadStream({ autoClose: false })) {
      hash.update(chunk);
    }
    return hash.digest("hex");
  } finally {
    await installer.close();
  }

}

async function run(args) {
  const create = args[0] === "--create";
  const [manifestPath, installerPath, version, commit, destination, runId] = create ? args.slice(1) : args;
  if (args.length !== (create ? 7 : 4) || !manifestPath || !installerPath ||
      !releaseVersion.test(version) || !gitSha.test(commit) ||
      (create && (!destination.trim() || !/^[1-9][0-9]*$/.test(runId)))) {
    throw new Error([
      "Uso: node scripts/verify-desktop-installer.mjs <manifiesto> <instalador> <versión> <SHA del commit>",
      "Para crear: añade --create antes de los argumentos y <destino> <ID del run> al final.",
    ].join("\n"));
  }

  if (create) {
    const manifest = { version, commit, sha256: await installerDigest(installerPath), destination, run: runId };
    await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n", { flag: "wx" });
    console.log(`Manifiesto creado para ${version} (${commit}).`);
    return;
  }

  const manifest = JSON.parse((await readFile(manifestPath, "utf8")).replace(/^\uFEFF/, ""));
  if (!manifest || manifest.version !== version) {
    throw new Error("La versión del manifiesto no coincide con la versión esperada.");
  }
  if (manifest.commit !== commit) {
    throw new Error("El SHA del manifiesto no coincide con el commit esperado.");
  }
  if (typeof manifest.sha256 !== "string" || !sha256.test(manifest.sha256)) {
    throw new Error("El manifiesto requiere un SHA-256 hexadecimal en minúsculas.");
  }
  if (await installerDigest(installerPath) !== manifest.sha256) {
    throw new Error("El SHA-256 del instalador no coincide con el manifiesto.");
  }
  console.log(`Instalador verificado (${version}, ${commit}, SHA-256 ${manifest.sha256}).`);
}

try {
  await run(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
