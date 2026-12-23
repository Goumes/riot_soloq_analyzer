# Synthetic loopback only. Compile the exact callback without running the Windows probe.
$ErrorActionPreference = 'Stop'
$source = Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot '../../desktop/check-replay-connection.ps1')
[void][scriptblock]::Create($source)
Add-Type -TypeDefinition ($source.Split([string[]]@("Add-Type -TypeDefinition @'"), 'None')[1].Split([string[]]@("'@"), 'None')[0])
function New-TestCertificate([string]$Name, $Root) {
    $key = [Security.Cryptography.RSA]::Create(2048)
    $req = [Security.Cryptography.X509Certificates.CertificateRequest]::new(
        "CN=$Name", $key, 'SHA256', [Security.Cryptography.RSASignaturePadding]::Pkcs1)
    $now = [DateTimeOffset]::UtcNow
    if (!$Root) {
        $req.CertificateExtensions.Add([Security.Cryptography.X509Certificates.X509BasicConstraintsExtension]::new($true,$false,0,$true))
        return $req.CreateSelfSigned($now.AddMinutes(-5), $now.AddHours(1))
    }
    $names = [Security.Cryptography.X509Certificates.SubjectAlternativeNameBuilder]::new()
    $names.AddIpAddress([Net.IPAddress]::Parse($Name))
    $req.CertificateExtensions.Add($names.Build())
    $cert = $req.Create($Root, $now.AddMinutes(-1), $now.AddMinutes(10), [Guid]::NewGuid().ToByteArray())
    return [Security.Cryptography.X509Certificates.RSACertificateExtensions]::CopyWithPrivateKey($cert, $key)
}

$root = New-TestCertificate 'SoloQ Synthetic'
$other = New-TestCertificate 'SoloQ Other'
foreach ($case in 'valid','ip','root') {
    $ip = if ($case -eq 'ip') { '127.0.0.2' } else { '127.0.0.1' }
    $ca = if ($case -eq 'root') { $other } else { $root }
    $leaf = New-TestCertificate $ip $ca
    $listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 0)
    $listener.Start()
    $client = [Net.Sockets.TcpClient]::new()
    $client.Connect([Net.IPAddress]::Loopback, $listener.LocalEndpoint.Port)
    $peer = $listener.AcceptTcpClient()
    $listener.Stop()
    $server = [Net.Security.SslStream]::new($peer.GetStream())
    $handshake = $server.AuthenticateAsServerAsync($leaf)
    $ssl = $null
    try { $ssl = [SoloQReplayTlsV1]::Connect($client, $root.RawData) }
    catch { if ($case -eq 'valid') { throw } }
    if (($case -eq 'valid') -ne ($null -ne $ssl)) { throw "TLS: $case" }
    if ($ssl) { $ssl.Dispose() }
    $client.Dispose()
    $server.ReadTimeout = 3000
    try {
        $handshake.GetAwaiter().GetResult() | Out-Null
        $count = $server.Read([byte[]]::new(1),0,1)
    } catch {
        if ($case -eq 'valid') { throw }
        $count = 0
    } finally { $server.Dispose(); $peer.Dispose() }
    if ($count -ne 0) { throw 'Application bytes' }
}
'OK'
