# Private pipes only. Zero checks the listener, other ports identify a TLS peer.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
. (Join-Path $PSScriptRoot 'replay-instance.ps1')

try {
    if (![Console]::IsOutputRedirected -or ![Console]::IsInputRedirected) { exit 1 }
    $user = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
    if ($user.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { exit 1 }
    $games = @(Get-Process -Name 'League of Legends')
    if ($games.Count -ne 1) { exit 1 }
    $game = $games[0]
    $started = $game.StartTime
    $client = Get-Process -Id ([int]$env:SOLOQ_CLIENT_PID)
    if ($started -isnot [datetime] -or (Get-LaunchStatus $game $started) -ne 'linkedTls') { exit 1 }
    while ($null -ne ($line = [Console]::ReadLine())) {
        if ($line -notmatch '^(0|[1-9][0-9]{0,4})$' -or [int]$line -gt 65535) { exit 1 }
        $owner = Get-ReplayOwner ([int]$line) $client $game $started
        [Console]::WriteLine(('{0}:{1}' -f $line,$owner))
    }
} catch { exit 1 }
