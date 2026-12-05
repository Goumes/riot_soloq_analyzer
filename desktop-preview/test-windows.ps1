param(
  [Parameter(Mandatory)]
  [string] $Executable,
  [string] $BenchmarkOutput,
  [string] $DashboardOutput
)

$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') {
  throw 'This smoke launcher is for disposable GitHub-hosted Windows runners.'
}

$exe = Get-Item -LiteralPath $Executable
$runtimeId = '{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}'
$versions = @(
  "HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\$runtimeId",
  "HKCU:\SOFTWARE\Microsoft\EdgeUpdate\Clients\$runtimeId"
) | ForEach-Object {
  (Get-ItemProperty -LiteralPath $_ -Name pv -ErrorAction SilentlyContinue).pv
} | Where-Object { $_ -and $_ -ne '0.0.0.0' }
if (-not $versions) {
  throw 'WebView2 Evergreen Runtime is missing from the runner.'
}

$listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 0)
$listener.Start()
try {
  $port = $listener.LocalEndpoint.Port
} finally {
  $listener.Stop()
}

$policy = 'HKLM:\SOFTWARE\Policies\Microsoft\Edge\WebView2\AdditionalBrowserArguments'
if (-not (Test-Path -LiteralPath $policy)) {
  New-Item -Path $policy -Force | Out-Null
}
if ((Get-Item -LiteralPath $policy).GetValueNames() -contains $exe.Name) {
  throw "The WebView2 runner policy already defines arguments for $($exe.Name)."
}

# WebView2 150+ ignores environment-supplied browser arguments for elevated hosts.
New-ItemProperty -LiteralPath $policy -Name $exe.Name -PropertyType String -Value "--remote-debugging-port=$port --remote-debugging-address=127.0.0.1" | Out-Null
$env:SOLOQ_RANK_PREVIEW_EXE = $exe.FullName
$env:SOLOQ_RANK_PREVIEW_CDP_PORT = "$port"
try {
  Write-Host "WebView2 Evergreen $($versions -join ', '), machine policy for $($exe.Name), CDP 127.0.0.1:$port"
  if ($DashboardOutput) {
    $env:SOLOQ_DASHBOARD_WEBVIEW2_VERSION = $versions -join ', '
    $report = node web/scripts/benchmark-desktop-dashboard.mjs
    if ($LASTEXITCODE -ne 0) {
      throw "The dashboard benchmark exited with code $LASTEXITCODE."
    }
    $report | Set-Content -Encoding utf8 -LiteralPath $DashboardOutput
    return
  }
  npm run test:rank-preview
  if ($LASTEXITCODE -ne 0) {
    $exitCode = $LASTEXITCODE
    Get-Process -Name msedgewebview2 -ErrorAction SilentlyContinue |
      Select-Object Id, Path | Format-Table -AutoSize
    throw "The native rank preview smoke test exited with code $exitCode."
  }
  if ($BenchmarkOutput) {
    $env:SOLOQ_RANK_RUNNER = @{
      image = $env:ImageVersion
      os = (Get-CimInstance Win32_OperatingSystem).Caption
      disk = @(Get-CimInstance Win32_DiskDrive | Select-Object Model, MediaType)
      power = (powercfg /GETACTIVESCHEME | Out-String).Trim()
      webview2 = @($versions)
    } | ConvertTo-Json -Compress -Depth 3
    $benchmark = node web/scripts/benchmark-rank-preview.mjs
    if ($LASTEXITCODE -ne 0) {
      throw "The Windows rank benchmark exited with code $LASTEXITCODE."
    }
    $benchmark | Set-Content -Encoding utf8 -LiteralPath $BenchmarkOutput
  }
} finally {
  Remove-ItemProperty -LiteralPath $policy -Name $exe.Name
}
