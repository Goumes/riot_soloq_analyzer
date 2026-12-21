# Read-only preflight. Does not connect to Riot, the game or the local API.
[CmdletBinding()]
param([string]$GameConfig = 'C:\Riot Games\League of Legends\Config\game.cfg')

$ErrorActionPreference = 'Stop'
if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) {
    throw 'Esta comprobacion requiere Windows.'
}
$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principal = [Security.Principal.WindowsPrincipal]::new($identity)
if ($principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw 'Abre PowerShell sin elevar los permisos.'
}
$setting = 'desconocido'
try {
    if ($GameConfig -notmatch '^[A-Za-z]:\\' -or
        [IO.Path]::GetFileName($GameConfig) -ine 'game.cfg' -or
        [IO.DriveInfo]::new($GameConfig.Substring(0, 3)).DriveType -ne 'Fixed') {
        throw 'Configuracion no local.'
    }
    $general = $false
    $values = @()
    foreach ($line in (Get-Content -LiteralPath $GameConfig)) {
        if ($line -match '^\s*\[') {
            $general = $line -match '^\s*\[General\]\s*$'
        } elseif ($general -and $line -match '^\s*EnableReplayApi\s*=\s*(.*?)\s*$') {
            $values += $Matches[1]
        }
    }
    if ($values.Count -eq 0) { $setting = 'ausente' }
    if ($values.Count -eq 1 -and $values[0] -in @('0', '1')) { $setting = $values[0] }
} catch {
    $setting = 'no legible'
}
$listening = 'desconocido'
try {
    $listeners = [Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners()
    $listening = @($listeners | Where-Object { $_.Port -eq 2999 -and $_.Address.Equals([Net.IPAddress]::Loopback) }).Count -gt 0
} catch {
    $listening = 'desconocido'
}
[PSCustomObject]@{
    EnableReplayApi = $setting
    EscuchaLocal2999 = $listening
    SesionVerificada = $false
    Control = 'desactivado'
}
