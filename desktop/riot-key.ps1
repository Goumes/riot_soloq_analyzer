param([switch]$Remove)

$ErrorActionPreference = 'Stop'
$local = $env:LOCALAPPDATA
if (-not $local) { $local = [Environment]::GetFolderPath('LocalApplicationData') }
if (-not [IO.Path]::IsPathRooted($local) -or $local -notmatch '^(?:[A-Za-z]:\\|\\\\)') {
  throw 'El directorio de datos de Windows debe ser absoluto.'
}
$directory = Join-Path $local 'SoloQ Lab\candidate'
$destination = Join-Path $directory 'riot-key.dpapi'
if ($Remove) {
  if (Test-Path -LiteralPath $destination) { Remove-Item -LiteralPath $destination }
  Write-Host 'Credencial local de Riot retirada. Vuelve a abrir SoloQ Lab.'
  return
}

$value = Read-Host 'Clave de Riot autorizada para esta instalación' -AsSecureString
$address = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($value)
try {
  if ([Runtime.InteropServices.Marshal]::PtrToStringBSTR($address) -cnotmatch '^RGAPI-[a-zA-Z0-9-]{20,120}$') {
    throw 'La credencial de Riot no tiene el formato esperado.'
  }
  $null = [IO.Directory]::CreateDirectory($directory)
  $temporary = Join-Path $directory ("riot-" + [Guid]::NewGuid().ToString('N') + '.dpapi')
  try {
    [IO.File]::WriteAllText($temporary, (ConvertFrom-SecureString -SecureString $value))
    if ([IO.File]::Exists($destination)) {
      [IO.File]::Replace($temporary, $destination, [NullString]::Value)
    } else {
      [IO.File]::Move($temporary, $destination)
    }
  } finally {
    if (Test-Path -LiteralPath $temporary) { Remove-Item -LiteralPath $temporary }
  }
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($address)
  $value.Dispose()
}
Write-Host 'Credencial de Riot protegida para esta cuenta de Windows. Vuelve a abrir SoloQ Lab.'
