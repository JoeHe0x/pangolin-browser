@echo off
setlocal
set "NODE_OK="
where node >nul 2>nul && for /f %%v in ('node -p "process.versions.node.split('.')[0]" 2^>nul') do if %%v GEQ 24 set "NODE_OK=1"
if defined NODE_OK (
  node "%~dp0host\install.mjs" --setup
) else (
  echo Node.js 24 or newer not found; using the online installer, which downloads its own Node.js runtime...
  powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://raw.githubusercontent.com/JoeHe0x/pangolin-browser/main/install.ps1 | iex"
)
if errorlevel 1 (
  echo.
  echo Installation failed. The messages above say why.
)
pause
