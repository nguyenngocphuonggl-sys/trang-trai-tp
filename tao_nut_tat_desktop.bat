@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ============================================================
echo   TAO NUT TAT "TRANG TRAI T^&P" RA DESKTOP ^& THU MUC NAY
echo ============================================================
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0create_desktop_shortcut.ps1"
echo.
echo [XONG] Ban co the bam dup vao bieu tuong xanh:
echo        - "Trang trai T^&P" ngoai man hinh Desktop
echo        - Hoac "Mo Trang trai T^&P" ngay trong thu muc nay
echo        de khoi dong he thong!
echo.
pause
