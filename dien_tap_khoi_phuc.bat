@echo off
chcp 65001 >nul
title Dien Tap Khoi Phuc - Trang trai T^&P
cd /d "%~dp0"
echo ======================================================
echo   DIEN TAP KHOI PHUC AN TOAN (DB TAM) - TRANG TRAI T^&P
echo ======================================================
python "scripts\backup_and_restore_drill.py" --drill
echo.
pause
