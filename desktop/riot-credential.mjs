import { execFile } from "node:child_process";
import { stat } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

// The helper reads ciphertext under the current Windows identity. Plaintext
// is returned to the local service through its captured pipe.
const unprotect = `
$ErrorActionPreference = 'Stop'
$value = ConvertTo-SecureString (Get-Content -LiteralPath $env:SOLOQ_RIOT_CREDENTIAL_PATH -Raw).Trim()
$address = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($value)
try {
  [Console]::Write([Runtime.InteropServices.Marshal]::PtrToStringBSTR($address))
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($address)
  $value.Dispose()
}
`;

export function isRiotCredential(value) {
  return typeof value === "string" && /^RGAPI-[a-zA-Z0-9-]{20,120}$/.test(value);
}

export async function readRiotCredential(directory) {
  const credentialPath = join(directory, "riot-key.dpapi");
  try {
    const file = await stat(credentialPath);
    if (!file.isFile() || file.size > 4096) throw new Error("Credencial local inválida.");
    const shell = join(process.env.SystemRoot ?? "C:\\Windows",
      "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
    const { stdout } = await run(shell, [
      "-NoProfile", "-NonInteractive", "-EncodedCommand",
      Buffer.from(unprotect, "utf16le").toString("base64"),
    ], {
      env: { ...process.env, SOLOQ_RIOT_CREDENTIAL_PATH: credentialPath },
      timeout: 5000,
      maxBuffer: 4096,
      windowsHide: true,
    });
    if (!isRiotCredential(stdout)) throw new Error("Credencial local inválida.");
    return stdout;
  } catch (error) {
    if (error.code !== "ENOENT")
      console.warn("La credencial de Riot de esta cuenta no se pudo abrir. El perfil sigue disponible sin sincronización.");
    return undefined;
  }
}
