@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo =================================================================
echo   TRANG TRAI T^&P - TU DONG SAO LUU TURSO CLOUD VE MAY TINH
echo =================================================================
echo.
echo   Chon thao tac:
echo     [1] Bat tu dong sao luu moi khi du lieu thay doi (khi mo may)
echo     [2] Chay kiem tra ^& sao luu 1 lan ngay bay gio
echo     [3] Tat tu dong sao luu (go lich Windows Task Scheduler)
echo.
set /p CHOICE="Nhap lua chon (1/2/3, mac dinh 1): "
if "%CHOICE%"=="" set "CHOICE=1"

if "%CHOICE%"=="2" (
    python "%~dp0scripts\auto_backup_watcher.py" --once
    echo.
    pause
    exit /b 0
)

if "%CHOICE%"=="3" (
    schtasks /Delete /TN "TrangTraiTP_AutoBackup" /F >nul 2>nul
    echo [OK] Da go lich tu dong sao luu "TrangTraiTP_AutoBackup".
    pause
    exit /b 0
)

powershell -NoProfile -ExecutionPolicy Bypass -Command "$root = (Get-Location).Path; $vbs = Join-Path $root 'scripts\run_watcher_hidden.vbs'; $action = New-ScheduledTaskAction -Execute 'wscript.exe' -Argument ('\"' + $vbs + '\"') -WorkingDirectory $root; $trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME; $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit ([TimeSpan]::Zero); Register-ScheduledTask -TaskName 'TrangTraiTP_AutoBackup' -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null; Start-ScheduledTask -TaskName 'TrangTraiTP_AutoBackup'"
if %errorlevel%==0 (
    echo [OK] Da cai lich tu dong khoi dong ngam khi dang nhap Windows!
    echo [OK] Da bat ngay watcher chay ngam (kiem tra moi 60 giay, khong hien cua so den).
    echo      File sao luu luu tai: backups\turso_backup_YYYYMMDD_HHMMSS.db
    echo      Nhat ky hoat dong:    backups\auto_backup.log
) else (
    echo [LOI] Khong tao duoc lich Task Scheduler. Hay thu chay bang quyen Administrator.
)
echo.
pause
