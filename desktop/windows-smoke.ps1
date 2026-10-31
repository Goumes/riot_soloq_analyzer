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
    $process = Start-Process -FilePath $executable -ArgumentList @('--smoke-test', "--smoke-data-dir=`"$data`"", "--smoke-report=`"$report`"", $mode) -RedirectStandardOutput "$report.stdout.log" -RedirectStandardError "$report.stderr.log" -PassThru
    $finished = $process.WaitForExit(240000)
    if (-not $finished) { & "$env:SystemRoot\System32\taskkill.exe" /PID $process.Id /T /F | Out-Null }
    if (-not $finished -or $process.ExitCode -ne 0 -or -not (Test-Path $report)) {
      foreach ($log in @("$report.stdout.log", "$report.stderr.log", (Join-Path $data 'storage/.runtime/startup-status.json'))) {
        if (Test-Path $log) { Get-Content $log -Tail 60 }
      }
      throw 'Falló el arranque de la aplicación instalada; consulta el diagnóstico anterior.'
    }
  } finally { $env:PATH = $savedPath }
}
Install-App
Test-App '--smoke-seed' (Join-Path $temporary 'first.json')
Install-App
Test-App '--smoke-expect-state' (Join-Path $temporary 'update.json')
Get-Content (Join-Path $temporary 'update.json')
