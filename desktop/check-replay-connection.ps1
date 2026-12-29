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

function Test-ReplayConnection {
    $stage = 'unavailable'
    $tcp = $null
    $ssl = $null
    try {
        $user = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
        if ($user.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { return 'elevated' }
        $stage = 'process'
        $games = @(Get-Process -Name 'League of Legends')
        if ($games.Count -ne 1) { return $stage }
        $game = $games[0]
        $started = $game.StartTime
        if ($started -isnot [datetime] -or $game.HasExited -ne $false) { return $stage }
        $stage = 'unavailable'
        $der = Initialize-ReplayTls
        $result = 'tls'
        if ($Linked) {
            $stage = 'launchProcess'
            . (Join-Path $PSScriptRoot 'replay-instance.ps1')
            $result = Get-LaunchStatus $game $started
            if ($result -in 'launchProcess','imageMismatch') { return $result }
        }
        $stage = 'connection'
        $tcp = [Net.Sockets.TcpClient]::new()
        if (!$tcp.ConnectAsync([Net.IPAddress]::Loopback, 2999).Wait(3000)) { return $stage }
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
