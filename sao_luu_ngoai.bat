@echo off
chcp 65001 >nul
title Sao Luu Ngoai - Trang trai T^&P
cd /d "%~dp0"
echo ======================================================
echo   SAO LUU NGOAI (OFF-SITE BACKUP) - TRANG TRAI T^&P
echo ======================================================
if "%TP_OFFSITE_BACKUP_DIR%"=="" (
  set /p TP_OFFSITE_BACKUP_DIR=Nhap duong dan thu muc sao luu ngoai (o dia khac / USB / Google Drive): 
)
if "%TP_OFFSITE_BACKUP_DIR%"=="" (
  echo Da huy vi chua nhap thu muc dich.
  pause
  exit /b 1
)
python "scripts\backup_and_restore_drill.py" --offsite-dir "%TP_OFFSITE_BACKUP_DIR%" --drill
echo.
pause
