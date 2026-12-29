# Synthetic Windows tables only. No network access, even for the matching case.
. (Join-Path $PSScriptRoot '../../desktop/check-replay-connection.ps1')

function Test-ReplayElevated { return $case -eq 'admin' }
function Initialize-ReplayTls {
    $script:reachedTls++
    return ,([byte[]]@(1))
}
function Start-ReplayTcp($Tcp) {
    $script:connectCalls++
    return $false
}
function Get-Process {
    [CmdletBinding()]
    param($Name)
    $script:gameReads++
    if ($Name -ne 'League of Legends') { throw 'unexpected query' }
    $fake = [pscustomobject]@{ Id = 42; StartTime = [datetime]'2026-01-01'; HasExited = $false }
    if ($case -eq 'gameDenied') { throw 'private' }
    if ($case -eq 'manyGames') { return $fake,$fake }
    if ($case -eq 'starting' -and $gameReads -eq 1) { return }
    if ($case -like 'closed*') {
        Write-Error -ErrorId NoProcessFoundForGivenName -Message 'private'
        return
    }
    if ($gameReads -gt 1) {
        if ($case -in 'exited','noRowsExited') { return }
        if ($case -eq 'reuse') { $fake.StartTime = $fake.StartTime.AddSeconds(1) }
        if ($case -eq 'changed') { $fake.Id++ }
    }
    return $fake
}

function Get-NetTCPConnection {
    [CmdletBinding()]
    param($LocalAddress,$LocalPort,$State)
    $script:addresses += $LocalAddress
    if ($State -ne 'Listen' -or $LocalPort -ne 2999) { throw 'unexpected query' }
    $gameRow = [pscustomobject]@{ OwningProcess = [uint32]42 }
    $other = [pscustomobject]@{ OwningProcess = [uint32]77 }
    if ($LocalAddress -eq '::1') {
        switch ($case) {
            'ipv6' { return $gameRow }
            'ipv6Many' { return $gameRow,$other }
            'ipv6Denied' { throw 'private' }
            'other' { return $other }
            default { return }
        }
    }
    switch ($case) {
        'closedEmpty' { return }
        'closedNotFound' { Write-Error -ErrorId CmdletizationQuery_NotFound -Message 'private' }
        'closedError' { throw 'private' }
        'closedMultiple' { return $other,$other }
        'closedUnknown' { return [pscustomobject]@{ OwningProcess = 0 } }
        'noRows' { return }
        'noRowsExited' { return }
        'noRowsFiltered' { Write-Error -ErrorId CmdletizationQuery_NotFound -Message 'private' }
        'lostWhilePreparing' {
            if ($reachedTls) { return }
            return $gameRow
        }
        'error' { throw 'private' }
        'multiple' { return $gameRow,$other }
        'unknown' { return [pscustomobject]@{ OwningProcess = $null } }
        'reuse' { return $gameRow }
        'changed' { return $gameRow }
        'exited' { return $gameRow }
        'changedWhilePreparing' {
            if ($reachedTls) { return $other }
            return $gameRow
        }
        'match' { return $gameRow }
        default { return $other }
    }
}

$cases = @{
    admin = 'elevated'
    gameDenied = 'process'
    manyGames = 'process'
    closedLinked = 'process'
    closedEmpty = 'noListener'
    closedNotFound = 'noListener'
    closedBusy = 'listenerPresent'
    closedError = 'listenerUnknown'
    closedMultiple = 'listenerUnknown'
    closedUnknown = 'listenerUnknown'
    starting = 'process'
    noRows = 'gameNoListener'
    noRowsFiltered = 'gameNoListener'
    noRowsExited = 'process'
    lostWhilePreparing = 'gameNoListener'
    error = 'listenerUnknown'
    multiple = 'listenerUnknown'
    unknown = 'listenerUnknown'
    reuse = 'process'
    changed = 'process'
    exited = 'process'
    other = 'otherListener'
    ipv6 = 'gameOnIpv6'
    ipv6Many = 'otherListener'
    ipv6Denied = 'otherListener'
    changedWhilePreparing = 'otherListener'
    match = 'connection'
}
foreach ($case in $cases.Keys) {
    $Linked = $case -eq 'closedLinked'
    $script:connectCalls = $script:reachedTls = $script:gameReads = 0
    $script:addresses = @()
    $output = @(Test-ReplayConnection)
    if ($output.Count -ne 1 -or $output[0] -cne $cases[$case]) { throw "status $case" }
    if ($reachedTls -ne [int]($case -in 'match','changedWhilePreparing','lostWhilePreparing')) { throw "TLS $case" }
    if ($connectCalls -ne [int]($case -eq 'match')) { throw "TCP $case" }
    $expected = if ($case -in 'admin','gameDenied','manyGames','closedLinked') { '' }
        elseif ($case -in 'match','lostWhilePreparing') { '127.0.0.1 127.0.0.1' }
        elseif ($case -eq 'changedWhilePreparing') { '127.0.0.1 127.0.0.1 ::1' }
        elseif ($case -eq 'other' -or $case -like 'ipv6*') { '127.0.0.1 ::1' }
        else { '127.0.0.1' }
    if (($addresses -join ' ') -ne $expected) { throw "address $case" }
}
'OK - synthetic replay listener checks'
