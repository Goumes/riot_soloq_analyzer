# The caller owns the PID and launch window. Never inspect command lines or memory.
function Test-LaunchWindow($Since, $Started, $ParentId) {
    $time = $Started.ToFileTimeUtc()
    return ($Since.ToFileTimeUtc() -eq [long]$env:SOLOQ_CLIENT_STARTED -and
        $Since.ToFileTimeUtc() -lt $time -and $ParentId -eq [long]$env:SOLOQ_CLIENT_PID -and
        $time -ge [long]$env:SOLOQ_SENT -and $time -lt [long]$env:SOLOQ_OBSERVED_END)
}

function Get-ImageStatus($Image, $ExpectedPath, $Version, $Reported) {
    if ($Image -and $Image -ne $ExpectedPath) { return 'imageMismatch' }
    if ($Reported -notmatch '^[0-9]{1,3}(\.[0-9]{1,8}){3}$') { return 'versionFormat' }
    if (!$Version -or $Version.FileMajorPart -le 0) { return 'versionFile' }
    $disk = "$($Version.FileMajorPart).$($Version.FileMinorPart).$($Version.FileBuildPart).$($Version.FilePrivatePart)"
    if ($Reported -ne $disk) { return 'versionMismatch' }
    if (!$Image) { return 'imageUnknown' }
    return 'linkedTls'
}

function Get-LaunchStatus($Game, $Started) {
    $client = Get-Process -Id ([int]$env:SOLOQ_CLIENT_PID)
    if ($client.ProcessName -ne 'LeagueClient' -or $client.HasExited -ne $false) { return 'launchProcess' }
    $rows = @(Get-CimInstance -Query ("SELECT ParentProcessId FROM Win32_Process WHERE ProcessId = " + $Game.Id))
    if ($rows.Count -ne 1 -or !(Test-LaunchWindow $client.StartTime $Started $rows[0].ParentProcessId)) { return 'launchProcess' }

    $image = $null
    try { $image = $Game.Path } catch { $image = $null }
    if (!$image) {
        # Only the standard limited-information access right. Access denied is an unknown.
        try {
            Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
using Microsoft.Win32.SafeHandles;
public static class SoloQImagePath {
    [DllImport("kernel32.dll")]
    static extern SafeProcessHandle OpenProcess(uint rights, bool inherit, int id);
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode)]
    static extern bool QueryFullProcessImageName(SafeProcessHandle process, uint flags, StringBuilder path, ref int length);
    public static string Read(int id) {
        using (var handle = OpenProcess(0x1000, false, id)) {
            int length = 32768;
            var path = new StringBuilder(length);
            return !handle.IsInvalid && QueryFullProcessImageName(handle, 0, path, ref length)
                ? path.ToString() : null;
        }
    }
}
'@
            $image = [SoloQImagePath]::Read($Game.Id)
        } catch { $image = $null }
    }
    $exe = [IO.Path]::Combine($env:SOLOQ_GAME_DIR, 'Game', 'League of Legends.exe')
    $version = $null
    try {
        # The host checked the installation root while resolving its local session.
        foreach ($path in @([IO.Path]::GetDirectoryName($exe), $exe)) {
            if ([IO.File]::GetAttributes($path) -band [IO.FileAttributes]::ReparsePoint) { return 'versionFile' }
        }
        $version = [Diagnostics.FileVersionInfo]::GetVersionInfo($exe)
    } catch { return 'versionFile' }
    return Get-ImageStatus $image $exe $version $env:SOLOQ_EXPECTED_VERSION
}

function Get-ReplayOwner($Port, $Client, $Game, $Started) {
    $games = @(Get-Process -Name 'League of Legends')
    if ($games.Count -ne 1 -or $games[0].Id -ne $Game.Id -or $games[0].StartTime -ne $Started) { throw 'instance' }
    if ($Port -eq 0) {
        $peers = @(Get-NetTCPConnection -LocalAddress '127.0.0.1' -LocalPort 2999 -State Listen)
    } else {
        $peers = @(Get-NetTCPConnection -LocalAddress '127.0.0.1' -LocalPort 2999 -RemoteAddress '127.0.0.1' -RemotePort $Port -State Established)
    }
    $Game.Refresh()
    $Client.Refresh()
    if ($peers.Count -ne 1 -or $peers[0].OwningProcess -ne $Game.Id -or
        $Game.HasExited -ne $false -or $Game.StartTime -ne $Started -or
        $Client.HasExited -ne $false -or $Client.StartTime.ToFileTimeUtc() -ne [long]$env:SOLOQ_CLIENT_STARTED) { throw 'owner' }
    return '{0}-{1}' -f $Game.Id,$Started.ToFileTimeUtc()
}
