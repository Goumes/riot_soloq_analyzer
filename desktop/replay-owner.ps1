# Private pipes only. Zero checks both processes, other ports identify a TLS peer.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
. (Join-Path $PSScriptRoot 'replay-instance.ps1')

try {
    if (![Console]::IsOutputRedirected -or ![Console]::IsInputRedirected) { exit 1 }
    $user = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
    if ($user.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { exit 1 }
    $games = @(Get-Process -Name 'League of Legends')
    if ($games.Count -ne 1) { throw 'process' }
    $game = $games[0]
    $started = $game.StartTime
    $client = Get-Process -Id ([int]$env:SOLOQ_CLIENT_PID)
    if ($started -isnot [datetime] -or (Get-LaunchStatus $game $started) -ne 'linkedTls') { throw 'process' }
    Invoke-ReplayOwner $client $game $started
} catch {
    [Console]::WriteLine('!process')
    exit 1
}
