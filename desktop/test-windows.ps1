$ErrorActionPreference = 'Stop'
$directory = Join-Path ([IO.Path]::GetTempPath()) "soloq-native-$([guid]::NewGuid())"
New-Item -ItemType Directory -Path $directory | Out-Null
$stdout = Join-Path $directory 'stdout.log'
$stderr = Join-Path $directory 'stderr.log'
$launcher = $null

try {
  $launcher = Start-Process node -ArgumentList 'desktop/run.mjs', 'preview' `
    -PassThru -RedirectStandardOutput $stdout -RedirectStandardError $stderr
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
        if ($candidate -and $candidate.MainWindowHandle -ne [IntPtr]::Zero) {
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
  if (-not $hostWindow.CloseMainWindow() -or -not $launcher.WaitForExit(15000) -or $launcher.ExitCode -ne 0) {
    throw 'El cierre de la ventana no terminó limpiamente.'
  }
  $connection = [Net.Sockets.TcpClient]::new()
  try {
    $connection.Connect($entry.Host, $entry.Port)
    throw 'El puerto del Worker sigue abierto después del cierre.'
  } catch [Net.Sockets.SocketException] {
    if ($_.Exception.SocketErrorCode -ne [Net.Sockets.SocketError]::ConnectionRefused) { throw }
  } finally {
    $connection.Dispose()
  }
  Write-Host 'Ventana nativa, servicio local y cierre verificados.'
} finally {
  if ($launcher -and -not $launcher.HasExited) {
    taskkill.exe /PID $launcher.Id /T /F | Out-Host
    $null = $launcher.WaitForExit(5000)
  }
  Get-Content -LiteralPath $stdout, $stderr -ErrorAction SilentlyContinue | Out-Host
  Remove-Item -LiteralPath $directory -Recurse -Force
}
