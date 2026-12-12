import { createHash } from "node:crypto";
import { open, readFile } from "node:fs/promises";

const versionNumber = "(?:0|[1-9][0-9]*)";
const releaseVersion = new RegExp(
  `^${versionNumber}\\.${versionNumber}\\.${versionNumber}(?:-rc\\.${versionNumber})?$`,
);
const gitSha = /^[0-9a-f]{40}$/;
const sha256 = /^[0-9a-f]{64}$/;

async function verifyInstaller(args) {
  const [manifestPath, installerPath, expectedVersion, expectedCommit] = args;
  if (args.length !== 4 || !manifestPath || !installerPath ||
      !releaseVersion.test(expectedVersion) || !gitSha.test(expectedCommit)) {
    throw new Error(
      "Uso: node scripts/verify-desktop-installer.mjs <manifiesto> <instalador> <versión> <SHA del commit>",
    );
  }

  const manifest = JSON.parse((await readFile(manifestPath, "utf8")).replace(/^\uFEFF/, ""));
  if (!manifest || manifest.version !== expectedVersion) {
    throw new Error("La versión del manifiesto no coincide con la versión esperada.");
  }
  if (manifest.commit !== expectedCommit) {
    throw new Error("El SHA del manifiesto no coincide con el commit esperado.");
  }
  if (typeof manifest.sha256 !== "string" || !sha256.test(manifest.sha256)) {
    throw new Error("El manifiesto requiere un SHA-256 hexadecimal en minúsculas.");
  }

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
    if (hash.digest("hex") !== manifest.sha256) {
      throw new Error("El SHA-256 del instalador no coincide con el manifiesto.");
    }
  } finally {
    await installer.close();
  }

  console.log(`Instalador verificado (${expectedVersion}, ${expectedCommit}, SHA-256 ${manifest.sha256}).`);
}

try {
  await verifyInstaller(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
