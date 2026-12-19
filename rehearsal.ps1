#Requires -Version 7.0
param(
  [Parameter(Mandatory)][string]$Installer,
  [switch]$ExpectRiotSync,
  [string]$Previous, [string]$Mode, [string]$Extract
)

$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or -not $env:RUNNER_TEMP) { throw 'El ensayo requiere un runner Windows desechable.' }

$scratch = Join-Path $env:RUNNER_TEMP "soloq-installer-$([Guid]::NewGuid().ToString('N'))"
$install = Join-Path $scratch 'installed'
$profile = Join-Path $scratch 'profile'
$program = Join-Path $install 'soloq-lab-desktop.exe'
$python = Join-Path $install 'runtime\python\python.exe'
$installedNode = Join-Path $install 'runtime\node.exe'
$sqlite = Join-Path $profile 'SoloQ Lab\candidate\profile.sqlite'
$previousLocal = $env:LOCALAPPDATA
$previousPath = $env:PATH
$node = (Get-Command node.exe).Source
$launcher = $null
$window = $null
$bridge = $null

function Wait-Until($Condition, $Message) {
  $deadline = [Diagnostics.Stopwatch]::StartNew()
  do {
    $result = & $Condition
    if ($result) { return $result }
    Start-Sleep -Milliseconds 250
  } while ($deadline.Elapsed.TotalSeconds -lt 30)
  throw $Message
}

function Open-Installed {
  $script:launcher = Start-Process -FilePath $program -WorkingDirectory $scratch -PassThru
  $script:window = Wait-Until {
    if ($launcher.HasExited) { throw "El iniciador terminó con código $($launcher.ExitCode)." }
    Get-Process -Name 'soloq-lab-desktop' -ErrorAction SilentlyContinue |
      Where-Object {
        $_.Id -ne $launcher.Id -and $_.Path -eq $program -and
        $_.MainWindowHandle -ne 0 -and $_.MainWindowTitle -eq 'SoloQ Lab'
      } |
      Select-Object -First 1
  } 'La instalación no mostró la ventana del WebView.'
  if (-not (Test-Path -LiteralPath $sqlite -PathType Leaf)) { throw 'Falta el perfil fuera del directorio instalado.' }
  $script:bridge = Wait-Until {
    Get-Process -Name 'python' -ErrorAction SilentlyContinue |
      Where-Object { $_.Path -eq $python } |
      Select-Object -First 1
  } 'La instalación no inició su puente de Coach.'
  $listener = Wait-Until {
    Get-NetTCPConnection -OwningProcess $bridge.Id -State Listen -ErrorAction SilentlyContinue |
      Where-Object LocalAddress -eq '127.0.0.1' |
      Select-Object -First 1
  } 'El puente instalado no abrió un puerto loopback.'
  $health = Invoke-RestMethod -Uri "http://127.0.0.1:$($listener.LocalPort)/health" -TimeoutSec 5 -NoProxy
  if ($health.service -ne 'soloq-coach-bridge' -or $health.protocol -ne 1) {
    throw 'El proceso Python instalado no confirmó la identidad del puente.'
  }
}

function Close-Installed {
  $window.Refresh()
  if ($window.MainWindowTitle -ne 'SoloQ Lab') { throw 'La ventana principal dejó de estar disponible.' }
  if (-not $window.CloseMainWindow()) { throw 'No se pudo cerrar gráficamente la ventana.' }
  if (-not $window.WaitForExit(15000)) { throw "El host Tauri $($window.Id) siguió activo tras cerrar la ventana." }
  if (-not $launcher.WaitForExit(20000)) {
    $alive = Get-Process -Name 'soloq-lab-desktop', 'python', 'node' -ErrorAction SilentlyContinue |
      Where-Object { $_.Path -in @($program, $python, $installedNode) } |
      ForEach-Object { "$($_.ProcessName):$($_.Id)" }
    throw "La instalación no cerró en 20 s. Procesos del ensayo abiertos: $($alive -join ', ')."
  }
  if ($launcher.ExitCode -ne 0) { throw "El iniciador terminó con código $($launcher.ExitCode) al cerrar." }
  if (-not $bridge.WaitForExit(5000)) { throw 'El Coach instalado quedó abierto.' }
  $null = Wait-Until {
    -not (Get-Process -Name 'node' -ErrorAction SilentlyContinue | Where-Object Path -eq $installedNode)
  } 'Quedaron procesos Node de la aplicación instalada.'
}

