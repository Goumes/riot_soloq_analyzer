param([switch]$SelfTest)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

# Keep all window identifiers inside this short-lived process.
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class ReplayWindow {
    delegate bool Visit(IntPtr window, IntPtr context);
    struct Rect { public int Left, Top, Right, Bottom; }
    [DllImport("user32.dll")] static extern bool EnumWindows(Visit visit, IntPtr context);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint pid);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr window, uint command);
    [DllImport("kernel32.dll")] static extern void SetLastError(uint error);
    [DllImport("user32.dll", SetLastError=true, ExactSpelling=true)] static extern int GetWindowLongW(IntPtr window, int index);
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr window, out Rect rect);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr window, int key, out int value, int size);

    public static bool StyleKnown(int style, int error) {
        return style != 0 || error == 0;
    }

    public static string Candidate(uint expected, uint pid, uint thread, long handle,
        bool visible, bool minimized, bool owned, int style, int cloaked, int width, int height) {
        if (pid != expected || !visible || minimized || owned || (style & 0x80) != 0 ||
            cloaked != 0 || width <= 0 || height <= 0 || thread == 0 || handle == 0) return null;
        return handle + ":" + thread + ":" + width + ":" + height;
    }

    public static string[] Sample(uint expected) {
        var found = new List<string>();
        bool ok = EnumWindows(delegate(IntPtr window, IntPtr context) {
            uint pid;
            uint thread = GetWindowThreadProcessId(window, out pid);
            if (thread == 0) return false;
            if (pid != expected || !IsWindowVisible(window)) return true;
            Rect rect;
            int cloaked;
            if (!GetClientRect(window, out rect) ||
                DwmGetWindowAttribute(window, 14, out cloaked, 4) != 0) return false;
            SetLastError(0);
            int style = GetWindowLongW(window, -20); // GWL_EXSTYLE can legitimately be zero.
            if (!StyleKnown(style, Marshal.GetLastWin32Error())) return false;
            string key = Candidate(expected, pid, thread, window.ToInt64(), IsWindowVisible(window),
                IsIconic(window), GetWindow(window, 4) != IntPtr.Zero, style,
                cloaked, rect.Right - rect.Left, rect.Bottom - rect.Top);
            uint current;
            if (GetWindowThreadProcessId(window, out current) != thread || current != expected) return false;
            if (key != null) found.Add(key);
            return true;
        }, IntPtr.Zero);
        if (!ok) throw new InvalidOperationException();
        return found.ToArray();
    }
    public static string Compare(string[] first, string[] second) {
        if (first.Length > 1 || second.Length > 1) return "multiple";
        if (first.Length != second.Length) return "unstable";
        if (first.Length == 0) return "missing";
        return first[0] == second[0] ? "unique" : "unstable";
    }
}
'@

if ($SelfTest) {
    if ([ReplayWindow]::StyleKnown(0,5) -or ![ReplayWindow]::StyleKnown(0,0)) { throw 'style' }
    $base = @(42,42,1,7,$true,$false,$false,0,0,1600,900)
    function Get-TestKey($a) {
        [ReplayWindow]::Candidate($a[0],$a[1],$a[2],$a[3],$a[4],$a[5],$a[6],$a[7],$a[8],$a[9],$a[10])
    }
    $key = Get-TestKey $base
    if (!$key -or [ReplayWindow]::Compare(@($key),@($key)) -ne 'unique') { throw 'unique' }
    foreach ($index in 1..10) {
        $copy = $base.Clone()
        $copy[$index] = @(0,43,0,0,$false,$true,$true,128,1,0,0)[$index]
        if (Get-TestKey $copy) { throw "filter $index" }
    }
    foreach ($index in 2,3,9,10) {
        $copy = $base.Clone()
        $copy[$index]++
        if ([ReplayWindow]::Compare(@($key),@((Get-TestKey $copy))) -ne 'unstable') { throw 'changed' }
    }
    if ([ReplayWindow]::Compare(@(),@()) -ne 'missing' -or
        [ReplayWindow]::Compare(@($key),@()) -ne 'unstable' -or
        [ReplayWindow]::Compare(@($key,$key),@($key)) -ne 'multiple') { throw 'count' }
    if ($env:OS -eq 'Windows_NT') {
        # Exercise the native declarations with an empty synthetic window.
        Add-Type -AssemblyName System.Windows.Forms
        $form = [Windows.Forms.Form]::new()
        try {
            $form.Show()
            $prefix = $form.Handle.ToInt64().ToString() + ':'
            $keys = [ReplayWindow]::Sample($PID)
            if (!($keys | Where-Object { $_.StartsWith($prefix) })) { throw 'form' }
            $form.Hide()
            $keys = [ReplayWindow]::Sample($PID)
            if ($keys | Where-Object { $_.StartsWith($prefix) }) { throw 'hidden' }
        } finally { $form.Dispose() }
    }
    'OK'
    return
}

function Get-ReplaySample {
    $games = @(Get-Process -Name 'League of Legends')
    if ($games.Count -ne 1) { throw 'process' }
    $game = $games[0]
    $identity = '{0}-{1}' -f $game.Id,$game.StartTime.ToFileTimeUtc()
    if ($identity -cne $env:SOLOQ_WINDOW_INSTANCE) { throw 'process' }
    $sample = [ReplayWindow]::Sample($game.Id)
    $game.Refresh()
    if ($game.HasExited -ne $false -or
        ('{0}-{1}' -f $game.Id,$game.StartTime.ToFileTimeUtc()) -cne $identity) { throw 'process' }
    return $sample
}
$user = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
if ($user.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { exit 1 }
$first = @(Get-ReplaySample)
Start-Sleep -Milliseconds 150
$second = @(Get-ReplaySample)
[Console]::Write([ReplayWindow]::Compare($first,$second))
