$ErrorActionPreference = 'Stop'

$archive = Join-Path $env:RUNNER_TEMP 'electron-v45.2.1-win32-x64.zip'
$destination = Join-Path $env:RUNNER_TEMP 'rank-benchmark-electron'
$expected = '7c342aee45d5b4ccafe5dfe9037028796b082735a576e21e2b4e2d8422ebb727'
Invoke-WebRequest 'https://github.com/electron/electron/releases/download/v45.2.1/electron-v45.2.1-win32-x64.zip' -OutFile $archive
if ((Get-FileHash $archive -Algorithm SHA256).Hash -ne $expected) {
  throw 'Unexpected Electron archive digest'
}
Expand-Archive -LiteralPath $archive -DestinationPath $destination
Add-Content -Path $env:GITHUB_ENV -Value "SOLOQ_RANK_ELECTRON_EXE=$(Join-Path $destination 'electron.exe')"
