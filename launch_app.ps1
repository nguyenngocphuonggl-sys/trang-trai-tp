# -*- coding: utf-8 -*-
# Kịch bản khởi chạy di động (không gán cứng ổ đĩa):
# Tự kiểm tra Server cổng 8686, bật ngầm nếu chưa chạy và mở trình duyệt ngay.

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

function Find-PythonExe {
    $cmd = (Get-Command python -ErrorAction SilentlyContinue).Source
    if ($cmd) { return $cmd }
    $pyLauncher = (Get-Command py -ErrorAction SilentlyContinue).Source
    if ($pyLauncher) {
        $resolved = (& $pyLauncher -3 -c "import sys; print(sys.executable)" 2>$null)
        if ($resolved -and (Test-Path $resolved)) { return $resolved.Trim() }
    }
    $localPy = Get-ChildItem "$env:LOCALAPPDATA\Programs\Python\Python*\python.exe" -ErrorAction SilentlyContinue |
        Sort-Object FullName -Descending | Select-Object -First 1
    if ($localPy) { return $localPy.FullName }
    return $null
}

if (-not (Test-FarmServer)) {
    $pythonCmd = Find-PythonExe
    if (-not $pythonCmd) {
        Add-Type -AssemblyName System.Windows.Forms | Out-Null
        [System.Windows.Forms.MessageBox]::Show(
            "Chưa tìm thấy Python trên máy tính. Vui lòng chạy file 'cai_dat_lan_dau.bat' hoặc cài Python 3.10+ (tick Add Python to PATH).",
            "Trang trại T&P",
            [System.Windows.Forms.MessageBoxButtons]::OK,
            [System.Windows.Forms.MessageBoxIcon]::Warning
        ) | Out-Null
        exit 1
    }

    $appScript = Join-Path $ProjectDir "app.py"
    Start-Process -FilePath $pythonCmd `
        -ArgumentList "`"$appScript`"" `
        -WorkingDirectory $ProjectDir `
        -WindowStyle Hidden `
        -RedirectStandardOutput $LogFile `
        -RedirectStandardError $ErrFile

    for ($i = 0; $i -lt 25; $i++) {
        Start-Sleep -Milliseconds 400
        if (Test-FarmServer) {
            break
        }
    }
}

Start-Process $AppUrl
