# Windows candidate only. No HTTP, system trust changes or application data.
param([switch]$Linked)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
function Initialize-ReplayTls {
    # Public DER from https://static.developer.riotgames.com/docs/lol/riotgames.pem
    $der = [Convert]::FromBase64String('MIIEIDCCAwgCCQDJC+QAdVx4UDANBgkqhkiG9w0BAQUFADCB0TELMAkGA1UEBhMCVVMxEzARBgNVBAgTCkNhbGlmb3JuaWExFTATBgNVBAcTDFNhbnRhIE1vbmljYTETMBEGA1UEChMKUmlvdCBHYW1lczEdMBsGA1UECxMUTG9MIEdhbWUgRW5naW5lZXJpbmcxMzAxBgNVBAMTKkxvTCBHYW1lIEVuZ2luZWVyaW5nIENlcnRpZmljYXRlIEF1dGhvcml0eTEtMCsGCSqGSIb3DQEJARYeZ2FtZXRlY2hub2xvZ2llc0ByaW90Z2FtZXMuY29tMB4XDTEzMTIwNDAwNDgzOVoXDTQzMTEyNzAwNDgzOVowgdExCzAJBgNVBAYTAlVTMRMwEQYDVQQIEwpDYWxpZm9ybmlhMRUwEwYDVQQHEwxTYW50YSBNb25pY2ExEzARBgNVBAoTClJpb3QgR2FtZXMxHTAbBgNVBAsTFExvTCBHYW1lIEVuZ2luZWVyaW5nMTMwMQYDVQQDEypMb0wgR2FtZSBFbmdpbmVlcmluZyBDZXJ0aWZpY2F0ZSBBdXRob3JpdHkxLTArBgkqhkiG9w0BCQEWHmdhbWV0ZWNobm9sb2dpZXNAcmlvdGdhbWVzLmNvbTCCASIwDQYJKoZIhvcNAQEBBQADggEPADCCAQoCggEBAKoJemF/6PNG3GRJGbjzImTdOo1OJRDI7noRwJgDqkaJFkwv0X8aPUGbZSUzUO23cQcCgpYj21ygzKu5dtCN2EcQVVpNtyPuM2V4eEGr1woodzALtufL3Nlyh6g5jKKuDIfeUBHvJNyQf2h3Uha16lnrXmz9o9wsX/jf+jUAljBJqsMeACOpXfuZy+YKUCxSPOZaYTLCy+0GQfiT431pJHBQlrXAUwzOmaJPQ7M6mLfsnpHibSkxUfMfHROaYCZ/sbWKl3lrZA9DbwaKKfS1Iw0ucAeDudyuqb4JntGU/W0aboKA0c3YB02mxAM4oDnqseuKV/CX8SQAiaXnYotuNXMCAwEAATANBgkqhkiG9w0BAQUFAAOCAQEAf3KPmddqEqqC8iLslcd0euC4F5+USp9YsrZ3WuOzHqVxTtX3hR1scdlDXNvrsebQZUqwGdZGMS16ln3kWObw7BbhU89tDNCN7Lt/IjT4MGRYRE+TmRc5EeIXxHkQ78bQqbmAI3GsW+7kJsoOq3DdeE+M+BUJrhWorsAQCgUyZO166SAtKXKLIcxa+ddC49NvMQPJyzm3V+2b1roPSvD2WV8gRYUnGmy/N0+u6ANq5EsbhZ548zZc+BI4upsWChTLyxt2RxR7+uGlS1+5EcGfKZ+g024k/J32XP4hdho7WYAS2xMiV83CfLR/MNi8oSMaVQTdKD8cpgiWJk3LXWehWA==')
    $sha = [Security.Cryptography.SHA256]::Create()
    try { $hash = [BitConverter]::ToString($sha.ComputeHash($der)).Replace('-','') }
    finally { $sha.Dispose() }
    if ($hash -ne 'CA8C9D325B4CDC464C6C94A585C85E91EC23D40BA5BF3AE2822B951A4A504EA3') { throw 'root' }
    Add-Type -TypeDefinition @'
using System;
using System.Net.Security;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;

public static class SoloQReplayTlsV1 {
    public static SslStream Connect(TcpClient tcp, byte[] der) {
        using (var root = new X509Certificate2(der)) {
            var ssl = new SslStream(tcp.GetStream(), true,
            delegate(object sender, X509Certificate cert, X509Chain chain, SslPolicyErrors errors) {
                if (cert == null) return false;
                if ((errors & SslPolicyErrors.RemoteCertificateNameMismatch) != 0) {
                    return false;
                }
                if ((errors & ~SslPolicyErrors.RemoteCertificateChainErrors) != 0) return false;
                using (var leaf = new X509Certificate2(cert))
                using (var path = new X509Chain()) {
                    path.ChainPolicy.ExtraStore.Add(root);
                    path.ChainPolicy.ApplicationPolicy.Add(new Oid("1.3.6.1.5.5.7.3.1"));
                    path.ChainPolicy.VerificationFlags = X509VerificationFlags.AllowUnknownCertificateAuthority;
                    path.ChainPolicy.RevocationMode = X509RevocationMode.NoCheck;
                    if (!path.Build(leaf)) return false;
                    foreach (var status in path.ChainStatus)
                        if (status.Status != X509ChainStatusFlags.UntrustedRoot) return false;
                    var links = path.ChainElements;
                    return links.Count > 1 && links[links.Count-1].Certificate.GetRawCertDataString()
                        == root.GetRawCertDataString();
                }
            });
            ssl.ReadTimeout = 4000;
            ssl.WriteTimeout = 4000;
            try { ssl.AuthenticateAsClient("127.0.0.1"); return ssl; }
            catch { ssl.Dispose(); throw; }
        }
    }
}
'@
    return ,$der
}

