# Passive Windows experiment. No socket, file output, elevation or process control.
$ErrorActionPreference = 'Stop'
$WarningPreference = 'SilentlyContinue'
$ProgressPreference = 'SilentlyContinue'

function Get-CycleGame {
    try {
        $games = @(Get-Process -Name 'League of Legends' -ErrorAction Stop)
    } catch {
        if ($_.FullyQualifiedErrorId -like 'NoProcessFoundForGivenName*') { return 'Ausente' }
        return 'Desconocido'
    }
    if (!$games.Count) { return 'Ausente' }
    if ($games.Count -ne 1) { return 'Varios' }
    return Get-CycleIdentity $games[0]
}

function Get-CycleIdentity($Process) {
    try {
        $started = $Process.StartTime
        if ($Process.Id -gt 0 -and $started -is [datetime] -and $Process.HasExited -eq $false) {
            return '{0}-{1}' -f $Process.Id,$started.ToFileTimeUtc()
        }
    } catch {}
    return 'Desconocido'
}

function Get-CycleListener {
    try {
        $rows = @(Get-NetTCPConnection -LocalAddress '127.0.0.1' -LocalPort 2999 -State Listen -ErrorAction Stop)
    } catch {
        if ($_.FullyQualifiedErrorId -like 'CmdletizationQuery_NotFound*') { return 'SinFilas' }
        return 'ConsultaFallida'
    }
    if (!$rows.Count) { return 'SinFilas' }
    if ($rows.Count -ne 1) { return 'VariasFilas' }
    $ownerId = $rows[0].OwningProcess
    if (!($ownerId -gt 0)) { return 'SinPropietario' }
    try {
        $owner = Get-Process -Id $ownerId -ErrorAction Stop
        $key = Get-CycleIdentity $owner
        if ($key -eq 'Desconocido') { return 'ProcesoDesconocido' }
        # A name is a hint, never a proof of identity.
        $kind = switch ($owner.ProcessName) {
            'League of Legends' { 'NombreJuego' }
            'LeagueClient' { 'NombreCliente' }
            'LeagueClientUx' { 'NombreInterfaz' }
            'RiotClientServices' { 'NombreRiot' }
            default { 'OtroNombre' }
        }
        return [pscustomobject]@{ Key = $key; Kind = $kind }
    } catch { return 'ProcesoDesconocido' }
}

function Get-CycleSample {
    $game = Get-CycleGame
    $first = Get-CycleListener
    Start-Sleep -Milliseconds 500
    $second = Get-CycleListener
    $end = Get-CycleGame
    $sample = [pscustomobject]@{ Game = $game; Listener = 'Inestable'; Key = $null }
    if ($game -ne $end) { $sample.Game = 'Inestable' }
    elseif ($game -match '^[0-9]+-[0-9]+$') { $sample.Game = 'Unico' }
    if ($first -is [string] -and $second -is [string]) {
        if ($first -eq $second) { $sample.Listener = $first }
    } elseif ($first.Key -and $first.Key -eq $second.Key -and $first.Kind -eq $second.Kind) {
        $sample.Key = $first.Key
        $sample.Listener = $first.Kind
        if ($sample.Game -eq 'Unico' -and $game -eq $sample.Key) { $sample.Listener = 'MismoJuego' }
    }
    return $sample
}

function Compare-CycleOwner($Outside, $During) {
    if (!$Outside.Key -or !$During.Key) { return 'SinComparar' }
    if ($Outside.Key -eq $During.Key) { return 'MismaInstancia' }
    return 'OtraInstancia'
}

function Invoke-ListenerCycle {
    $user = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
    if ($user.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { return 'Elevado' }
    Write-Host 'Con League abierto y el juego cerrado, pulsa Intro.'
    [void](Read-Host)
    $before = Get-CycleSample
    Write-Host 'Abre una repeticion descargada desde SoloQ. Con el mapa visible, pulsa Intro.'
    [void](Read-Host)
    $during = Get-CycleSample
    Write-Host 'Cierra la repeticion, termina la revision y deja el cliente abierto. Pulsa Intro.'
    [void](Read-Host)
    $after = Get-CycleSample
    Format-CycleReport $before $during $after
}

function Format-CycleReport($Before, $During, $After) {
    [pscustomobject]@{
        JuegoAntes = $Before.Game
        EscuchaAntes = $Before.Listener
        JuegoDurante = $During.Game
        EscuchaDurante = $During.Listener
        JuegoDespues = $After.Game
        EscuchaDespues = $After.Listener
        AntesVsDurante = Compare-CycleOwner $Before $During
        DespuesVsDurante = Compare-CycleOwner $After $During
    }
}

if ($MyInvocation.InvocationName -ne '.') {
    try { Invoke-ListenerCycle } catch { 'SinResultado' }
}
