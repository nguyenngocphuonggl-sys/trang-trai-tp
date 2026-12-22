@echo off
chcp 65001 >nul
echo ==========================================================
echo   HE THONG QUAN LY TRANG TRAI THONG MINH 3D (PORT 8686)
echo   URL: http://127.0.0.1:8686
echo ==========================================================
cd /d "%~dp0"
python app.py
pause
