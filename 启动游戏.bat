@echo off
title Breach Point
cd /d "%~dp0"

echo ============================================
echo   Breach Point - Tactical FPS Prototype
echo   Starting server...
echo ============================================

REM Kill any existing process on port 3000
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":3000"') do (
    taskkill /f /pid %%a >nul 2>&1
)
timeout /t 2 /nobreak >nul

REM Start server in a new window
start "BreachPoint Server" /MIN cmd /c "cd /d "%~dp0" && node server.js"

REM Wait for server to be ready
echo Waiting for server to start...
:waitloop
timeout /t 1 /nobreak >nul
curl -s -o NUL http://localhost:3000/ 2>nul
if %errorlevel% neq 0 goto waitloop

echo Server is ready!
start http://localhost:3000

echo.
echo ============================================
echo   Game opened in browser
echo   http://localhost:3000
echo.
echo   Close this window to stop the server
echo ============================================
pause

REM Cleanup: kill server on port 3000
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":3000.*LISTENING"') do (
    taskkill /f /pid %%a >nul 2>&1
)
