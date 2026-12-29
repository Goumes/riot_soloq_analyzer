. (Join-Path $PSScriptRoot 'owner-report.ps1')
if ((Initialize-ReplayTls) -isnot [byte[]]) { throw 'Root' }

function Initialize-ReplayTls { return ,([byte[]]@(1)) }
function Test-ElevatedSession { return $case -eq 'admin' }
function Get-Process($Name, $Id) {
    if ($Id) {
        if ($Id -ne 42) { throw 'id' }
        return $fake.PSObject.Copy()
    }
    return $fake
}
function Open-ProbeTcp($Tcp) {
    $Tcp.Client.Bind([Net.IPEndPoint]::new([Net.IPAddress]::Loopback, 0))
    $script:expected = $Tcp.Client.LocalEndPoint.Port
    return $case -ne 'tcp'
}
function Open-ProbeTls($Tcp, $Root) {
    $script:tlsCalls++
    if ($case -eq 'certificate') { throw 'private' }
    return [IO.MemoryStream]::new()
}
function Get-NetTCPConnection {
    [CmdletBinding()]
    param($LocalAddress,$LocalPort,$State,$RemoteAddress,$RemotePort)
    if ($LocalAddress -ne '127.0.0.1' -or $LocalPort -ne 2999) { throw 'endpoint' }
    $row = [pscustomobject]@{ OwningProcess = 42 }
    if ($State -eq 'Listen' -and !$RemotePort -and !$RemoteAddress) {
        switch ($case) {
            'empty' { return }
            'filtered' { Write-Error -ErrorId CmdletizationQuery_NotFound -Message 'private' }
            'error' { throw 'private' }
            'multiple' { return $row,$row }
            'unknown' { $row.OwningProcess = 0 }
            'exit' { $fake.HasExited = $true }
        }
    } elseif ($State -eq 'Established' -and $RemoteAddress -eq '127.0.0.1' -and $RemotePort -eq $expected) {
        if ($case -eq 'before') { $row.OwningProcess = 43 }
        if ($case -eq 'after' -and $tlsCalls) { $fake.StartTime = $fake.StartTime.AddSeconds(1) }
    } else { throw 'tuple' }
    return $row
}

$cases = @{
    admin = 'Elevado SinProbar SinProbar SinProbar SinProbar SinProbar'
    ok = 'Unico Coincide Conectado Coincide Validado Coincide'
    empty = 'Unico SinFilas Conectado Coincide Validado Coincide'
    filtered = 'Unico SinFilas Conectado Coincide Validado Coincide'
    error = 'Unico ConsultaFallida Conectado Coincide Validado Coincide'
    multiple = 'Unico VariasFilas SinProbar SinProbar SinProbar SinProbar'
    unknown = 'Unico SinPropietario SinProbar SinProbar SinProbar SinProbar'
    stale = 'Unico ReferenciaInestable SinProbar SinProbar SinProbar SinProbar'
    exit = 'Unico ProcesoTerminado SinProbar SinProbar SinProbar SinProbar'
    tcp = 'Unico Coincide Fallo SinProbar SinProbar SinProbar'
    before = 'Unico Coincide Conectado OtroPropietario SinProbar SinProbar'
    certificate = 'Unico Coincide Conectado Coincide Fallo SinProbar'
    after = 'Unico Coincide Conectado Coincide Validado InicioDistinto'
}
foreach ($case in $cases.Keys) {
    $fake = [pscustomobject]@{ Id = 42; StartTime = [datetime]::UtcNow; HasExited = $false }
    $fake | Add-Member ScriptMethod Refresh { if ($case -eq 'stale') { throw 'private' } }
    $script:tlsCalls = 0
    $result = @(Invoke-OwnerReport)
    if ($result.Count -ne 1 -or ($result[0].PSObject.Properties.Value -join ' ') -ne $cases[$case]) {
        $result | ConvertTo-Json; throw "$case $($result.Count)"
    }
    if ($tlsCalls -ne [int]($result[0].AntesTLS -eq 'Coincide')) { throw 'Unexpected handshake' }
}
'OK'
