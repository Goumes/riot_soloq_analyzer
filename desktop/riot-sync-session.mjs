import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

export function riotSyncConfiguration(value) {
  const gateway = value?.gateway;
  if (typeof gateway !== "string" || Object.keys(value).length !== 1 ||
      !/^https:\/\/[a-z0-9.-]+\/?$/i.test(gateway) || /RGAPI-/i.test(gateway))
    throw new Error("Se requiere únicamente el origen HTTPS del servicio de Riot.");
  return { gateway: new URL(gateway).origin };
}

export async function readRiotSyncConfiguration() {
  const file = await readFile(new URL("./riot-sync-config.json", import.meta.url), "utf8")
    .catch((error) => { if (error.code !== "ENOENT") throw error; });
  if (file !== undefined) return riotSyncConfiguration(JSON.parse(file.replace(/^\uFEFF/, "")));
  const personal = await readFile(new URL("./riot-key.ps1", import.meta.url)).catch(() => undefined);
  return personal ? undefined : null;
}

// Generate inside PowerShell so neither arguments nor environment contain the token.
const provision = `
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try {
  Add-Type -AssemblyName System.Security
  $scope = [System.Security.Cryptography.DataProtectionScope]::CurrentUser
  $file = $env:SOLOQ_DEVICE_FILE
} catch { exit 11 }
try {
  if (-not [System.IO.File]::Exists($file)) {
    $bytes = [byte[]]::new(32)
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    $protected = [System.Security.Cryptography.ProtectedData]::Protect($bytes, $null, $scope)
    [System.IO.File]::WriteAllBytes($file, $protected)
  }
} catch { exit 12 }
try {
  $protected = [System.IO.File]::ReadAllBytes($file)
  $plain = [System.Security.Cryptography.ProtectedData]::Unprotect($protected, $null, $scope)
  if ($plain.Length -ne 32) { exit 13 }
  [Console]::Write([System.BitConverter]::ToString($plain).Replace('-', '').ToLowerInvariant())
} catch { exit 14 }
`;

async function deviceToken(directory) {
  const shell = join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  const { stdout } = await promisify(execFile)(shell, [
    "-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(provision, "utf16le").toString("base64"),
  ], {
    env: { ...process.env, SOLOQ_DEVICE_FILE: join(directory, "sync-device.dpapi") },
    timeout: 8000, maxBuffer: 65536, windowsHide: true,
  });
  return stdout.trim();
}

export function createRiotSyncSession(configuration, directory, {
  fetcher = globalThis.fetch, readToken = deviceToken,
} = {}) {
  const { gateway } = riotSyncConfiguration(configuration);
  let pending;
  async function credential() {
    pending ??= readToken(directory).catch((error) => {
      const stage = [11, 12, 13, 14].includes(error.code) ? error.code : 10;
      pending = undefined;
      throw new Error(`Error de protección de Windows (DPAPI ${stage}).`);
    });
    const token = await pending;
    if (!token || !/^[a-f0-9]{64}$/.test(token)) {
      pending = undefined;
      throw new Error("Windows no pudo proteger la credencial del equipo.");
    }
    return token;
  }
  async function send(path, options) {
    const token = await credential();
    const response = await fetcher(new URL(path, gateway), {
      ...options, redirect: "error", headers: {
        Authorization: `Bearer ${token}`, "Content-Type": "application/json",
      },
    });
    if (response.status === 401) {
      const id = createHash("sha256").update(token).digest("hex");
      await response.body?.cancel();
      return new Response(null, { status: 401, headers: { "X-SoloQ-Device": id } });
    }
    return response;
  }
  return {
    async deviceId() {
      return createHash("sha256").update(await credential()).digest("hex");
    },
    async authorization() {
      return send("/v1/device", { signal: AbortSignal.timeout(15000) });
    },
    async requestOperation(identity, operation, signal) {
      const response = await send("/v1/riot", {
        method: "POST", signal, body: JSON.stringify(operation),
      });
      const revision = response.headers.get("X-SoloQ-Riot-Identity");
      if ((response.ok || revision) && (!revision || identity !== gateway + "/" + revision)) {
        await response.body?.cancel();
        return new Response(null, { status: 401 });
      }
      return response;
    },
    gateway,
  };
}
