@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo ============================================================
echo   TRANG TRAI T^&P - CAI DAT TU DONG TREN MAY TINH MOI
echo ============================================================
echo.

call :FIND_PYTHON
if not defined PY_EXE (
    echo [1/4] Chua tim thay Python tren may tinh nay.
    echo       Dang tu dong tai va cai dat Python 3.12...
    echo.

    where winget >nul 2>nul
    if %errorlevel%==0 (
        winget install -e --id Python.Python.3.12 --scope user --silent --accept-package-agreements --accept-source-agreements
    ) else (
        echo [THONG BAO] May khong co winget. Dang tai bo cai Python chinh thuc...
        powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $url='https://www.python.org/ftp/python/3.12.8/python-3.12.8-amd64.exe'; $out=Join-Path $env:TEMP 'python-3.12.8-amd64.exe'; Invoke-WebRequest -Uri $url -OutFile $out -UseBasicParsing; Start-Process -FilePath $out -ArgumentList '/quiet InstallAllUsers=0 PrependPath=1 Include_test=0 Include_pip=1' -Wait; Remove-Item $out -Force -ErrorAction SilentlyContinue"
    )

    call :FIND_PYTHON
    if not defined PY_EXE (
        echo.
        echo [CANH BAO] Chua the tu dong cai Python.
        echo            Dang mo trang tai Python chinh thuc de ban cai thu cong.
        echo            Luu y TICK vao "Add Python to PATH" roi chay lai file nay!
        start https://www.python.org/downloads/
        pause
        exit /b 1
    )
)

echo [1/4] Da san sang Python: %PY_EXE%
"%PY_EXE%" --version
if errorlevel 1 (
    echo.
    echo [LOI] Khong chay duoc python.exe!
    echo       Neu Windows hien hop thoai "Ung dung nay vua bi chan de bao ve ban",
    echo       vui long lien he quan tri vien may tinh hoac kiem tra Windows Security / Smart App Control.
    pause
    exit /b 1
)
echo.

echo [2/4] Kiem tra va cai dat thu vien: fastapi, uvicorn, pydantic, cryptography...
"%PY_EXE%" -c "import fastapi, uvicorn, pydantic, cryptography" >nul 2>nul
if %errorlevel%==0 (
    echo       Thu vien da co san, khong can cai lai!
    goto :SKIP_PIP
)

REM Kiem tra pip co bi loi/hong khong (KHONG tu y chay "pip install --upgrade pip" ngam de tranh hong pip!)
"%PY_EXE%" -m pip --version >nul 2>nul
if errorlevel 1 (
    echo       [PHAT HIEN] Cong cu pip tren may nay dang bi loi - vi du thieu BuildBackendWarning.
    echo       Dang tu dong sua chua pip...
    "%PY_EXE%" -m ensurepip --upgrade --default-pip >nul 2>nul
    "%PY_EXE%" -m pip --version >nul 2>nul
    if errorlevel 1 (
        echo       Dang tai bo sua pip chinh thuc get-pip.py...
        powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $gp=Join-Path $env:TEMP 'get-pip.py'; Invoke-WebRequest -Uri 'https://bootstrap.pypa.io/get-pip.py' -OutFile $gp -UseBasicParsing; & '%PY_EXE%' $gp --force-reinstall --no-warn-script-location; Remove-Item $gp -Force -ErrorAction SilentlyContinue"
    )
    "%PY_EXE%" -m pip --version >nul 2>nul
    if errorlevel 1 (
        echo.
        echo [LOI] Khong sua duoc pip tren ban Python hien tai!
        echo       Giai phap nhanh: Go cai dat Python cu trong Settings -^> Apps,
        echo       sau do cai lai Python 3.12 tu https://www.python.org/downloads/
        echo       - Nho tick "Add Python to PATH" roi chay lai file nay.
        pause
        exit /b 1
    )
    echo       [OK] Da sua chua pip thanh cong!
)

"%PY_EXE%" -m pip install --no-warn-script-location -r "%~dp0requirements.txt"
if errorlevel 1 (
    echo.
    echo [THU LAI] Dang thu sua pip bang get-pip.py va cai lai thu vien...
    powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $gp=Join-Path $env:TEMP 'get-pip.py'; Invoke-WebRequest -Uri 'https://bootstrap.pypa.io/get-pip.py' -OutFile $gp -UseBasicParsing; & '%PY_EXE%' $gp --force-reinstall --no-warn-script-location; Remove-Item $gp -Force -ErrorAction SilentlyContinue"
    "%PY_EXE%" -m pip install --no-warn-script-location -r "%~dp0requirements.txt"
    if errorlevel 1 (
        echo.
        echo [LOI] Cai dat thu vien that bai!
        echo       Kiem tra ket noi Internet, hoac cai lai Python 3.12 sach roi thu lai.
        pause
        exit /b 1
    )
)

:SKIP_PIP
echo.

echo [3/4] Tao nut tat (Shortcut) "Trang trai T^&P" ngoai Desktop ^& trong thu muc...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0create_desktop_shortcut.ps1"
echo.

echo [4/4] Cai dat hoan tat! Khoi dong Trang trai T^&P ngay bay gio?
set /p RUN_NOW="Nhan Enter (hoac Y) de mo ung dung ngay, N de thoat: "
if /i not "%RUN_NOW%"=="N" (
    powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0launch_app.ps1"
)
exit /b 0

:FIND_PYTHON
set "PY_EXE="
where python >nul 2>nul
if %errorlevel%==0 (
    for /f "delims=" %%p in ('where python 2^>nul') do (
        echo %%p | findstr /i "WindowsApps" >nul
        if errorlevel 1 (
            set "PY_EXE=%%p"
            goto :EOF
        )
    )
)
where py >nul 2>nul
if %errorlevel%==0 (
    for /f "delims=" %%p in ('py -3 -c "import sys; print(sys.executable)" 2^>nul') do (
        if exist "%%p" (
            set "PY_EXE=%%p"
            goto :EOF
        )
    )
)
for /f "delims=" %%p in ('powershell -NoProfile -Command "$f = Get-ChildItem \"$env:LOCALAPPDATA\Programs\Python\Python*\python.exe\" -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | Select-Object -First 1; if($f){$f.FullName}"') do (
    if exist "%%p" (
        set "PY_EXE=%%p"
        goto :EOF
    )
)
goto :EOF
