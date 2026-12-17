@echo off
setlocal
set "NODE_OK="
where node >nul 2>nul && for /f %%v in ('node -p "process.versions.node.split('.')[0]" 2^>nul') do if %%v GEQ 24 set "NODE_OK=1"
if defined NODE_OK (
  node "%~dp0host\install.mjs" --setup
) else (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" -PackageDir "%~dp0"
)
if errorlevel 1 (
  echo.
  echo Installation failed. The messages above say why.
)
pause
