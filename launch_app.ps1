# -*- coding: utf-8 -*-
# Kịch bản khởi chạy thông minh: Tự kiểm tra Server cổng 8686, bật ngầm nếu chưa chạy và mở trình duyệt ngay.

$ErrorActionPreference = "SilentlyContinue"
$ProjectDir = "i:\Quan ly vuon ca phe"
$AppUrl = "http://127.0.0.1:8686"
$HealthUrl = "$AppUrl/api/health"
$LogFile = Join-Path $ProjectDir "data\server.log"
$ErrFile = Join-Path $ProjectDir "data\server_err.log"

function Test-FarmServer {
    try {
        $resp = Invoke-WebRequest -Uri $HealthUrl -UseBasicParsing -TimeoutSec 2
        return ($resp.StatusCode -eq 200)
    } catch {
        return $false
    }
}

if (-not (Test-FarmServer)) {
    $pythonCmd = (Get-Command python -ErrorAction SilentlyContinue).Source
    if (-not $pythonCmd) {
        $pythonCmd = "$env:LOCALAPPDATA\Programs\Python\Python310\python.exe"
    }

    Start-Process -FilePath $pythonCmd `
        -ArgumentList "`"$ProjectDir\app.py`"" `
        -WorkingDirectory $ProjectDir `
        -WindowStyle Hidden `
        -RedirectStandardOutput $LogFile `
        -RedirectStandardError $ErrFile

    for ($i = 0; $i -lt 20; $i++) {
        Start-Sleep -Milliseconds 400
        if (Test-FarmServer) {
            break
        }
    }
}

Start-Process $AppUrl
