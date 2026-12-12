$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') {
  throw 'La automatización requiere un runner hospedado y desechable.'
}
$root = Join-Path ([IO.Path]::GetTempPath()) ("soloq-riot-dpapi-" + [Guid]::NewGuid().ToString('N'))
$previous = $env:LOCALAPPDATA
$env:LOCALAPPDATA = $root

function Read-Host($Prompt, [switch]$AsSecureString) {
  if (-not $AsSecureString) { throw 'La entrada de la clave debe estar enmascarada.' }
  ConvertTo-SecureString $env:SOLOQ_RIOT_TEST_KEY -AsPlainText -Force
}

try {
  $env:SOLOQ_RIOT_TEST_KEY = 'RGAPI-' + ('a' * 24)
  ./desktop/riot-key.ps1
  $stored = Join-Path $root 'SoloQ Lab\candidate\riot-key.dpapi'
  if ((Get-Content -LiteralPath $stored -Raw).Contains($env:SOLOQ_RIOT_TEST_KEY)) {
    throw 'La credencial de prueba ha quedado en claro.'
  }
  node experiments/desktop-riot/verify-dpapi.mjs
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  $env:SOLOQ_RIOT_TEST_KEY = 'RGAPI-' + ('b' * 24)
  ./desktop/riot-key.ps1
  node experiments/desktop-riot/verify-dpapi.mjs
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  ./desktop/riot-key.ps1 -Remove
  Remove-Item Env:SOLOQ_RIOT_TEST_KEY
  node experiments/desktop-riot/verify-dpapi.mjs
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  Write-Host 'DPAPI comprobado al configurar, rotar y retirar una credencial sintética.'
} finally {
  $env:LOCALAPPDATA = $previous
  Remove-Item Env:SOLOQ_RIOT_TEST_KEY -ErrorAction SilentlyContinue
  if (Test-Path -LiteralPath $root) { Remove-Item -LiteralPath $root -Force -Recurse }
}
