param([switch]$SelfTest, [switch]$Preview, [switch]$Guard)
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

    public static object Device(bool synthetic) {
        IntPtr gpu = IntPtr.Zero, dxgi = IntPtr.Zero, device = IntPtr.Zero;
        try {
            // Hardware for League, WARP only for the synthetic form in CI.
            Marshal.ThrowExceptionForHR(D3D11CreateDevice(IntPtr.Zero, synthetic ? 5 : 1, IntPtr.Zero, 32,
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

    // WinRT returns COM interfaces which PowerShell 5.1 tries to coerce before
    // dispatch. Let the CLR cast them to the projected method's actual types.
    static object InvokeStatic(Type type, string name, params object[] arguments) {
        foreach (var method in type.GetMethods()) {
            var parameters = method.GetParameters();
            if (!method.IsStatic || method.Name != name || parameters.Length != arguments.Length) continue;
            var inputs = new System.Linq.Expressions.Expression[arguments.Length];
            for (int i = 0; i < inputs.Length; ++i) {
                var value = System.Linq.Expressions.Expression.Constant(arguments[i], typeof(object));
                inputs[i] = System.Linq.Expressions.Expression.Convert(value, parameters[i].ParameterType);
            }
            var call = System.Linq.Expressions.Expression.Call(method, inputs);
            var result = System.Linq.Expressions.Expression.Convert(call, typeof(object));
            return System.Linq.Expressions.Expression.Lambda<Func<object>>(result).Compile()();
        }
        throw new MissingMethodException(type.Name, name);
    }

    public static object FramePool(Type pool, object device, object format, object size) {
        return InvokeStatic(pool, "CreateFreeThreaded", device, format, 2, size);
    }

    public static object CopySurface(Type bitmap, Type extensions, object frame) {
        var surface = frame.GetType().GetProperty("Surface").GetValue(frame, null);
        var operation = InvokeStatic(bitmap, "CreateCopyFromSurfaceAsync", surface);
        foreach (var method in extensions.GetMethods()) {
            var parameters = method.GetParameters();
            if (method.Name != "AsTask" || parameters.Length != 1 ||
                parameters[0].ParameterType.Name != "IAsyncOperation`1") continue;
            var task = (System.Threading.Tasks.Task)method.MakeGenericMethod(bitmap)
                .Invoke(null, new object[] {operation});
            if (!task.Wait(1500)) throw new TimeoutException();
            return task.GetType().GetProperty("Result").GetValue(task, null);
        }
        throw new MissingMethodException("AsTask");
    }

    // Little-endian dimensions followed by RGBA. No encoded file or metadata.
    public static byte[] Thumbnail(byte[] bgra, int width, int height) {
        if (width < 1 || height < 1 || width > 3840 || height > 2160 ||
            bgra.Length != width * height * 4) throw new ArgumentException();
        double scale = Math.Min(1, Math.Min(1920.0 / width, 1080.0 / height));
        int w = Math.Max(1, (int)(width * scale)), h = Math.Max(1, (int)(height * scale));
        byte[] result = new byte[4 + w * h * 4];
        result[0] = (byte)w; result[1] = (byte)(w >> 8); result[2] = (byte)h; result[3] = (byte)(h >> 8);
        if (w == width && h == height) {
            for (int i = 0; i < bgra.Length; i += 4) {
                result[i+4] = bgra[i+2];
                result[i+5] = bgra[i+1];
                result[i+6] = bgra[i];
                result[i+7] = bgra[i+3];
            }
            return result;
        }
        // Integrate the source rectangle for each output pixel. Measure
        // overlap in units of 1/w and 1/h to avoid rounding fractional edges.
        int area = width * height;
        for (int y = 0; y < h; y++) {
            int top = y * height, bottom = top + height;
            for (int x = 0; x < w; x++) {
                int left = x * width, right = left + width;
                long red = 0, green = 0, blue = 0;
                for (int sy = top / h; sy * h < bottom; sy++) {
                    int dy = Math.Min(bottom, (sy+1)*h) - Math.Max(top, sy*h);
                    for (int sx = left / w; sx * w < right; sx++) {
                        int dx = Math.Min(right, (sx+1)*w) - Math.Max(left, sx*w);
                        int weight = dx * dy, i = (sy * width + sx) * 4;
                        if (bgra[i+3] != 255) throw new ArgumentException();
                        red += bgra[i+2] * weight;
                        green += bgra[i+1] * weight;
                        blue += bgra[i] * weight;
                    }
                }
                int dest = 4 + (y*w+x)*4;
                result[dest] = (byte)((red + area/2) / area);
                result[dest+1] = (byte)((green + area/2) / area);
                result[dest+2] = (byte)((blue + area/2) / area);
                result[dest+3] = 255;
            }
        }
        return result;
    }

    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr window, int command);

    public static bool CanChange(uint expectedPid, uint expectedThread, uint pid, uint thread,
        bool foreground, bool minimized, bool restore) {
        return pid == expectedPid && thread != 0 && thread == expectedThread &&
            !foreground && minimized == restore;
    }

    public static void Change(uint pid, string key, bool restore) {
        string[] fields = key.Split(':');
        IntPtr window = new IntPtr(long.Parse(fields[0]));
        uint owner;
        uint thread = GetWindowThreadProcessId(window, out owner);
        if (!CanChange(pid, uint.Parse(fields[1]), owner, thread, GetForegroundWindow() == window,
                IsIconic(window), restore)) throw new InvalidOperationException();
        // This independent process stays responsible if the owner thread is slow.
        // ShowWindow reports previous visibility, not success. Check the state afterwards.
        ShowWindow(window, restore ? 4 : 7);
    }

    public static void Release(object resource) {
        IDisposable disposable = resource as IDisposable;
        if (disposable != null) disposable.Dispose();
    }

    // EOF also ends the lease if Node cancels the capture or the parent exits.
    public static bool WaitForParent(string key, System.IO.TextReader channel) {
        IntPtr window = new IntPtr(long.Parse(key.Split(':')[0]));
        var closed = System.Threading.Tasks.Task.Run(() => channel.ReadLine());
        var elapsed = System.Diagnostics.Stopwatch.StartNew();
        do {
            if (GetForegroundWindow() == window) return false;
            if (closed.Wait(20)) break;
        } while (elapsed.ElapsedMilliseconds < 8000);
        return GetForegroundWindow() != window;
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
            bool minimized = IsIconic(window);
            string key = minimized && GetWindow(window, 4) == IntPtr.Zero && (style & 0x80) == 0 &&
                cloaked == 0 && IsWindowVisible(window) ? window.ToInt64() + ":" + thread + ":min" :
                Candidate(expected, pid, thread, window.ToInt64(), IsWindowVisible(window),
                minimized, GetWindow(window, 4) != IntPtr.Zero, style,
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
    if ($SelfTest) {
        if (!$form.Visible -or !$key.StartsWith($form.Handle.ToInt64().ToString() + ':') -or
            $key -notin [ReplayWindow]::Sample($PID)) { throw 'fixture' }
        return
    }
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
    $device = [ReplayWindow]::Device([bool]$SelfTest)
    Assert-ReplayWindow $key
    $script:step = 3
    $item = [ReplayWindow]::Item($factory,$key)
    $size = $item.Size
    if ($size.Width -lt 1 -or $size.Height -lt 1 -or $size.Width -gt 3840 -or $size.Height -gt 2160) { throw 'size' }
    $pool = $session = $frame = $bitmap = $pixels = $null
    try {
        $script:step = 41
        $pool = [ReplayWindow]::FramePool($poolType,$device,$format,$size)
        $script:step = 42
        $session = $pool.CreateCaptureSession($item)
        # Cursor exclusion is optional on older systems.
        try { $session.IsCursorCaptureEnabled = $false } catch { }
        $script:step = 43
        Assert-ReplayWindow $key
        $script:step = 44
        $session.StartCapture()
        $script:step = 45
        for ($i=0; $i -lt 100 -and !$frame; $i++) {
            Start-Sleep -Milliseconds 15
            $frame = $pool.TryGetNextFrame()
        }
        if (!$frame) { $script:step = 46; throw 'timeout' }
        $script:step = 47
        if ($frame.ContentSize.Width -ne $size.Width -or $frame.ContentSize.Height -ne $size.Height) { throw 'frame' }
        $script:step = 48
        [ReplayWindow]::Release($session)
        $session = $null
        Assert-ReplayWindow $key
        $script:step = 5
        $bitmap = [ReplayWindow]::CopySurface($bitmapType,[System.WindowsRuntimeSystemExtensions],$frame)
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
            [ReplayWindow]::Release($resource)
        }
    }
}

function Get-StableWindow {
    $first = @(Get-ReplaySample)
    Start-Sleep -Milliseconds 150
    $second = @(Get-ReplaySample)
    if ([ReplayWindow]::Compare($first,$second) -ne 'unique') { throw 'window' }
    return $first[0]
}

function Wait-WindowState($Identity, $Minimized) {
    for ($i=0; $i -lt 24; $i++) {
        Start-Sleep -Milliseconds 40
        $sample = @(Get-ReplaySample)
        if ($sample.Count -ne 1 -or !$sample[0].StartsWith($Identity)) { throw 'window' }
        if ($sample[0].EndsWith(':min') -eq $Minimized) { return }
    }
    throw 'window'
}

function Invoke-WindowGuard {
    if (![Console]::IsInputRedirected -or ![Console]::IsOutputRedirected) { throw 'pipe' }
    $key = Get-StableWindow
    if (!$key.EndsWith(':min')) { throw 'not minimized' }
    # StandardInput can emit a UTF-8 preamble on Windows PowerShell. Read
    # the ASCII key independently of the detached process's console code page.
    $channel = [IO.StreamReader]::new([Console]::OpenStandardInput(), [Text.Encoding]::UTF8, $true)
    $received = $channel.ReadLine()
    if ($null -eq $received) { throw 'closed channel' }
    if ($received -cne $key) { throw 'window mismatch' }
    $identity = $key.Substring(0,$key.Length-3)
    $gameId = [uint32]$env:SOLOQ_WINDOW_INSTANCE.Split('-')[0]
    Assert-ReplayWindow $key
    $owned = $true
    [ReplayWindow]::Change($gameId,$key,$true)
    try {
        Wait-WindowState $identity $false
        [Console]::WriteLine('ready')
        $owned = [ReplayWindow]::WaitForParent($key,$channel)
    } finally {
        if (!$owned) { throw 'foreground' }
        $current = @(Get-ReplaySample)
        if ($current.Count -ne 1 -or !$current[0].StartsWith($identity)) { throw 'changed' }
        if (!$current[0].EndsWith(':min')) {
            [ReplayWindow]::Change($gameId,$key,$false)
            Wait-WindowState $identity $true
        }
    }
    [Console]::WriteLine('done')
}

function Start-WindowGuard {
    $info = [Diagnostics.ProcessStartInfo]::new()
    $info.FileName = Join-Path $PSHOME 'powershell.exe'
    $info.Arguments = '-NoProfile -NonInteractive -File "' + $PSCommandPath + '" -Guard'
    if ($SelfTest) { $info.Arguments += ' -SelfTest' }
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $info.RedirectStandardInput = $true
    $info.RedirectStandardOutput = $true
    return [Diagnostics.Process]::Start($info)
}

# Use only the child process's own form. Never resolve a game in a test.
function Invoke-SyntheticGuard {
    Add-Type -AssemblyName System.Windows.Forms
    $form = [Windows.Forms.Form]::new()
    $cover = [Windows.Forms.Form]::new()
    try {
        $form.Show()
        $cover.Show()
        $cover.Activate()
        $form.WindowState = 'Minimized'
        [Windows.Forms.Application]::DoEvents()
        $prefix = $form.Handle.ToInt64().ToString() + ':'
        function Get-ReplaySample {
            [ReplayWindow]::Sample($PID) | Where-Object { $_.StartsWith($prefix) }
        }
        $env:SOLOQ_WINDOW_INSTANCE = "$PID-fixture"
        $initial = Get-StableWindow
        if (!$initial.EndsWith(':min')) { throw 'initial state' }
        [Console]::WriteLine($initial)
        Invoke-WindowGuard
        [Windows.Forms.Application]::DoEvents()
        if ((Get-StableWindow) -cne $initial -or $form.ContainsFocus) { throw 'final state' }
    } finally { $cover.Dispose(); $form.Dispose() }
}

function Test-GuardDisconnect([bool]$Early) {
    $child = Start-WindowGuard
    try {
        $key = $child.StandardOutput.ReadLineAsync()
        if (!$key.Wait(15000) -or $key.Result -notmatch '^-?\d+:\d+:min$') { throw 'fixture key' }
        $child.StandardInput.WriteLine($key.Result)
        if ($Early) { $child.StandardInput.Close() }
        $ready = $child.StandardOutput.ReadLineAsync()
        if (!$ready.Wait(5000) -or $ready.Result -cne 'ready') { throw 'fixture restore' }
        if (!$Early) { $child.StandardInput.Close() }
        # The lease expires after eight seconds. Require recovery from EOF first.
        if (!$child.WaitForExit(5000) -or $child.ExitCode -ne 0 -or
            $child.StandardOutput.ReadLine() -cne 'done') { throw 'fixture recovery' }
    } finally {
        $child.StandardInput.Close()
        if (!$child.HasExited) { $child.Kill() }
        $child.Dispose()
    }
}

if ($SelfTest) {
    if ($Guard) { Invoke-SyntheticGuard; return }
    foreach ($restore in @($true,$false)) {
        if (![ReplayWindow]::CanChange(42,1,42,1,$false,$restore,$restore) -or
            [ReplayWindow]::CanChange(42,1,43,1,$false,$restore,$restore) -or
            [ReplayWindow]::CanChange(42,1,42,2,$false,$restore,$restore) -or
            [ReplayWindow]::CanChange(42,1,42,1,$true,$restore,$restore) -or
            [ReplayWindow]::CanChange(42,1,42,1,$false,!$restore,$restore)) { throw 'ownership' }
    }
    $rgb = [ReplayWindow]::Thumbnail([byte[]]@(1,2,3,255),1,1)
    if (($rgb -join ',') -ne '1,0,1,0,3,2,1,255') { throw 'rgba' }
    $source = [byte[]]::new(4*2560*1440)
    for ($i=3; $i -lt 4*2560; $i+=4) { $source[$i]=255 }
    for ($row=1; $row -lt 1440; $row++) {
        [Buffer]::BlockCopy($source,0,$source,$row*2560*4,2560*4)
    }
    $source[2] = 255
    $large = [ReplayWindow]::Thumbnail($source,2560,1440)
    # First red pixel covers 9/16 of the first output pixel.
    if ($large.Length -ne (4+1920*1080*4) -or ($large[0..7] -join ',') -ne '128,7,56,4,143,0,0,255') { throw 'bounds' }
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
    if ([ReplayWindow]::Compare(@('7:1:min'),@('7:1:1600:900')) -ne 'unstable' -or
        [ReplayWindow]::Compare(@('7:1:min'),@('7:2:min')) -ne 'unstable' -or
        [ReplayWindow]::Compare(@('7:1:min'),@('8:1:min')) -ne 'unstable') { throw 'minimized' }
    if ([ReplayWindow]::Compare(@(),@()) -ne 'missing' -or
        [ReplayWindow]::Compare(@($key),@()) -ne 'unstable' -or
        [ReplayWindow]::Compare(@($key,$key),@($key)) -ne 'multiple') { throw 'count' }
    if ($env:OS -eq 'Windows_NT') {
        Test-GuardDisconnect $true
        Test-GuardDisconnect $false
        'Synthetic guard recovery OK'
        # Exercise the native declarations with an empty synthetic window.
        Add-Type -AssemblyName System.Windows.Forms
        $form = [Windows.Forms.Form]::new()
        $cover = [Windows.Forms.Form]::new()
        try {
            $form.Show()
            $prefix = $form.Handle.ToInt64().ToString() + ':'
            $keys = [ReplayWindow]::Sample($PID)
            if (!($keys | Where-Object { $_.StartsWith($prefix) })) { throw 'form' }
            $cover.StartPosition = 'Manual'
            $cover.Bounds = $form.Bounds
            $cover.Show()
            $cover.Activate()
            $form.WindowState = 'Minimized'
            [Windows.Forms.Application]::DoEvents()
            $min = @([ReplayWindow]::Sample($PID) | Where-Object { $_.StartsWith($prefix) })
            if ($min.Count -ne 1 -or !$min[0].EndsWith(':min')) { throw 'minimize' }
            [ReplayWindow]::Change($PID,$min[0],$true)
            [Windows.Forms.Application]::DoEvents()
            $keys = [ReplayWindow]::Sample($PID)
            if ($min[0] -in $keys) { throw 'restore' }
            [ReplayWindow]::Change($PID,$min[0],$false)
            if ($min[0] -notin [ReplayWindow]::Sample($PID)) { throw 'restore minimum' }
            [ReplayWindow]::Change($PID,$min[0],$true)
            $cover.BringToFront()
            # The only permitted target here is this process's synthetic form.
            if ($PSVersionTable.PSEdition -eq 'Desktop' -and
                [Windows.Graphics.Capture.GraphicsCaptureSession,Windows.Graphics.Capture,ContentType=WindowsRuntime]::IsSupported()) {
                $form.BackColor = [Drawing.Color]::CornflowerBlue
                $form.Refresh()
                [Windows.Forms.Application]::DoEvents()
                $keys = [ReplayWindow]::Sample($PID)
                $own = @($keys | Where-Object { $_.StartsWith($prefix) })
                try {
                    $result = Get-ReplayThumbnail $own[0]
                    if ($result.Length -lt 8) { throw 'empty' }
                    [Array]::Clear($result,0,$result.Length)
                    'Synthetic capture OK'
                } catch {
                    $failure = $_.Exception.GetBaseException()
                    throw "Synthetic capture step $script:step ($($failure.GetType().Name)) $($failure.Message)"
                }
            } else {
                'Windows Graphics Capture unavailable in this session'
            }
            $form.Hide()
            $keys = [ReplayWindow]::Sample($PID)
            if ($keys | Where-Object { $_.StartsWith($prefix) }) { throw 'hidden' }
        } finally { $cover.Dispose(); $form.Dispose() }
    }
    'OK'
    return
}

$user = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
if ($user.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { exit 1 }
if ($Guard) { Invoke-WindowGuard; return }
if (!$Preview) {
    $first = @(Get-ReplaySample)
    Start-Sleep -Milliseconds 150
    $second = @(Get-ReplaySample)
    $status = [ReplayWindow]::Compare($first,$second)
    if ($status -eq 'unique' -and $first[0].EndsWith(':min')) { $status = 'missing' }
    [Console]::Write($status)
    return
}
if (![Console]::IsOutputRedirected) { exit 1 }
$script:step = 40
$thumbnail = $guardProcess = $null
try {
    $key = Get-StableWindow
    try {
        if ($key.EndsWith(':min')) {
            $guardProcess = Start-WindowGuard
            $guardProcess.StandardInput.WriteLine($key)
            if ($guardProcess.StandardOutput.ReadLine() -cne 'ready') { throw 'restore' }
            $identity = $key.Substring(0,$key.Length-3)
            $key = Get-StableWindow
            if (!$key.StartsWith($identity) -or $key.EndsWith(':min')) { throw 'changed' }
        }
        $thumbnail = Get-ReplayThumbnail $key
        Assert-ReplayWindow $key
    } finally {
        if ($guardProcess) {
            $guardProcess.StandardInput.Close()
            if (!$guardProcess.WaitForExit(2000) -or $guardProcess.ExitCode -ne 0 -or
                $guardProcess.StandardOutput.ReadLine() -cne 'done') {
                $script:step = 49
                throw 'minimize'
            }
        }
    }
    [Console]::OpenStandardOutput().Write($thumbnail,0,$thumbnail.Length)
} catch {
    [Console]::OpenStandardOutput().WriteByte($script:step)
} finally {
    if ($thumbnail) { [Array]::Clear($thumbnail,0,$thumbnail.Length) }
    if ($guardProcess) { $guardProcess.Dispose() }
}
