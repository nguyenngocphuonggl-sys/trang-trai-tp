@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo ============================================================
echo   TRANG TRAI T^&P - DONG GOI SACH DE CHUYEN SANG MAY KHAC
echo ============================================================
echo   (LUU Y: Neu ban muon MO UNG DUNG, hay bam "khoi_dong.bat"
echo           hoac bieu tuong xanh "Mo Trang trai T^&P"!)
echo.

echo [1/3] Tam tat server cong 8686 (neu dang chay) de chot an toan co so du lieu...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$conns = Get-NetTCPConnection -LocalPort 8686 -State Listen -ErrorAction SilentlyContinue; if($conns){ foreach($c in $conns){ try { Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue } catch {} } }" >nul 2>nul
timeout /t 1 /nobreak >nul

if exist ".env" (
  echo [1b/3] Phat hien .env — thu keo du lieu moi nhat tu Turso Cloud ve data\farm_management.db...
  python scripts\sync_db_to_turso.py --pull 2>nul
  if exist "backups\latest_turso_backup.db" (
    copy /Y "backups\latest_turso_backup.db" "data\farm_management.db" >nul
    echo       [OK] Da dong bo tu backups\latest_turso_backup.db vao data\farm_management.db!
  )
)

echo [2/3] Dang dong goi du lieu moi nhat + ma nguon thanh file ZIP...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
"$ErrorActionPreference='Stop'; ^
$root = (Get-Location).Path; ^
$expDir = Join-Path $root 'exports'; ^
if(-not (Test-Path $expDir)){ New-Item -ItemType Directory -Path $expDir -Force | Out-Null }; ^
$ts = Get-Date -Format 'yyyyMMdd_HHmm'; ^
$zipPath = Join-Path $expDir \"TrangTraiTP_Portable_$ts.zip\"; ^
$stage = Join-Path $env:TEMP \"TrangTraiTP_Stage_$ts\"; ^
if(Test-Path $stage){ Remove-Item $stage -Recurse -Force }; ^
$pkgRoot = Join-Path $stage 'TrangTraiTP'; ^
New-Item -ItemType Directory -Path $pkgRoot -Force | Out-Null; ^
$excludeDirs = @('.git', '__pycache__', '.venv', 'venv', 'exports', 'backups'); ^
Get-ChildItem -LiteralPath $root -Force | Where-Object { $excludeDirs -notcontains $_.Name } | ForEach-Object { ^
  Copy-Item -LiteralPath $_.FullName -Destination (Join-Path $pkgRoot $_.Name) -Recurse -Force ^
}; ^
Get-ChildItem -LiteralPath $pkgRoot -Recurse -Directory -Force | Where-Object { $_.Name -eq '__pycache__' } | Remove-Item -Recurse -Force; ^
Get-ChildItem -LiteralPath $pkgRoot -Recurse -File -Force | Where-Object { ($_.Extension -in '.log','.pyc','.lnk','.key','.pem','.enc') -or ($_.Name -in '.env','security.json') } | Remove-Item -Force; ^
if(Test-Path $zipPath){ Remove-Item $zipPath -Force }; ^
Compress-Archive -Path $pkgRoot -DestinationPath $zipPath -CompressionLevel Optimal -Force; ^
Remove-Item $stage -Recurse -Force; ^
$sizeMb = [Math]::Round((Get-Item $zipPath).Length / 1MB, 2); ^
Write-Host \"[OK] Da tao file nen: $zipPath ($sizeMb MB)\" -ForegroundColor Green; ^
Start-Process explorer.exe -ArgumentList \"/select,`\"$zipPath`\"\""

echo.
echo [3/3] XONG! Gui file .zip tren sang may khac:
echo       - Giai nen ra thu muc bat ky
echo       - Lan dau: bam dup "cai_dat_lan_dau.bat"
echo       - Hang ngay: bam "khoi_dong.bat" (hoac shortcut "Mo Trang trai T^&P")
echo       - Mo tren dien thoai: bam "chia_se_dien_thoai.bat"
echo       - Toan bo du lieu ban da sua (so cay, chi phi, thu hoach...) deu nam trong file .zip!
echo.
pause
