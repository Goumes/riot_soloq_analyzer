# Run in a fresh, non-elevated Windows PowerShell. No application bytes.
$ErrorActionPreference = 'Stop'
$WarningPreference = 'SilentlyContinue'
$ProgressPreference = 'SilentlyContinue'
. (Join-Path $PSScriptRoot '../../desktop/check-replay-connection.ps1')

function Get-OwnerSample($Game, $Started, $Tcp) {
    $query = @{ LocalAddress = '127.0.0.1'; LocalPort = 2999; State = 'Listen' }
    if ($Tcp) {
        try { $port = $Tcp.Client.LocalEndPoint.Port } catch { return 'SinExtremo' }
        if (!$port) { return 'SinExtremo' }
        $query.State = 'Established'
        $query.RemoteAddress = '127.0.0.1'
        $query.RemotePort = $port
    }
    try {
        $rows = @(Get-NetTCPConnection @query -ErrorAction Stop)
    } catch {
        # CDXML reports an empty filtered result as a terminating error.
        if ($_.FullyQualifiedErrorId -like 'CmdletizationQuery_NotFound*') {
            $rows = @()
        } else { return 'ConsultaFallida' }
    }
    try {
        $current = Get-Process -Id $Game.Id -ErrorAction Stop
        if ($current.HasExited -eq $true) { return 'ProcesoTerminado' }
        if ($current.HasExited -ne $false -or $current.StartTime -isnot [datetime]) { return 'ProcesoDesconocido' }
        if ($current.StartTime -ne $Started) { return 'InicioDistinto' }
    } catch {
        if ($_.FullyQualifiedErrorId -like 'NoProcessFoundForGivenId*') { return 'ProcesoTerminado' }
        return 'ProcesoDesconocido'
    }
    # Also exercise the original object used by owner(0) and Test-Owner.
    try {
        $Game.Refresh()
        if ($Game.HasExited -ne $false -or $Game.StartTime -ne $Started) { return 'ReferenciaInestable' }
    } catch { return 'ReferenciaInestable' }
    if (!$rows.Count) { return 'SinFilas' }
    if ($rows.Count -gt 1) { return 'VariasFilas' }
    if (!($rows[0].OwningProcess -gt 0)) { return 'SinPropietario' }
    if ($rows[0].OwningProcess -ne $Game.Id) { return 'OtroPropietario' }
    return 'Coincide'
}

function Open-ProbeTcp($Tcp) {
    return $Tcp.ConnectAsync([Net.IPAddress]::Loopback, 2999).Wait(3000)
}

function Open-ProbeTls($Tcp, $Root) {
    return [SoloQReplayTlsV1]::Connect($Tcp, $Root)
}

function Test-ElevatedSession {
    $user = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
    return $user.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

function Invoke-OwnerReport {
    $report = [pscustomobject]@{
        Proceso = 'Desconocido'; Escucha = 'SinProbar'; TCP = 'SinProbar'
        AntesTLS = 'SinProbar'; TLS = 'SinProbar'; DespuesTLS = 'SinProbar'
    }
    Set-OwnerReport $report
    return $report
}

function Set-OwnerReport($report) {
    $tcp = $ssl = $null
    try {
        if (Test-ElevatedSession) {
            $report.Proceso = 'Elevado'
            return
        }
        try { $games = @(Get-Process -Name 'League of Legends' -ErrorAction Stop) }
        catch {
            if ($_.FullyQualifiedErrorId -like 'NoProcessFoundForGivenName*') { $report.Proceso = 'Ausente' }
            return
        }
        if (!$games.Count) { $report.Proceso = 'Ausente'; return }
        if ($games.Count -ne 1) { $report.Proceso = 'Varios'; return }
        $game = $games[0]
        $started = $game.StartTime
        if ($started -isnot [datetime] -or $game.HasExited -ne $false) { return }
        $report.Proceso = 'Unico'
        $report.Escucha = Get-OwnerSample $game $started
        # An empty filtered listener query need not imply a missing TCP endpoint.
        if ($report.Escucha -notin 'Coincide','SinFilas','ConsultaFallida') { return }
        try { $root = Initialize-ReplayTls }
        catch { $report.TLS = 'PreparacionFallida'; return }
        $report.TCP = 'Fallo'
        $tcp = [Net.Sockets.TcpClient]::new()
        if (!(Open-ProbeTcp $tcp)) { return }
        $report.TCP = 'Conectado'
        $report.AntesTLS = Get-OwnerSample $game $started $tcp
        if ($report.AntesTLS -ne 'Coincide') { return }
        $report.TLS = 'Fallo'
        $ssl = Open-ProbeTls $tcp $root
        $report.TLS = 'Validado'
        $report.DespuesTLS = Get-OwnerSample $game $started $tcp
    } catch {
        # Never forward an exception, identity or endpoint.
    } finally {
        if ($ssl) { $ssl.Dispose() }
        if ($tcp) { $tcp.Dispose() }
    }
}

if ($MyInvocation.InvocationName -ne '.') { Invoke-OwnerReport }
