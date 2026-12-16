@echo off
setlocal
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is required to run the uninstaller.
  pause
  exit /b 1
)
node "%~dp0host\install.mjs" --uninstall --purge
echo.
echo Remove the extension itself in chrome://extensions.
pause
