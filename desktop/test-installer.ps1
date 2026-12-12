#Requires -Version 7.0
param(
  [Parameter(Mandatory)][string]$Installer
)

$ErrorActionPreference = 'Stop'
if (-not $env:RUNNER_TEMP) { throw 'El ensayo requiere un runner Windows desechable.' }

$scratch = Join-Path $env:RUNNER_TEMP "soloq-installer-$([Guid]::NewGuid().ToString('N'))"
$install = Join-Path $scratch 'installed'
$profile = Join-Path $scratch 'profile'
$program = Join-Path $install 'soloq-lab-desktop.exe'
$sqlite = Join-Path $profile 'SoloQ Lab\candidate\profile.sqlite'
$previousLocal = $env:LOCALAPPDATA
$previousPath = $env:PATH
$node = (Get-Command node.exe).Source
$launcher = $null
$window = $null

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
      Where-Object { $_.Id -ne $launcher.Id -and $_.Path -eq $program -and $_.MainWindowHandle -ne 0 } |
      Select-Object -First 1
  } 'La instalación no mostró la ventana del WebView.'
  if (-not (Test-Path -LiteralPath $sqlite -PathType Leaf)) { throw 'Falta el perfil fuera del directorio instalado.' }
}

function Close-Installed {
  if (-not $window.CloseMainWindow()) { throw 'No se pudo cerrar gráficamente la ventana.' }
  if (-not $launcher.WaitForExit(20000) -or $launcher.ExitCode -ne 0) { throw 'La instalación no cerró ordenadamente.' }
}

try {
  $null = New-Item -ItemType Directory -Force $scratch, $profile
  $setup = Start-Process -FilePath $Installer -ArgumentList @('/S', "/D=$install") -PassThru -Wait
  if ($setup.ExitCode -ne 0) { throw "El instalador falló con código $($setup.ExitCode)." }
  if (-not (Test-Path -LiteralPath $program -PathType Leaf)) { throw 'El instalador no creó la entrada esperada.' }

  $env:LOCALAPPDATA = $profile
  $env:PATH = "$env:SystemRoot\System32;$env:SystemRoot"
  Open-Installed
  Close-Installed

  & $node --input-type=module -e 'import {DatabaseSync} from "node:sqlite"; const db = new DatabaseSync(process.argv[1]); db.exec("CREATE TABLE installer_smoke (value TEXT); INSERT INTO installer_smoke VALUES (''synthetic'')"); db.close();' $sqlite
  if ($LASTEXITCODE -ne 0) { throw 'No se pudo escribir el marcador de perfil sintético.' }

  Open-Installed
  Close-Installed
  & $node --input-type=module -e 'import assert from "node:assert/strict"; import {DatabaseSync} from "node:sqlite"; const db = new DatabaseSync(process.argv[1], {readOnly: true}); assert.equal(db.prepare("SELECT value FROM installer_smoke").get().value, "synthetic"); db.close();' $sqlite
  if ($LASTEXITCODE -ne 0) { throw 'La reapertura no conservó el perfil sintético.' }
  Write-Host 'Instalación, WebView2 y reapertura del perfil sintético comprobados.'
} finally {
  $env:LOCALAPPDATA = $previousLocal
  $env:PATH = $previousPath
  if ($launcher -and -not $launcher.HasExited) { Stop-Process -Id $launcher.Id -Force }
}
