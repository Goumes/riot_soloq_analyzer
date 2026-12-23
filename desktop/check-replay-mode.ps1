# Offline diagnostic only. Never return log text, paths or game identifiers.
[CmdletBinding()]
param(
    [string]$Install = 'C:\Riot Games\League of Legends',
    [switch]$SelfTest
)
$ErrorActionPreference = 'Stop'

function Measure-LaunchMarkers([string]$Prefix) {
    $commands = @($Prefix -split '\r?\n' | Where-Object {
        $_ -match '(?:^|\|)\s*Command\s*Line\s*:'
    })
    $result = 'Desconocido'
    if ($commands.Count -eq 1) {
        $command = $commands[0]
        $file = $command -match '(?i)\.rofl(?=["\s]|$)'
        $spectate = $command -match '(?i)(?:^|["\s])spectator\s+'
        $connect = $command -match '(?:^|["\s])(?:\d{1,3}\.){3}\d{1,3}\s+\d{1,5}\s+'
        if ($file -and !$spectate -and !$connect) { $result = 'ArchivoRofl' }
        elseif ($spectate -and !$file) { $result = 'Espectador' }
        elseif ($connect -and !$file) { $result = 'Conexion' }
        elseif ($file) { $result = 'Conflicto' }
    }
    [PSCustomObject]@{
        InicioUnico = $commands.Count -eq 1
        Indicio = $result
        MencionRofl = $Prefix -match '\.rofl\b'
        MencionReplay = $Prefix -match '\breplay\b'
        MencionSpectator = $Prefix -match '\bspectator\b'
    }
}

if ($SelfTest) {
    $cases = @{
        '0| ALWAYS| Command Line: "C:\demo file.rofl"' = 'ArchivoRofl'
        'CommandLine: "spectator localhost:80 example"' = 'Espectador'
        'Command Line: "192.0.2.1 5000 example"' = 'Conexion'
        'Command Line: "spectator host file.rofl"' = 'Conflicto'
        'Command Line: 192.0.2.1 5000 file.rofl' = 'Conflicto'
        'cached file.rofl' = 'Desconocido'
        'Command Line: file.rofl.bak' = 'Desconocido'
        "Command Line: file.rofl`nCommand Line: spectator host" = 'Desconocido'
    }
    foreach ($case in $cases.GetEnumerator()) {
        if ((Measure-LaunchMarkers $case.Key).Indicio -ne $case.Value) { throw 'Fallo sintetico' }
    }
    return 'OK'
}

function Assert-LocalItem([string]$Path) {
    if ([IO.File]::GetAttributes($Path) -band [IO.FileAttributes]::ReparsePoint) {
        throw 'Enlace'
    }
}

$stage = "Windows"
try {
    if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) { throw 'Windows' }
    $stage = "Cuenta (usa PowerShell sin elevar permisos)"
    $user = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
    if ($user.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { throw 'Permisos' }
    $stage = "Proceso (cierra el juego)"
    if (Get-Process -Name 'League of Legends' -ErrorAction SilentlyContinue) { throw 'Juego abierto' }
    $stage = "Disco (usa una instalacion local en disco fijo)"
    if ($Install -notmatch '^[A-Za-z]:\\[^:]+$' -or
        [IO.DriveInfo]::new($Install.Substring(0,3)).DriveType -ne 'Fixed') { throw 'Disco' }
    $stage = "Carpeta Logs/GameLogs (comprueba -Install y que no haya enlaces)"
    $root = [IO.Path]::GetFullPath("$Install\Logs\GameLogs")
    $current = [IO.Path]::GetPathRoot($root)
    foreach ($segment in $root.Substring($current.Length).Split('\')) {
        $current = [IO.Path]::Combine($current, $segment)
        Assert-LocalItem $current
    }
    $stage = "Carpetas de sesion (sin fechas reconocibles o sin acceso)"
    $folders = @(Get-ChildItem -LiteralPath $root -Directory |
        Where-Object { $_.Name -match '^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d$' } |
        Sort-Object Name -Descending | Select-Object -First 3)
    if (!$folders.Count) { throw 'Sin registros' }
    $index = 0
    $rows = foreach ($folder in $folders) {
        $index++
        $stage = "Carpeta de sesion $index (enlace o acceso denegado)"
        Assert-LocalItem $folder.FullName
        $path = [IO.Path]::Combine($folder.FullName, $folder.Name + '_r3dlog.txt')
        $stage = "Archivo r3dlog de sesion $index (ausente, enlace o sin acceso)"
        Assert-LocalItem $path
        $stage = "Lectura de sesion $index"
        $stream = [IO.File]::Open($path, 'Open', 'Read', 'Read')
        try {
            $bytes = [byte[]]::new(65536)
            $count = $stream.Read($bytes, 0, $bytes.Length)
            $prefix = [Text.Encoding]::UTF8.GetString($bytes, 0, $count)
            if ($count -lt $stream.Length) {
                $prefix = $prefix.Substring(0, $prefix.LastIndexOf("`n") + 1)
            }
            Measure-LaunchMarkers $prefix | Select-Object @{n='Orden';e={$index}}, *
        } finally { $stream.Dispose() }
    }
    $rows
} catch {
    Write-Output "Sin resultado. Etapa: $stage."
}
