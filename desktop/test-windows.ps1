$ErrorActionPreference = 'Stop'
$directory = Join-Path ([IO.Path]::GetTempPath()) "soloq-native-$([guid]::NewGuid())"
New-Item -ItemType Directory -Path $directory | Out-Null
$stdout = Join-Path $directory 'stdout.log'
$stderr = Join-Path $directory 'stderr.log'
$launcher = $null
$runtime = Join-Path $directory 'runtime'
New-Item -ItemType Directory -Path $runtime | Out-Null

function Get-Descendants($rootId) {
  $snapshot = Get-CimInstance Win32_Process
  $seen = @($rootId)
  do {
    $level = @($snapshot | Where-Object {
      $_.ParentProcessId -in $seen -and $_.ProcessId -notin $seen
    })
    $seen += $level.ProcessId
  } while ($level.Count -gt 0)
  @($snapshot | Where-Object {
    $_.ProcessId -ne $rootId -and $_.ProcessId -in $seen
  })
}

function Test-PreviewWebView($process, $profile) {
  $process.Name -eq 'msedgewebview2.exe' -and $process.CommandLine -and
    $process.CommandLine.IndexOf($profile, [StringComparison]::OrdinalIgnoreCase) -ge 0
}

try {
  $previousTemp = $env:TEMP
  $previousTmp = $env:TMP
  $previousRiot = $env:RIOT_API_KEY
  $previousCoach = $env:SOLOQ_COACH_BRIDGE_TOKEN
  $previousOpenAI = $env:OPENAI_API_KEY
  $riotCanary = 'RGAPI-' + ('0' * 36)
  try {
    $env:TEMP = $runtime
    $env:TMP = $runtime
    $env:RIOT_API_KEY = $riotCanary
    $env:SOLOQ_COACH_BRIDGE_TOKEN = 'desktop-preview-coach-canary'
    $env:OPENAI_API_KEY = 'desktop-preview-openai-canary'
    $launcher = Start-Process node -ArgumentList 'desktop/run.mjs', 'preview' `
      -PassThru -RedirectStandardOutput $stdout -RedirectStandardError $stderr
  } finally {
    $env:TEMP = $previousTemp
    $env:TMP = $previousTmp
    $env:RIOT_API_KEY = $previousRiot
    $env:SOLOQ_COACH_BRIDGE_TOKEN = $previousCoach
    $env:OPENAI_API_KEY = $previousOpenAI
  }
  $deadline = [DateTime]::UtcNow.AddSeconds(45)
  $entry = $null
  $hostWindow = $null
  do {
    if ($launcher.HasExited) { throw 'El lanzador terminó antes de abrir la ventana.' }
    if (-not $entry) {
      $output = Get-Content -LiteralPath $stdout -Raw
      if ($output -match 'http://127\.0\.0\.1:[0-9]+/') {
        $entry = [uri]$Matches[0]
      }
    }
    if (-not $hostWindow) {
      $child = Get-CimInstance Win32_Process -Filter "ParentProcessId = $($launcher.Id) AND Name = 'soloq-lab-desktop.exe'"
      if ($child) {
        $candidate = Get-Process -Id $child.ProcessId -ErrorAction SilentlyContinue
        if ($candidate -and $candidate.MainWindowHandle -ne [IntPtr]::Zero -and
            $candidate.MainWindowTitle -eq 'SoloQ Lab') {
          $hostWindow = $candidate
        }
      }
    }
    if ($entry -and $hostWindow) { break }
    Start-Sleep -Milliseconds 250
  } while ([DateTime]::UtcNow -lt $deadline)
  if (-not $entry -or -not $hostWindow) { throw 'La ventana o el Worker no arrancaron en 45 segundos.' }

  $health = [uri]::new($entry, '/api/health')
  $status = Invoke-RestMethod -Uri $health -TimeoutSec 5
  if ($status.service -ne 'soloq-lab' -or $status.protocol -ne 1) {
    throw 'La ventana no dispone del Worker esperado.'
  }
  $bootstrap = Invoke-RestMethod -Uri ([uri]::new($entry, '/api/bootstrap')) -TimeoutSec 5
  if ($bootstrap.settings.riot_key_configured -ne $false -or @($bootstrap.matches).Count -ne 0) {
    throw 'El preview heredó credenciales o datos previos.'
  }
  $profiles = @(Get-ChildItem -LiteralPath $runtime -Directory -Filter 'soloq-desktop-*')
  if ($profiles.Count -ne 1 -or -not (Test-Path -LiteralPath (Join-Path $profiles[0].FullName 'webview'))) {
    throw 'No se encontró el perfil temporal del WebView.'
  }
  $owned = @(Get-Descendants $launcher.Id)
  if ($hostWindow.Id -notin $owned.ProcessId -or 'workerd.exe' -notin $owned.Name) {
    throw "La captura del árbol no contiene el host y workerd. Procesos vistos: $($owned.Name -join ', ')."
  }
  $webviewProfile = Join-Path $profiles[0].FullName 'webview'
  $deadline = [DateTime]::UtcNow.AddSeconds(10)
  do {
    $renderer = @(Get-CimInstance Win32_Process -Filter "Name = 'msedgewebview2.exe'" |
      Where-Object { Test-PreviewWebView $_ $webviewProfile })
    if ($renderer.Count -gt 0) { break }
    Start-Sleep -Milliseconds 250
  } while ([DateTime]::UtcNow -lt $deadline)
  if ($renderer.Count -eq 0) { throw 'No se observó un proceso WebView2 del perfil temporal.' }
  $owned = @(@($owned) + @($renderer) | Sort-Object -Property ProcessId -Unique)
  if (-not $hostWindow.CloseMainWindow()) { throw 'Windows no aceptó el cierre de la ventana.' }
  if (-not $hostWindow.WaitForExit(15000)) { throw 'El host Tauri siguió activo tras cerrar su ventana.' }
  if (-not $launcher.WaitForExit(15000)) { throw 'El lanzador siguió activo después del host Tauri.' }
  if ($launcher.ExitCode -ne 0) { throw "El lanzador terminó con código $($launcher.ExitCode)." }
  $connection = [Net.Sockets.TcpClient]::new()
  try {
    $connection.Connect($entry.Host, $entry.Port)
    throw 'El puerto del Worker sigue abierto después del cierre.'
  } catch [Net.Sockets.SocketException] {
    if ($_.Exception.SocketErrorCode -ne [Net.Sockets.SocketError]::ConnectionRefused) { throw }
  } finally {
    $connection.Dispose()
  }
  $deadline = [DateTime]::UtcNow.AddSeconds(5)
  do {
    $alive = @(Get-CimInstance Win32_Process | Where-Object {
      $process = $_
      $known = $owned | Where-Object {
        $_.ProcessId -eq $process.ProcessId -and $_.CreationDate -eq $process.CreationDate
      }
      $known -or (Test-PreviewWebView $process $webviewProfile)
    })
    if ($alive.Count -eq 0) { break }
    Start-Sleep -Milliseconds 250
  } while ([DateTime]::UtcNow -lt $deadline)
  if ($alive.Count -ne 0 -or (Test-Path -LiteralPath $profiles[0].FullName)) {
    throw 'El cierre dejó procesos auxiliares o el perfil temporal.'
  }
  $logs = Get-Content -LiteralPath $stdout, $stderr -Raw
  if ($logs -match [regex]::Escape($riotCanary) -or $logs -match 'desktop-preview-(coach|openai)-canary') {
    throw 'El log contiene una credencial sintética del entorno.'
  }
  if ($logs -match 'no confirmó el cierre ordenado') {
    throw 'El Worker necesitó un cierre forzado.'
  }
  Write-Host "Cierre limpio de $($owned.Count) procesos y borrado del perfil temporal verificados."
} finally {
  if ($launcher -and -not $launcher.HasExited) {
    taskkill.exe /PID $launcher.Id /T /F | Out-Host
    $null = $launcher.WaitForExit(5000)
  }
  Get-Content -LiteralPath $stdout, $stderr -ErrorAction SilentlyContinue | Out-Host
  Remove-Item -LiteralPath $directory -Recurse -Force
}
