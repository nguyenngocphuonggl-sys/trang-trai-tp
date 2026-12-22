@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo ========================================================
echo   TRANG TRAI T^&P - CAI DAT LAN DAU TREN MAY TINH MOI
echo ========================================================
echo.

where python >nul 2>nul
if %errorlevel%==0 (
    set "PY_CMD=python"
) else (
    where py >nul 2>nul
    if %errorlevel%==0 (
        set "PY_CMD=py -3"
    ) else (
        echo [LOI] Chua tim thay Python 3.10+ tren may tinh nay!
        echo Vui long tai va cai dat tai: https://www.python.org/downloads/
        echo (Luu y tick vao o "Add Python to PATH" khi cai dat)
        echo.
        pause
        exit /b 1
    )
)

echo [1/3] Kiem tra phien ban Python...
%PY_CMD% --version
echo.

echo [2/3] Dang cai dat cac thu vien bat buoc tu requirements.txt...
%PY_CMD% -m pip install --upgrade pip >nul 2>nul
%PY_CMD% -m pip install -r "%~dp0requirements.txt"
if errorlevel 1 (
    echo [LOI] Cai dat thu vien that bai. Kiem tra ket noi Internet va thu lai!
    pause
    exit /b 1
)
echo.

echo [3/3] Ban co muon tao nut tat (Shortcut) ngoai man hinh Desktop khong?
set /p CREATE_LNK="Nhap Y de tao, Enter de bo qua: "
if /i "%CREATE_LNK%"=="Y" (
    powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0create_desktop_shortcut.ps1"
)

echo.
echo [HOAN TAT] Da san sang! Chay file "khoi_dong.bat" de su dung ngay.
echo            Hoac chay "chia_se_dien_thoai.bat" de mo tren dien thoai.
pause
