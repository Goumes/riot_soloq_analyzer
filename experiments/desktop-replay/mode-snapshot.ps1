# Internal helper. No command line inspection, game data or outbound connections.
param([switch]$SelfTest, [switch]$PipeTest)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
function Get-Snapshot($client, $since, $game, $start, $peers, $parent, $version) {
    $client.Refresh()
    $game.Refresh()
    if ($peers.Count -ne 1 -or $peers[0].OwningProcess -ne $game.Id -or
        $client.HasExited -ne $false -or $client.StartTime -ne $since -or
        $game.HasExited -ne $false -or $game.StartTime -ne $start) { throw 'unstable' }
    @{
        clientStart = [string]$since.ToFileTimeUtc()
        instance = '{0}-{1}' -f $game.Id,$start.ToFileTimeUtc()
        parent = $parent
        version = $version
    } | ConvertTo-Json -Compress
}

if ($SelfTest -or $PipeTest) {
    $since = [datetime]'2026-01-01T10:00:00Z'
    $start = $since.AddSeconds(10)
    $client = [pscustomobject]@{ HasExited = $false; StartTime = $since }
    $game = [pscustomobject]@{ HasExited = $false; StartTime = $start; Id = 42 }
    foreach ($item in $client, $game) { $item | Add-Member ScriptMethod Refresh {} }
    $listener = [pscustomobject]@{ OwningProcess = 42 }
    $result = Get-Snapshot $client $since $game $start @($listener) 'Cliente' $null | ConvertFrom-Json
    if ($result.instance -ne ('42-' + $start.ToFileTimeUtc()) -or $result.version -ne $null -or
        $result.clientStart -ne [string]$since.ToFileTimeUtc()) { throw 'Unexpected snapshot' }
    foreach ($case in 'absent','multiple','owner','game','client','exit') {
        $peers = @($listener)
        $listener.OwningProcess = 42
        $game.StartTime = $start
        $client.StartTime = $since
        switch ($case) {
            'absent' { $peers = @() }
            'multiple' { $peers = @($listener,$listener) }
            'owner' { $listener.OwningProcess = 7 }
            'game' { $game.StartTime = $start.AddSeconds(1) }
            'client' { $client.StartTime = $since.AddSeconds(1) }
            'exit' { $game.HasExited = $true }
        }
        try {
            $null = Get-Snapshot $client $since $game $start $peers 'Cliente' $null
            throw 'Unexpected acceptance'
        } catch { if ($_.Exception.Message -ne 'unstable') { throw } }
    }
    . (Join-Path $PSScriptRoot '../../desktop/replay-instance.ps1')
    $env:SOLOQ_CLIENT_PID = '9'
    $env:SOLOQ_CLIENT_STARTED = [string]$since.ToFileTimeUtc()
    $env:SOLOQ_SENT = [string]$start.ToFileTimeUtc()
    $env:SOLOQ_OBSERVED_END = [string]$start.AddSeconds(1).ToFileTimeUtc()
    if (!(Test-LaunchWindow $since $start 9) -or
        (Test-LaunchWindow $since $start.AddTicks(-1) 9) -or
        (Test-LaunchWindow $since $start.AddSeconds(1) 9) -or
        (Test-LaunchWindow $since.AddSeconds(1) $start 9) -or
        (Test-LaunchWindow $since $start 8)) { throw 'Launch bounds' }
    $version = [pscustomobject]@{ FileMajorPart=16; FileMinorPart=1; FileBuildPart=7; FilePrivatePart=3 }
    if ((Get-ImageStatus 'file' 'file' $version '16.1.7.3') -ne 'linkedTls' -or
        (Get-ImageStatus 'other' 'file' $version '16.1.7.3') -ne 'imageMismatch' -or
        (Get-ImageStatus $null 'file' $version '16.1.7.3') -ne 'imageUnknown' -or
        (Get-ImageStatus 'file' 'file' $null '16.1.7.3') -ne 'versionFile' -or
        (Get-ImageStatus 'file' 'file' $version '16.1') -ne 'versionFormat' -or
        (Get-ImageStatus 'file' 'file' $version '16.1.7.4') -ne 'versionMismatch') { throw 'Image status' }
    $source = Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot '../../desktop/replay-instance.ps1')
    Add-Type -TypeDefinition ($source.Split([string[]]@("Add-Type -TypeDefinition @'"), 'None')[1].Split([string[]]@("'@"), 'None')[0])
    if ([Environment]::OSVersion.Platform -eq [PlatformID]::Win32NT) {
        $currentPath = [SoloQImagePath]::Read($PID)
        $expectedPath = (Get-Process -Id $PID).Path
        if (!$currentPath -or !$expectedPath -or $currentPath -ne $expectedPath) { throw 'Synthetic process path' }
    }
    & {
        $fake = [pscustomobject]@{ HasExited = $false; StartTime = $start; Id = 42 }
        $fake | Add-Member ScriptMethod Refresh {}
        $client | Add-Member NoteProperty Id 9
        $client | Add-Member NoteProperty ProcessName 'LeagueClient'
        function Get-Process($Name, $Id) {
            if ($Name -eq 'League of Legends') { return $fake }
            if ($Id -eq 9) { return $client }
        }
        function Get-NetTCPConnection($LocalAddress,$LocalPort,$RemoteAddress,$RemotePort,$State) {
            if ($LocalAddress -ne '127.0.0.1' -or $LocalPort -ne 2999) { throw 'address' }
            if ($State -eq 'Listen' -and !$RemotePort) { return $listener }
            if ($State -eq 'Established' -and $RemoteAddress -eq '127.0.0.1' -and $RemotePort -eq 55222) { return $listener }
        }
        if ($PipeTest) {
            if (![Console]::IsOutputRedirected -or ![Console]::IsInputRedirected) { exit 1 }
            Invoke-ReplayOwner $client $fake $start
            return
        }
        foreach ($port in 0,55222) {
            if ((Get-ReplayOwner $port $client $fake $start) -ne ('42-' + $start.ToFileTimeUtc())) { throw 'port' }
        }
        foreach ($case in 'client','peer','owner','game') {
            $client.HasExited = $case -eq 'client'
            $listener.OwningProcess = if ($case -eq 'owner') { 43 } else { 42 }
            $port = if ($case -eq 'peer') { 55223 } else { 55222 }
            $fake.HasExited = $case -eq 'game'
            try {
                $expected = if ($case -eq 'game') { 'process' } elseif ($case -eq 'client') { 'client' } else { 'socket' }
                $null = Get-ReplayOwner $port $client $fake $start
                throw 'unexpected acceptance'
            } catch { if ($_.Exception.Message -ne $expected) { throw } }
        }
    }
    if (!$PipeTest) { 'OK - synthetic process and listener checks' }
    return
}

