. (Join-Path $PSScriptRoot 'listener-cycle.ps1')
function Start-Sleep {}
function New-SampleProcess($Number,$Name,$Seconds) {
    return [pscustomobject]@{
        Id = $Number; ProcessName = $Name; HasExited = $false
        StartTime = ([datetime]'2026-01-01').AddSeconds($Seconds)
    }
}
function Get-Process {
    [CmdletBinding()]
    param($Id,$Name)
    if ($Name) {
        if ($Name -ne 'League of Legends') { throw 'query' }
        $script:games++
        switch ($case) {
            'none' { Write-Error -ErrorId NoProcessFoundForGivenName -Message 'private' }
            'two' { return $fakeGame,$fakeGame }
            'restart' { if ($games -gt 1) { return New-SampleProcess 41 $Name 2 } }
        }
        return $fakeGame
    }
    if ($case -eq 'denied') { throw 'private' }
    if ($Id -eq 41) { return $fakeGame }
    if ($Id -ne 85) { throw 'query' }
    if ($case -eq 'reuse' -and $rowsRead -gt 1) { return New-SampleProcess 85 'private' 2 }
    if ($case -eq 'client') { return New-SampleProcess 85 'LeagueClient' 0 }
    if ($case -eq 'replacement') { return New-SampleProcess 85 'private' 1 }
    return New-SampleProcess 85 'private' 0
}
function Get-NetTCPConnection {
    [CmdletBinding()]
    param($LocalAddress,$LocalPort,$State)
    if ($LocalAddress -ne '127.0.0.1' -or $LocalPort -ne 2999 -or $State -ne 'Listen') { throw 'query' }
    $script:rowsRead++
    $row = [pscustomobject]@{ OwningProcess = 85 }
    switch ($case) {
        'empty' { Write-Error -ErrorId CmdletizationQuery_NotFound -Message 'private' }
        'error' { throw 'private' }
        'absent' { return }
        'multiple' { return $row,$row }
        'zero' { $row.OwningProcess = 0 }
        'game' { $row.OwningProcess = 41 }
        'restart' { $row.OwningProcess = 41 }
        'gone' { if ($rowsRead -gt 1) { return } }
    }
    return $row
}

$fakeGame = New-SampleProcess 41 'League of Legends' 0
$cases = @{
    none = 'Ausente OtroNombre'
    two = 'Varios OtroNombre'
    empty = 'Unico SinFilas'
    absent = 'Unico SinFilas'
    error = 'Unico ConsultaFallida'
    zero = 'Unico SinPropietario'
    denied = 'Unico ProcesoDesconocido'
    game = 'Unico MismoJuego'
    restart = 'Inestable NombreJuego'
    client = 'Unico NombreCliente'
    foreign = 'Unico OtroNombre'
    replacement = 'Unico OtroNombre'
    gone = 'Unico Inestable'
    reuse = 'Unico Inestable'
    multiple = 'Unico VariasFilas'
}
$samples = @{}
foreach ($case in $cases.Keys) {
    $script:games = $script:rowsRead = 0
    $sample = Get-CycleSample
    if ("$($sample.Game) $($sample.Listener)" -ne $cases[$case]) { throw "$case $sample" }
    $samples[$case] = $sample
}
$result = Format-CycleReport $samples.none $samples.foreign $samples.replacement
if (($result.PSObject.Properties.Value -join ' ') -ne 'Ausente OtroNombre Unico OtroNombre Unico OtroNombre MismaInstancia OtraInstancia') { throw 'cycle' }
foreach ($sample in $samples.Values) {
    $report = Format-CycleReport $sample $sample $samples.absent
    if ($report.DespuesVsDurante -ne 'SinComparar' -or ($report | ConvertTo-Json) -match 'private|[0-9]') { throw 'leak' }
}
'OK'
