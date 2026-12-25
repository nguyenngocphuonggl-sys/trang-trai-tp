# -*- coding: utf-8 -*-
# Kịch bản khởi chạy di động (không gán cứng ổ đĩa):
# Tự kiểm tra Server cổng 8686, bật ngầm nếu chưa chạy và mở trình duyệt ngay.
# Nếu máy mới chưa có Python hoặc thiếu thư viện fastapi/uvicorn -> tự gọi cai_dat_lan_dau.bat!

$ErrorActionPreference = "SilentlyContinue"
$ProjectDir = $PSScriptRoot
$Port = if ($env:PORT) { $env:PORT } else { "8686" }
$AppUrl = "http://127.0.0.1:$Port"
$HealthUrl = "$AppUrl/api/health"
$DataDir = Join-Path $ProjectDir "data"
if (-not (Test-Path $DataDir)) {
    New-Item -ItemType Directory -Path $DataDir -Force | Out-Null
}
$LogFile = Join-Path $DataDir "server.log"
$ErrFile = Join-Path $DataDir "server_err.log"

function Test-FarmServer {
    try {
        $resp = Invoke-WebRequest -Uri $HealthUrl -UseBasicParsing -TimeoutSec 2
        return ($resp.StatusCode -eq 200)
    } catch {
        return $false
    }
}

function Find-PythonCandidates {
    $list = @()
    $cmds = Get-Command python -All -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source
    foreach ($c in $cmds) {
        if ($c -and ($c -notmatch "WindowsApps") -and (Test-Path $c) -and ($list -notcontains $c)) {
            $list += $c
        }
    }
    $pyLauncher = (Get-Command py -ErrorAction SilentlyContinue).Source
    if ($pyLauncher) {
        $resolved = (& $pyLauncher -3 -c "import sys; print(sys.executable)" 2>$null)
        if ($resolved) {
            $r = $resolved.Trim()
            if ((Test-Path $r) -and ($list -notcontains $r)) { $list += $r }
        }
    }
    $localPys = Get-ChildItem "$env:LOCALAPPDATA\Programs\Python\Python*\python.exe" -ErrorAction SilentlyContinue |
        Sort-Object FullName -Descending | Select-Object -ExpandProperty FullName
    foreach ($lp in $localPys) {
        if ($lp -and ($list -notcontains $lp)) { $list += $lp }
    }
    return $list
}

if (-not (Test-FarmServer)) {
    $candidates = Find-PythonCandidates
    $pythonCmd = $null
    $depsOk = $false

    foreach ($cand in $candidates) {
        & $cand -c "import fastapi, uvicorn, pydantic" 2>$null | Out-Null
        if ($LASTEXITCODE -eq 0) {
            $pythonCmd = $cand
            $depsOk = $true
            break
        }
        if (-not $pythonCmd) { $pythonCmd = $cand }
    }

    if (-not $pythonCmd -or -not $depsOk) {
        $setupBat = Join-Path $ProjectDir "cai_dat_lan_dau.bat"
        if (Test-Path $setupBat) {
            Start-Process -FilePath "cmd.exe" -ArgumentList "/c `"$setupBat`"" -WorkingDirectory $ProjectDir
            exit 0
        }
        Add-Type -AssemblyName System.Windows.Forms | Out-Null
        [System.Windows.Forms.MessageBox]::Show(
            "Chưa cài Python hoặc thiếu thư viện. Vui lòng chạy 'cai_dat_lan_dau.bat'.",
            "Trang trại T&P",
            [System.Windows.Forms.MessageBoxButtons]::OK,
            [System.Windows.Forms.MessageBoxIcon]::Warning
        ) | Out-Null
        exit 1
    }

    $appScript = Join-Path $ProjectDir "app.py"
    try {
        Start-Process -FilePath $pythonCmd `
            -ArgumentList "`"$appScript`"" `
            -WorkingDirectory $ProjectDir `
            -WindowStyle Hidden `
            -RedirectStandardOutput $LogFile `
            -RedirectStandardError $ErrFile -ErrorAction Stop
    } catch {
        Add-Type -AssemblyName System.Windows.Forms | Out-Null
        [System.Windows.Forms.MessageBox]::Show(
            "Không thể khởi chạy Python ($pythonCmd). Nếu Windows báo chặn ứng dụng, vui lòng kiểm tra quyền quản trị hoặc Windows Security.",
            "Trang trại T&P",
            [System.Windows.Forms.MessageBoxButtons]::OK,
            [System.Windows.Forms.MessageBoxIcon]::Error
        ) | Out-Null
        exit 1
    }

    $started = $false
    for ($i = 0; $i -lt 25; $i++) {
        Start-Sleep -Milliseconds 400
        if (Test-FarmServer) {
            $started = $true
            break
        }
    }

    if (-not $started) {
        $errHint = ""
        if (Test-Path $ErrFile) {
            $errHint = (Get-Content -Path $ErrFile -Tail 6 -ErrorAction SilentlyContinue) -join "`n"
        }
        Add-Type -AssemblyName System.Windows.Forms | Out-Null
        [System.Windows.Forms.MessageBox]::Show(
            "Máy chủ Trang trại T&P chưa khởi động được trên cổng $Port.`n`n$errHint",
            "Trang trại T&P",
            [System.Windows.Forms.MessageBoxButtons]::OK,
            [System.Windows.Forms.MessageBoxIcon]::Warning
        ) | Out-Null
        exit 1
    }
}

Start-Process "$AppUrl/?v=6100"