try {
    if (![Console]::IsOutputRedirected -or !$env:SOLOQ_CLIENT_PID -or !$env:SOLOQ_GAME_DIR) { exit 1 }
    $user = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
    if ($user.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { exit 1 }
    $client = Get-Process -Id ([int]$env:SOLOQ_CLIENT_PID)
    if ($client.ProcessName -ne 'LeagueClient') { exit 1 }
    $games = @(Get-Process -Name 'League of Legends')
    if ($games.Count -ne 1) { exit 1 }
    $game = $games[0]
    $start = $game.StartTime
    $since = $client.StartTime
    if ($start -isnot [datetime] -or $since -isnot [datetime]) { exit 1 }
    $parent = 'Desconocido'
    $version = $null
    try {
        $rows = @(Get-CimInstance -Query ("SELECT ParentProcessId FROM Win32_Process WHERE ProcessId = " + $game.Id))
        if ($rows.Count -eq 1 -and $rows[0].ParentProcessId -gt 0) {
            if ($rows[0].ParentProcessId -ne $client.Id) { $parent = 'Otro' }
            elseif ($since.ToUniversalTime() -lt $start.ToUniversalTime()) { $parent = 'Cliente' }
        }
    } catch { $parent = 'Desconocido' }
    try {
        $exe = [IO.Path]::Combine($env:SOLOQ_GAME_DIR, 'Game', 'League of Legends.exe')
        if ($game.Path -eq $exe -and
            !([IO.File]::GetAttributes([IO.Path]::GetDirectoryName($exe)) -band [IO.FileAttributes]::ReparsePoint) -and
            !([IO.File]::GetAttributes($exe) -band [IO.FileAttributes]::ReparsePoint)) {
            $v = [Diagnostics.FileVersionInfo]::GetVersionInfo($exe)
            if ($v.FileMajorPart -gt 0) {
                $version = "$($v.FileMajorPart).$($v.FileMinorPart).$($v.FileBuildPart).$($v.FilePrivatePart)"
            }
        }
    } catch { $version = $null }
    $peers = @(Get-NetTCPConnection -LocalAddress '127.0.0.1' -LocalPort 2999 -State Listen)
    # Only the parent CLI receives this internal snapshot via a pipe.
    [Console]::Write((Get-Snapshot $client $since $game $start $peers $parent $version))
} catch { exit 1 }
