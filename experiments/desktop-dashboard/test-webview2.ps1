param([switch]$CompareRuntimes, [switch]$Candidate)

$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') {
  throw 'La automatización requiere un runner hospedado y desechable.'
}

$listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 0)
$listener.Start()
try {
  $port = $listener.LocalEndpoint.Port
} finally {
  $listener.Stop()
}

$policy = 'HKLM:\SOFTWARE\Policies\Microsoft\Edge\WebView2\AdditionalBrowserArguments'
$application = 'soloq-lab-desktop.exe'
if (Get-ItemProperty -LiteralPath $policy -Name $application -ErrorAction SilentlyContinue) {
  throw 'La política específica del ejecutable ya existe.'
}
$created = -not (Test-Path -LiteralPath $policy)
if ($created) { $null = New-Item -Path $policy -Force }
try {
  $arguments = "--remote-debugging-address=127.0.0.1 --remote-debugging-port=$port"
  $null = New-ItemProperty -LiteralPath $policy -Name $application -PropertyType String -Value $arguments
  if ($CompareRuntimes) {
    node --experimental-transform-types experiments/desktop-runtimes/compare.mjs $port |
      Tee-Object -FilePath desktop-runtime-report.json
  } elseif ($Candidate) {
    node --experimental-transform-types experiments/desktop-runtimes/candidate-windows.mjs $port
  } else {
    node --experimental-transform-types experiments/desktop-dashboard/webview2-smoke.mjs $port
  }
  if ($LASTEXITCODE -ne 0) { throw "El recorrido WebView2 terminó con código $LASTEXITCODE." }
} finally {
  Remove-ItemProperty -LiteralPath $policy -Name $application -ErrorAction SilentlyContinue
  if ($created -and -not (Get-Item -LiteralPath $policy).Property) {
    Remove-Item -LiteralPath $policy
  }
}