try {
  $null = New-Item -ItemType Directory -Force $scratch, $profile
  $setup = Start-Process -FilePath $Previous -ArgumentList @('/S', "/D=$install") -PassThru -Wait
  if ($setup.ExitCode -ne 0) { throw "El instalador falló con código $($setup.ExitCode)." }
  if (-not (Test-Path -LiteralPath $program -PathType Leaf)) { throw 'El instalador no creó la entrada esperada.' }
  if ($ExpectRiotSync) {
    $desktopRuntime = Join-Path $install 'runtime\desktop'
    if (-not (Test-Path -LiteralPath (Join-Path $desktopRuntime 'riot-sync-config.json') -PathType Leaf) -or
        (Test-Path -LiteralPath (Join-Path $desktopRuntime 'riot-key.ps1'))) {
      throw 'El instalador de grupo debe incluir la configuración pública y excluir el asistente de clave personal.'
    }
    $probe = @'
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
const [runtime, directory] = process.argv.slice(1);
const sync = await import(pathToFileURL(join(runtime, "riot-sync-session.mjs")));
const config = await sync.readRiotSyncConfiguration();
assert.deepEqual(Object.keys(config), ["gateway"]);
const open = () => sync.createRiotSyncSession(config, directory, {
  fetcher: async () => { throw new Error("Unexpected network access"); },
});
const first = await open().deviceId();
assert.match(first, /^[a-f0-9]{64}$/);
assert.ok(first === await open().deviceId());
const encrypted = await readFile(join(directory, "sync-device.dpapi"));
assert.ok(encrypted.length > 64 && !encrypted.includes(first));
'@
    & $installedNode --input-type=module -e $probe $desktopRuntime $scratch
    if ($LASTEXITCODE -ne 0) { throw 'Falló la persistencia protegida de la identidad del equipo.' }
  }

  $env:LOCALAPPDATA = $profile
  $env:PATH = "$env:SystemRoot\System32;$env:SystemRoot"
  Open-Installed
  Close-Installed

  & $node --input-type=module -e 'import {DatabaseSync} from "node:sqlite"; const db = new DatabaseSync(process.argv[1]); db.exec("CREATE TABLE installer_smoke (value TEXT); INSERT INTO installer_smoke VALUES (''synthetic'')"); db.close();' $sqlite
  if ($LASTEXITCODE -ne 0) { throw 'No se pudo escribir el marcador de perfil sintético.' }

  Write-Host "Baseline installed and closed with SQLite marker"
  $env:PATH = $previousPath
  if ($Mode -eq "interrupt") {
    $old = (Get-Item $installedNode).Length
    $setup = Start-Process -FilePath $Installer -ArgumentList @('/S', "/D=$install") -PassThru
    $timer = [Diagnostics.Stopwatch]::StartNew()
    $partial = $false
    while (-not $setup.HasExited -and $timer.Elapsed.TotalSeconds -lt 100) {
      $target = [IO.FileInfo]::new($installedNode)
      $length = if ($target.Exists) { $target.Length } else { 0 }
      if ($length -gt 0 -and $length -lt $old) {
        $setup.Kill($true)
        $setup.WaitForExit()
        $partial = $true
        Write-Host "Interrupted installer during Node write at $length of $old bytes"
        break
      }
      Start-Sleep -Milliseconds 5
    }
    if (-not $partial) { throw 'No partial write observed' }
    if (-not (Test-Path $sqlite)) { throw 'Profile missing after interruption' }
  }
  $setup = Start-Process -FilePath $Installer -ArgumentList @('/S', "/D=$install") -PassThru -Wait
  if ($setup.ExitCode -ne 0) { throw "Upgrade failed $($setup.ExitCode)" }
  $count = 0
  foreach ($item in Get-ChildItem "$Extract/runtime" -Recurse -File) {
    $rel = [IO.Path]::GetRelativePath($Extract,$item.FullName)
    if ((Get-FileHash -LiteralPath $item.FullName).Hash -ne (Get-FileHash -LiteralPath (Join-Path $install $rel)).Hash) { throw "Mismatch $rel" }
    $count++
  }
  if ($count -lt 1000 -or (Get-FileHash $program).Hash -ne (Get-FileHash "$Extract/soloq-lab-desktop.exe").Hash) { throw 'Incomplete installation' }
  Write-Host "Verified installed host and $count runtime files under $Mode"
  $env:PATH = "$env:SystemRoot\System32;$env:SystemRoot"
  Open-Installed
  Close-Installed
  & $node --input-type=module -e 'import assert from "node:assert/strict"; import {DatabaseSync} from "node:sqlite"; const db = new DatabaseSync(process.argv[1], {readOnly: true}); assert.equal(db.prepare("PRAGMA integrity_check").get().integrity_check, "ok"); assert.equal(db.prepare("SELECT value FROM installer_smoke").get().value, "synthetic"); db.close();' $sqlite
  if ($LASTEXITCODE -ne 0) { throw 'La reapertura no conservó el perfil sintético.' }
  Write-Host 'Instalación, WebView2 y reapertura del perfil sintético comprobados.'
} finally {
  $env:LOCALAPPDATA = $previousLocal
  $env:PATH = $previousPath
  if ($launcher -and -not $launcher.HasExited) { Stop-Process -Id $launcher.Id -Force }
}
