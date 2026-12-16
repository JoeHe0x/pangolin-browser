@echo off
setlocal
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 24 or newer is required. Install it from https://nodejs.org and run this again.
  pause
  exit /b 1
)
node "%~dp0host\install.mjs" --setup
if errorlevel 1 (
  echo.
  echo Installation failed. The messages above say why.
)
pause
