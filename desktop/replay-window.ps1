param([switch]$SelfTest, [switch]$Preview)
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

    [ComImport, Guid("3628E81B-3CAC-4C60-B7F4-23CE0E0C3356"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ItemFactory {
        IntPtr CreateForWindow(IntPtr window, ref Guid iid);
    }
    [DllImport("d3d11.dll")]
    static extern int D3D11CreateDevice(IntPtr adapter, int driver, IntPtr software, uint flags,
        IntPtr levels, uint count, uint version, out IntPtr device, IntPtr chosen, IntPtr context);
    [DllImport("d3d11.dll")]
    static extern int CreateDirect3D11DeviceFromDXGIDevice(IntPtr dxgi, out IntPtr device);

    public static object Item(object factory, string key) {
        Guid iid = new Guid("79C3F95B-31F7-4EC2-A464-632EF5D30760");
        IntPtr pointer = ((ItemFactory)factory).CreateForWindow(new IntPtr(long.Parse(key.Split(':')[0])), ref iid);
        try { return Marshal.GetObjectForIUnknown(pointer); }
        finally { Marshal.Release(pointer); }
    }

    public static object Device() {
        IntPtr gpu = IntPtr.Zero, dxgi = IntPtr.Zero, device = IntPtr.Zero;
        try {
            // Hardware device with BGRA support. No display output or duplication API.
            Marshal.ThrowExceptionForHR(D3D11CreateDevice(IntPtr.Zero, 1, IntPtr.Zero, 32,
                IntPtr.Zero, 0, 7, out gpu, IntPtr.Zero, IntPtr.Zero));
            Guid iid = new Guid("54EC77FA-1377-44E6-8C32-88FD5F44C84C");
            Marshal.ThrowExceptionForHR(Marshal.QueryInterface(gpu, ref iid, out dxgi));
            Marshal.ThrowExceptionForHR(CreateDirect3D11DeviceFromDXGIDevice(dxgi, out device));
            return Marshal.GetObjectForIUnknown(device);
        } finally {
            if (device != IntPtr.Zero) Marshal.Release(device);
            if (dxgi != IntPtr.Zero) Marshal.Release(dxgi);
            if (gpu != IntPtr.Zero) Marshal.Release(gpu);
        }
    }

    // Little-endian dimensions followed by RGBA. No encoded file or metadata.
    public static byte[] Thumbnail(byte[] bgra, int width, int height) {
        if (width < 1 || height < 1 || width > 3840 || height > 2160 ||
            bgra.Length != width * height * 4) throw new ArgumentException();
        double scale = Math.Min(1, Math.Min(320.0 / width, 180.0 / height));
        int w = Math.Max(1, (int)(width * scale)), h = Math.Max(1, (int)(height * scale));
        byte[] result = new byte[4 + w * h * 4];
        result[0] = (byte)w; result[1] = (byte)(w >> 8); result[2] = (byte)h;
        for (int y = 0; y < h; y++) {
            int row = ((2*y+1) * height / (2*h)) * width;
            for (int x = 0; x < w; x++) {
                int source = (row + (2*x+1) * width / (2*w)) * 4;
                int dest = 4 + (y*w+x)*4;
                for (int c = 0; c < 3; c++) result[dest+c] = bgra[source+2-c];
                result[dest+3] = bgra[source+3];
            }
        }
        return result;
    }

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
    $rgb = [ReplayWindow]::Thumbnail([byte[]]@(1,2,3,255),1,1)
    if (($rgb -join ',') -ne '1,0,1,0,3,2,1,255') { throw 'rgba' }
    $large = [ReplayWindow]::Thumbnail([byte[]]::new(4*2560*1440),2560,1440)
    if ($large.Length -ne (4+320*180*4)) { throw 'bounds' }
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
            # Bind only the synthetic window. Do not start a capture in CI.
            if ($PSVersionTable.PSEdition -eq 'Desktop' -and
                [Windows.Graphics.Capture.GraphicsCaptureSession,Windows.Graphics.Capture,ContentType=WindowsRuntime]::IsSupported()) {
                Add-Type -AssemblyName System.Runtime.WindowsRuntime
                $itemType = [Windows.Graphics.Capture.GraphicsCaptureItem,Windows.Graphics.Capture,ContentType=WindowsRuntime]
                $factory = [Runtime.InteropServices.WindowsRuntime.WindowsRuntimeMarshal]::GetActivationFactory($itemType)
                $item = [ReplayWindow]::Item($factory,$prefix)
                if ($item.Size.Width -le 0 -or $item.Size.Height -le 0) { throw 'item' }
            }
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

function Assert-ReplayWindow([string]$key) {
    $sample = @(Get-ReplaySample)
    if ($sample.Count -ne 1 -or $sample[0] -cne $key) { throw 'window' }
}

function Get-ReplayThumbnail([string]$key) {
    $script:step = 1
    Add-Type -AssemblyName System.Runtime.WindowsRuntime
    $itemType = [Windows.Graphics.Capture.GraphicsCaptureItem,Windows.Graphics.Capture,ContentType=WindowsRuntime]
    $poolType = [Windows.Graphics.Capture.Direct3D11CaptureFramePool,Windows.Graphics.Capture,ContentType=WindowsRuntime]
    $format = [Windows.Graphics.DirectX.DirectXPixelFormat,Windows.Graphics.DirectX,ContentType=WindowsRuntime]::B8G8R8A8UIntNormalized
    $bitmapType = [Windows.Graphics.Imaging.SoftwareBitmap,Windows.Graphics.Imaging,ContentType=WindowsRuntime]
    $null = [Windows.Graphics.DirectX.Direct3D11.IDirect3DDevice,Windows.Graphics.DirectX,ContentType=WindowsRuntime]
    $factory = [Runtime.InteropServices.WindowsRuntime.WindowsRuntimeMarshal]::GetActivationFactory($itemType)
    $script:step = 2
    $device = [ReplayWindow]::Device()
    Assert-ReplayWindow $key
    $script:step = 3
    $item = [ReplayWindow]::Item($factory,$key)
    $size = $item.Size
    if ($size.Width -lt 1 -or $size.Height -lt 1 -or $size.Width -gt 3840 -or $size.Height -gt 2160) { throw 'size' }
    $pool = $session = $frame = $bitmap = $pixels = $null
    try {
        $script:step = 4
        $pool = $poolType::CreateFreeThreaded($device,$format,1,$size)
        $session = $pool.CreateCaptureSession($item)
        if ($null -ne $session.PSObject.Properties['IsCursorCaptureEnabled']) { $session.IsCursorCaptureEnabled = $false }
        Assert-ReplayWindow $key
        $session.StartCapture()
        for ($i=0; $i -lt 100 -and !$frame; $i++) {
            Start-Sleep -Milliseconds 15
            $frame = $pool.TryGetNextFrame()
        }
        if (!$frame -or $frame.ContentSize.Width -ne $size.Width -or $frame.ContentSize.Height -ne $size.Height) { throw 'frame' }
        $session.Dispose()
        $session = $null
        Assert-ReplayWindow $key
        $script:step = 5
        $copy = $bitmapType::CreateCopyFromSurfaceAsync($frame.Surface)
        $method = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
            $_.Name -eq 'AsTask' -and $_.GetParameters().Length -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
        } | Select-Object -First 1
        $task = $method.MakeGenericMethod($bitmapType).Invoke($null,@($copy))
        if (!$task.Wait(1500)) { throw 'timeout' }
        $bitmap = $task.Result
        if ($bitmap.PixelWidth -ne $size.Width -or $bitmap.PixelHeight -ne $size.Height -or $bitmap.BitmapPixelFormat.ToString() -ne 'Bgra8') { throw 'bitmap' }
        $script:step = 6
        $pixels = [byte[]]::new(4 * $size.Width * $size.Height)
        $buffer = [System.Runtime.InteropServices.WindowsRuntime.WindowsRuntimeBufferExtensions]::AsBuffer($pixels)
        $bitmap.CopyToBuffer($buffer)
        Assert-ReplayWindow $key
        return ,([ReplayWindow]::Thumbnail($pixels,$size.Width,$size.Height))
    } finally {
        if ($pixels) { [Array]::Clear($pixels,0,$pixels.Length) }
        foreach ($resource in @($bitmap,$frame,$session,$pool,$device)) {
            if ($resource -is [IDisposable]) { $resource.Dispose() }
        }
    }
}

$user = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
if ($user.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { exit 1 }
$first = @(Get-ReplaySample)
Start-Sleep -Milliseconds 150
$second = @(Get-ReplaySample)
$status = [ReplayWindow]::Compare($first,$second)
if (!$Preview) { [Console]::Write($status); return }
if ($status -ne 'unique' -or ![Console]::IsOutputRedirected) { exit 1 }
$script:step = 0
try { $thumbnail = Get-ReplayThumbnail $first[0] }
catch {
    # Diagnostic code only. Never forward a native error or partial image.
    [Console]::OpenStandardOutput().WriteByte($script:step)
    return
}
try {
    Assert-ReplayWindow $first[0]
    [Console]::OpenStandardOutput().Write($thumbnail,0,$thumbnail.Length)
} finally { [Array]::Clear($thumbnail,0,$thumbnail.Length) }
