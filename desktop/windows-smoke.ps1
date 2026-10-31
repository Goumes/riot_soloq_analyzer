$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$temporary = Join-Path $env:RUNNER_TEMP 'SoloQ installed smoke'
New-Item -ItemType Directory -Force $temporary | Out-Null
$data = Join-Path $temporary 'user data'
$installed = Join-Path $temporary 'application'
$setup = (Get-ChildItem "$root\release\SoloQ-Lab-Setup-*-x64.exe" | Select-Object -First 1).FullName
function Install-App {
  $process = Start-Process -FilePath $setup -ArgumentList @('/S', "/D=$installed") -PassThru
  if (-not $process.WaitForExit(180000)) { $process.Kill(); throw 'El instalador no ha terminado.' }
  if ($process.ExitCode -ne 0) { throw "Falló la instalación: $($process.ExitCode)" }
}
function Test-App($mode, $report) {
  $executable = Join-Path $installed 'SoloQ Lab.exe'
  # Exercise the installed app without developer runtimes on PATH.
  $savedPath = $env:PATH
  try {
    $env:PATH = "$env:SystemRoot\System32;$env:SystemRoot"
    $process = Start-Process -FilePath $executable -ArgumentList @('--smoke-test', "--smoke-data-dir=`"$data`"", "--smoke-report=`"$report`"", $mode) -PassThru
    if (-not $process.WaitForExit(180000)) { $process.Kill(); throw 'La aplicación instalada no ha terminado la comprobación.' }
    if ($process.ExitCode -ne 0 -or -not (Test-Path $report)) { throw 'Falló el arranque de la aplicación instalada.' }
  } finally { $env:PATH = $savedPath }
}
Install-App
Test-App '--smoke-seed' (Join-Path $temporary 'first.json')
Install-App
Test-App '--smoke-expect-state' (Join-Path $temporary 'update.json')
Get-Content (Join-Path $temporary 'update.json')
