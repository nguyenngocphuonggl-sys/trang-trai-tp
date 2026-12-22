@echo off
chcp 65001 >nul
cd /d "%~dp0"

set "HOST=0.0.0.0"
if "%PORT%"=="" set "PORT=8686"

echo ============================================================
echo   TRANG TRAI T^&P - CHIA SE TRUY CAP TU DIEN THOAI / LAN
echo ============================================================
echo.
set /p APP_PIN="Nhap ma PIN bao ve (khuyen nghi 4-6 so, Enter neu bo qua): "
if not "%APP_PIN%"=="" (
    echo [BAO MAT] Da bat khoa ma PIN cho phien chia se nay.
) else (
    echo [CANH BAO] Khong dat ma PIN. Chi nen dung trong mang WiFi noi bo tin cay!
)
echo.
echo Dia chi mo tren dien thoai (cung mang WiFi/LAN):
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /i "IPv4"') do (
    for /f "tokens=*" %%b in ("%%a") do echo    http://%%b:%PORT%
)
echo.
echo (Neu muon gui link qua 4G/5G tu xa, mo them cua so CMD khac va chay:
echo   cloudflared tunnel --url http://127.0.0.1:%PORT%
echo  va nho DAT MA PIN o tren de bao mat du lieu!)
echo.
echo Nhan Ctrl+C de tat chia se.
echo ============================================================

where python >nul 2>nul
if %errorlevel%==0 (
    python "%~dp0app.py"
) else (
    py -3 "%~dp0app.py"
)
pause
