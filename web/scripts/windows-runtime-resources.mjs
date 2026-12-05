import { execFile } from "node:child_process";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

const script = String.raw`
$ErrorActionPreference = 'Stop'
$options = ConvertFrom-Json $env:SOLOQ_RESOURCE_SAMPLE
$roots = @($options.processIds)

function Get-ProcessSnapshot {
  $snapshot = @{}
  foreach ($row in Get-CimInstance -ClassName Win32_PerfRawData_PerfProc_Process) {
    if ($row.IDProcess -gt 0 -and $row.ElapsedTime -gt 0) {
      $snapshot[[int]$row.IDProcess] = $row
    }
  }
  return $snapshot
}

function Select-ProcessTree([hashtable]$snapshot, [int[]]$seedIds) {
  $tree = @{}
  foreach ($processId in $seedIds) {
    $tree[$processId] = $snapshot[$processId]
  }
  do {
    $previousSize = $tree.Count
    foreach ($row in $snapshot.Values) {
      $parent = $tree[[int]$row.CreatingProcessID]
      # Reject an older child if Windows has reused the departed parent's PID.
      if ($parent -and $row.ElapsedTime -ge $parent.ElapsedTime) {
        $tree[[int]$row.IDProcess] = $row
      }
    }
  } while ($tree.Count -gt $previousSize)
  return $tree
}

$before = Get-ProcessSnapshot
foreach ($processId in $roots) {
  if (-not $before.ContainsKey([int]$processId)) {
    throw "Missing process $processId at start of idle measurement"
  }
}
$first = Select-ProcessTree $before $roots
Start-Sleep -Milliseconds $options.idleMs
$after = Get-ProcessSnapshot

foreach ($processId in $roots) {
  $key = [int]$processId
  if (-not $after.ContainsKey($key) -or $before[$key].ElapsedTime -ne $after[$key].ElapsedTime) {
    throw "Process $processId exited or changed identity during idle measurement"
  }
}

# Keep a surviving descendant if its intermediate parent exited in the interval.
$survivors = @($first.Keys | Where-Object { $after[$_] -and $after[$_].ElapsedTime -eq $first[$_].ElapsedTime })
$last = Select-ProcessTree $after $survivors
$root = [int]$roots[0]
$elapsedTicks = [decimal]$last[$root].Timestamp_Sys100NS - [decimal]$first[$root].Timestamp_Sys100NS
if ($elapsedTicks -le 0) { throw 'Windows performance counter clock did not advance' }

$cpuTicks = [decimal]0
$workingSet = [long]0
$privateWorkingSet = [long]0
$hasCpu = $true
$hasWorkingSet = $true
$hasPrivateWorkingSet = $true
foreach ($processId in $last.Keys) {
  $row = $last[$processId]
  $initial = $first[$processId]
  if ($initial -and $row.ElapsedTime -eq $initial.ElapsedTime) {
    if ($null -eq $row.PercentProcessorTime -or $null -eq $initial.PercentProcessorTime -or $row.PercentProcessorTime -lt $initial.PercentProcessorTime) {
      $hasCpu = $false
    } else {
      $cpuTicks += [decimal]$row.PercentProcessorTime - [decimal]$initial.PercentProcessorTime
    }
  }
  if ($null -eq $row.WorkingSet) { $hasWorkingSet = $false }
  $workingSet += [long]$row.WorkingSet
  if ($null -eq $row.WorkingSetPrivate) { $hasPrivateWorkingSet = $false }
  $privateWorkingSet += [long]$row.WorkingSetPrivate
}

$logicalProcessors = [Environment]::ProcessorCount
$cpuPercent = 100.0 * [double]($cpuTicks / $elapsedTicks) / $logicalProcessors
if ($cpuPercent -gt 100.0) { $hasCpu = $false }

[ordered]@{
  elapsedMs = [double]($elapsedTicks / 10000)
  logicalProcessors = $logicalProcessors
  cpuPercent = if ($hasCpu) { $cpuPercent } else { $null }
  workingSetBytes = if ($hasWorkingSet) { $workingSet } else { $null }
  privateWorkingSetBytes = if ($hasPrivateWorkingSet) { $privateWorkingSet } else { $null }
  processCount = $last.Count
  startedProcessCount = $last.Count - $survivors.Count
  exitedProcessCount = $first.Count - $survivors.Count
} | ConvertTo-Json -Compress
`;

/**
 * Sample stable, owned Windows process roots and their descendants while idle.
 * CPU is the endpoint counter delta for surviving processes divided by elapsed
 * time and logical processor count. Churn counts flag observed incompleteness.
 * Working-set totals are end-of-interval snapshots. Summed working sets can
 * double-count shared pages. Private working sets exclude shareable pages.
 * A missing or invalid counter produces null for its whole metric.
 * @param {number[]} processIds
 * @param {{idleMs?: number}} [options]
 */
export async function measureWindowsIdle(processIds, { idleMs = 60_000 } = {}) {
  if (process.platform !== "win32") {
    throw new Error("The resource sampler requires Windows");
  }
  if (
    !Array.isArray(processIds) ||
    processIds.length === 0 ||
    processIds.some((id) => !Number.isInteger(id) || id < 1 || id > 0x7fffffff)
  ) {
    throw new TypeError("Expected one or more Windows process IDs");
  }
  if (!Number.isInteger(idleMs) || idleMs < 1 || idleMs > 0x7fffffff - 45_000) {
    throw new TypeError("Expected a positive idle interval in milliseconds");
  }

  const shell = join(
    process.env.SystemRoot ?? "C:\\Windows",
    "System32",
    "WindowsPowerShell",
    "v1.0",
    "powershell.exe",
  );
  const { stdout } = await run(
    shell,
    [
      "-NoProfile",
      "-NonInteractive",
      "-EncodedCommand",
      Buffer.from(script, "utf16le").toString("base64"),
    ],
    {
      env: {
        ...process.env,
        SOLOQ_RESOURCE_SAMPLE: JSON.stringify({
          processIds: [...new Set(processIds)],
          idleMs,
        }),
      },
      timeout: idleMs + 45_000,
      windowsHide: true,
    },
  );
  return JSON.parse(stdout);
}
