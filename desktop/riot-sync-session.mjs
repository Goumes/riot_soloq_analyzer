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
$file = $env:SOLOQ_DEVICE_FILE
if (-not [IO.File]::Exists($file)) {
  $bytes = New-Object byte[] 32
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
  try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
  $token = [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
  $secure = ConvertTo-SecureString -String $token -AsPlainText -Force
  try { $encrypted = ConvertFrom-SecureString -SecureString $secure } finally { $secure.Dispose() }
  [IO.File]::WriteAllText($file, $encrypted)
}
$value = ConvertTo-SecureString -String ([IO.File]::ReadAllText($file))
$address = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($value)
try { [Console]::Write([Runtime.InteropServices.Marshal]::PtrToStringBSTR($address)) }
finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($address)
  $value.Dispose()
}
`;

async function deviceToken(directory) {
  const shell = join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  const { stdout } = await promisify(execFile)(shell, [
    "-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(provision, "utf16le").toString("base64"),
  ], {
    env: { ...process.env, SOLOQ_DEVICE_FILE: join(directory, "sync-device.dpapi") },
    timeout: 8000, maxBuffer: 4096, windowsHide: true,
  });
  return stdout.trim();
}

export function createRiotSyncSession(configuration, directory, {
  fetcher = globalThis.fetch, readToken = deviceToken,
} = {}) {
  const { gateway } = riotSyncConfiguration(configuration);
  let pending;
  async function credential() {
    pending ??= readToken(directory).catch(() => undefined);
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
