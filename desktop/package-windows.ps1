#Requires -Version 7.0
param(
  [Parameter(Mandatory)][string]$Version,
  [string]$ReleaseTag,
  [string]$SourceRef,
  [string]$RiotSyncConfig,
  [switch]$RequireRiotSync
)

$ErrorActionPreference = 'Stop'
if ($RequireRiotSync -and -not $RiotSyncConfig) { throw 'El instalador del grupo requiere su configuración pública de sincronización.' }
if ($RiotSyncConfig) { $RiotSyncConfig = (Resolve-Path -LiteralPath $RiotSyncConfig).Path }
if ($Version -cnotmatch '^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(-rc\.(0|[1-9][0-9]*))?$') {
  throw 'Indica una versión estable X.Y.Z o una candidata X.Y.Z-rc.N.'
}

$root = Split-Path $PSScriptRoot -Parent
$build = Join-Path $PSScriptRoot "target\installer-$([Guid]::NewGuid().ToString('N'))"
$runtime = Join-Path $build 'runtime'
$configuration = Join-Path $build 'tauri-installer.json'

function Invoke-Checked($Command) {
  & $Command @args
  if ($LASTEXITCODE -ne 0) { throw "$Command terminó con código $LASTEXITCODE." }
}

Push-Location $root
try {
  if ($ReleaseTag -or $SourceRef) {
    Invoke-Checked 'node' 'desktop/verify-release-ref.mjs' $Version $ReleaseTag $SourceRef
  }
  $node = Invoke-Checked 'node' '-p' 'process.arch === "x64" && process.version === "v22.23.5" ? process.execPath : ""'
  if (-not $node) { throw 'El empaquetado requiere Node.js 22.23.5 x64.' }
  $python = Invoke-Checked 'python' '-c' 'import struct,sys; print(sys.base_prefix if struct.calcsize("P") == 8 and sys.version_info[:3] == (3,12,10) else "")'
  if (-not $python) { throw 'El empaquetado requiere Python 3.12.10 x64.' }

  Invoke-Checked 'npm.cmd' 'ci'
  Invoke-Checked 'npm.cmd' '--prefix' 'web' 'ci'
  Invoke-Checked 'npm.cmd' 'run' 'build'
  $null = New-Item -ItemType Directory -Force $runtime
  $null = New-Item -ItemType Directory -Force (Join-Path $runtime 'desktop'), (Join-Path $runtime 'scripts'),
    (Join-Path $runtime 'web\scripts'), (Join-Path $runtime 'node_modules\@openai'), (Join-Path $runtime 'python')

  Copy-Item -LiteralPath $node -Destination (Join-Path $runtime 'node.exe')
  Copy-Item -LiteralPath (Join-Path (Split-Path $node) 'LICENSE') -Destination (Join-Path $runtime 'NODE-LICENSE.txt')
  Copy-Item -LiteralPath (Join-Path $root 'LICENSE') -Destination (Join-Path $runtime 'SOLOQ-LICENSE.txt')
  $modules = @(
    'backup-staging.mjs'
    'candidate.mjs'
    'coach-provider.mjs'
    'installed.mjs'
    'local-bindings.mjs'
    'local-service.mjs'
    'persistent-schema.mjs'
    'riot-assets.mjs'
    'riot-credential.mjs'
    'sqlite.mjs'
    'riot-sync-session.mjs'
  )
  foreach ($file in $modules) {
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot $file) -Destination (Join-Path $runtime 'desktop')
  }
  if ($RiotSyncConfig) {
    Invoke-Checked 'node' '--input-type=module' '-e' 'import { readFileSync, writeFileSync } from "node:fs"; import { riotSyncConfiguration } from "./desktop/riot-sync-session.mjs"; const [source, target] = process.argv.slice(1); const config = riotSyncConfiguration(JSON.parse(readFileSync(source, "utf8").replace(/^\uFEFF/, ""))); writeFileSync(target, JSON.stringify(config));' $RiotSyncConfig (Join-Path $runtime 'desktop\riot-sync-config.json')
  } else {
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'riot-key.ps1') -Destination (Join-Path $runtime 'desktop')
  }
  foreach ($file in @('scripts\node-runtime.mjs', 'scripts\processes.mjs', 'web\scripts\migration-plan.mjs', 'package.json')) {
    Copy-Item -LiteralPath (Join-Path $root $file) -Destination (Join-Path $runtime $file)
  }
  Copy-Item -LiteralPath (Join-Path $root 'web\dist'), (Join-Path $root 'web\drizzle') -Destination (Join-Path $runtime 'web') -Recurse
  Copy-Item -LiteralPath (Join-Path $root 'node_modules\@openai\codex-win32-x64') -Destination (Join-Path $runtime 'node_modules\@openai') -Recurse

  $embedded = Join-Path $runtime 'python'
  foreach ($file in @('python.exe', 'python3.dll', 'python312.dll', 'vcruntime140.dll', 'vcruntime140_1.dll', 'LICENSE.txt', 'DLLs')) {
    Copy-Item -LiteralPath (Join-Path $python $file) -Destination $embedded -Recurse
  }
  $stdlib = Join-Path $embedded 'Lib'
  $null = New-Item -ItemType Directory -Force $stdlib
  Get-ChildItem -LiteralPath (Join-Path $python 'Lib') -Force | Where-Object Name -ne 'site-packages' |
    Copy-Item -Destination $stdlib -Recurse
  Invoke-Checked 'python' '-m' 'pip' 'install' '--disable-pip-version-check' '--target' (Join-Path $stdlib 'site-packages') '.'
  Invoke-Checked (Join-Path $embedded 'python.exe') '-I' '-c' 'import coach_bridge, requests, dotenv'

  $relativeRuntime = [IO.Path]::GetRelativePath($PSScriptRoot, $runtime).Replace('\', '/') + '/'
  @{
    productName = 'SoloQ Lab Desktop'
    version = $Version
    bundle = @{
      active = $true
      targets = @('nsis')
      resources = @{ $relativeRuntime = 'runtime/' }
      windows = @{ nsis = @{ installMode = 'currentUser'; compression = 'zlib' } }
    }
  } | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $configuration -Encoding utf8

  Push-Location $PSScriptRoot
  try {
    Invoke-Checked 'npx.cmd' '--yes' '@tauri-apps/cli@2.13.0' 'build' '--target' 'x86_64-pc-windows-msvc' '--config' $configuration '--ci' '--' '--locked'
  } finally { Pop-Location }
} finally {
  Pop-Location
  if (Test-Path -LiteralPath $build) { Remove-Item -LiteralPath $build -Recurse -Force }
}
