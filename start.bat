@echo off
setlocal
cd /d "%~dp0"
echo ============================================
echo   LASERLAB 3D  -  local server
echo   http://127.0.0.1:8000
echo   Press Ctrl+C to stop.
echo ============================================
start "" "http://127.0.0.1:8000"
python serve.py 8000
endlocal