function Test-Owner($Tcp, $Game, $Started) {
    $port = $Tcp.Client.LocalEndPoint.Port
    $pairs = @(Get-NetTCPConnection -LocalAddress '127.0.0.1' -LocalPort 2999 -RemoteAddress '127.0.0.1' -RemotePort $port -State Established)
    $Game.Refresh()
    return ($pairs.Count -eq 1 -and $pairs[0].OwningProcess -eq $Game.Id -and
        $Game.HasExited -eq $false -and $Game.StartTime -eq $Started)
}

function Get-ReplayGames {
    try {
        Get-Process -Name 'League of Legends' -ErrorAction Stop
    } catch {
        if ($_.FullyQualifiedErrorId -notlike 'NoProcessFoundForGivenName*') { throw }
    }
}

function Get-ReplayListeners($Address) {
    try {
        Get-NetTCPConnection -LocalAddress $Address -LocalPort 2999 -State Listen -ErrorAction Stop
    } catch {
        if ($_.FullyQualifiedErrorId -notlike 'CmdletizationQuery_NotFound*') { throw }
    }
}

# The absence of a filtered row is not a guarantee that the port can be bound.
function Get-ListenerStatus($Game, $Started) {
    try { $rows = @(Get-ReplayListeners '127.0.0.1') }
    catch { return 'listenerUnknown' }
    if (!$Game) {
        if (@(Get-ReplayGames).Count) { return 'process' }
        if (!$rows.Count) { return 'noListener' }
        if ($rows.Count -eq 1 -and $rows[0].OwningProcess -gt 0) { return 'listenerPresent' }
        return 'listenerUnknown'
    }
    $result = 'matches'
    if (!$rows.Count) { $result = 'gameNoListener' }
    elseif ($rows.Count -ne 1 -or !($rows[0].OwningProcess -gt 0)) { return 'listenerUnknown' }
    elseif ($rows[0].OwningProcess -ne $Game.Id) {
        $result = 'otherListener'
        # Evidence only. Never connect to a different address.
        try {
            $v6 = @(Get-ReplayListeners '::1')
            if ($v6.Count -eq 1 -and $v6[0].OwningProcess -eq $Game.Id) { $result = 'gameOnIpv6' }
        } catch { $result = 'otherListener' }
    }
    $current = @(Get-ReplayGames)
    if ($current.Count -ne 1 -or $current[0].Id -ne $Game.Id -or
        $current[0].StartTime -ne $Started -or $current[0].HasExited -ne $false) { return 'process' }
    return $result
}

function Test-ReplayElevated {
    $user = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
    return $user.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

function Start-ReplayTcp($Tcp) {
    return $Tcp.ConnectAsync([Net.IPAddress]::Loopback, 2999).Wait(3000)
}

function Test-ReplayConnection {
    $stage = 'unavailable'
    $tcp = $null
    $ssl = $null
    try {
        if (Test-ReplayElevated) { return 'elevated' }
        $stage = 'process'
        $games = @(Get-ReplayGames)
        if (!$games.Count -and !$Linked) { return Get-ListenerStatus $null $null }
        if ($games.Count -ne 1) { return $stage }
        $game = $games[0]
        $started = $game.StartTime
        if ($started -isnot [datetime] -or $game.HasExited -ne $false) { return $stage }
        $result = 'tls'
        if ($Linked) {
            $stage = 'launchProcess'
            . (Join-Path $PSScriptRoot 'replay-instance.ps1')
            $result = Get-LaunchStatus $game $started
            if ($result -in 'launchProcess','imageMismatch') { return $result }
        }
        $stage = 'process'
        $listener = Get-ListenerStatus $game $started
        if ($listener -ne 'matches') { return $listener }
        $stage = 'unavailable'
        $der = Initialize-ReplayTls
        # Compiling the TLS callback can take time. Discard the first sample.
        $stage = 'process'
        $listener = Get-ListenerStatus $game $started
        if ($listener -ne 'matches') { return $listener }
        $stage = 'connection'
        $tcp = [Net.Sockets.TcpClient]::new()
        if (!(Start-ReplayTcp $tcp)) { return $stage }
        $stage = 'owner'
        if (!(Test-Owner $tcp $game $started)) { return $stage }
        $stage = 'certificate'
        $ssl = [SoloQReplayTlsV1]::Connect($tcp, $der)
        $stage = 'owner'
        if (!(Test-Owner $tcp $game $started)) { return $stage }
        return $result
    } catch { return $stage }
    finally {
        if ($ssl) { $ssl.Dispose() }
        if ($tcp) { $tcp.Dispose() }
    }
}

if ($MyInvocation.InvocationName -ne '.') { Test-ReplayConnection }
