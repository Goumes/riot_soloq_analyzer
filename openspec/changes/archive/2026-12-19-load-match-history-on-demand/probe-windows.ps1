# SoloQ Lab 2.3 - Windows PowerShell 5.1. Run without elevation.
& {
    $ErrorActionPreference = 'Stop'
    $source = 'SoloQLab-' + [guid]::NewGuid().ToString()
    $report = [ordered]@{
        probe = 'synthetic-stop-v1'
        base = 'f0168b8'
        utc = [DateTime]::UtcNow.ToString('o')
        build = [Environment]::OSVersion.Version.Build
        x64 = [Environment]::Is64BitOperatingSystem
        shell = $PSVersionTable.PSVersion.ToString()
        result = 'pending'
    }
    function Measure-IdleSample {
        $p = [Diagnostics.Process]::GetCurrentProcess()
        try {
            $cpu = $p.TotalProcessorTime
            $memory = $p.WorkingSet64
            $watch = [Diagnostics.Stopwatch]::StartNew()
            Start-Sleep -Seconds 10
            $p.Refresh()
            [ordered]@{
                elapsed_ms = $watch.ElapsedMilliseconds
                cpu_ms = [math]::Round(($p.TotalProcessorTime - $cpu).TotalMilliseconds, 2)
                working_set_delta_bytes = $p.WorkingSet64 - $memory
            }
        } finally { $p.Dispose() }
    }
    $child = $null
    $registered = $false
    try {
        $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
        $principal = [Security.Principal.WindowsPrincipal]::new($identity)
        $report.elevated = $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
        $report.admin_group = $identity.Groups.Value -contains 'S-1-5-32-544'
        if ($report.elevated) { $report.result = 'use_non_elevated_shell'; return }
        if (-not (Get-Command Register-WmiEvent -ErrorAction SilentlyContinue)) {
            $report.result = 'use_windows_powershell_5_1'
            return
        }
        $report.stage = 'create_child'
        $info = [Diagnostics.ProcessStartInfo]::new()
        $info.FileName = [IO.Path]::Combine([Environment]::SystemDirectory, 'cmd.exe')
        $info.Arguments = '/d /q'
        $info.UseShellExecute = $false
        $info.CreateNoWindow = $true
        $info.RedirectStandardInput = $true
        $info.RedirectStandardOutput = $true
        $child = [Diagnostics.Process]::Start($info)
        $session = [Diagnostics.Process]::GetCurrentProcess().SessionId
        $query = "SELECT * FROM Win32_ProcessStopTrace WHERE ProcessName='cmd.exe' AND SessionID=$session AND ProcessID=$($child.Id)"
        $report.stage = 'subscribe'
        $null = Register-WmiEvent -Query $query -SourceIdentifier $source
        $registered = $true
        $report.stage = 'sample'
        $report.listening = Measure-IdleSample
        $report.stage = 'stop_child'
        $child.StandardInput.WriteLine('exit 0')
        $child.StandardInput.Close()
        if (-not $child.WaitForExit(5000)) { $report.result = 'child_timeout'; return }
        $report.stage = 'wait_event'
        $eventReceived = Wait-Event -SourceIdentifier $source -Timeout 8
        if ($null -eq $eventReceived) { $report.result = 'no_event' }
        elseif ($eventReceived.SourceEventArgs.NewEvent.ProcessID -eq $child.Id) { $report.result = 'received' }
        else { $report.result = 'unexpected_event' }
    } catch {
        $errorDetail = $_.Exception.GetBaseException()
        $report.result = 'error'
        $report.error_type = $errorDetail.GetType().Name
        $report.hresult = '0x{0:X8}' -f $errorDetail.HResult
        $report.category = [string]$_.CategoryInfo.Category
        if ($errorDetail -is [System.Management.ManagementException]) {
            $report.wmi = [string]$errorDetail.ErrorCode
        }
    } finally {
        if ($registered) {
            Unregister-Event -SourceIdentifier $source -ErrorAction SilentlyContinue
            Remove-Event -SourceIdentifier $source -ErrorAction SilentlyContinue
            $report.unsubscribed = $null -eq (Get-EventSubscriber -SourceIdentifier $source -ErrorAction SilentlyContinue)
        }
        if ($null -ne $child) {
            if (-not $child.HasExited) { $child.StandardInput.Close(); $null = $child.WaitForExit(5000) }
            $child.Dispose()
        }
        if ($report.Contains('listening') -and $report.unsubscribed) {
            $report.disconnected = Measure-IdleSample
        }
        $report | ConvertTo-Json -Compress
    }
}
