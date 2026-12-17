# One-line install for Windows:
#   powershell -c "irm https://raw.githubusercontent.com/JoeHe0x/pangolin-browser/main/install.ps1 | iex"
# Downloads the latest release, then runs its installer (copies Pangolin to %LOCALAPPDATA%\PangolinBrowser and registers
# the native host for Chrome). Files downloaded by PowerShell do not carry the Mark-of-the-Web, so SmartScreen stays quiet.
$ErrorActionPreference = 'Stop'

$tmp = Join-Path $env:TEMP ('pangolin-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tmp | Out-Null
try {
  Write-Host 'Downloading Pangolin Browser...'
  Invoke-WebRequest -UseBasicParsing 'https://github.com/JoeHe0x/pangolin-browser/releases/latest/download/pangolin-browser.zip' -OutFile (Join-Path $tmp 'pangolin.zip')
  Expand-Archive -Path (Join-Path $tmp 'pangolin.zip') -DestinationPath (Join-Path $tmp 'package')

  $systemNode = Get-Command node -ErrorAction SilentlyContinue
  $major = 0
  if ($systemNode) { try { $major = [int](& $systemNode.Source -p 'process.versions.node.split(".")[0]' 2>$null) } catch { $major = 0 } }
  if ($major -ge 24) {
    $node = $systemNode.Source
  } else {
    Write-Host 'Node.js 24 or newer not found; downloading Node.js 24 for the host...'
    if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { $arch = 'arm64' } else { $arch = 'x64' }
    $dist = 'https://nodejs.org/dist/latest-v24.x'
    $sums = (Invoke-WebRequest -UseBasicParsing "$dist/SHASUMS256.txt").Content
    $file = [regex]::Match($sums, "node-v[\d.]+-win-$arch\.zip").Value
    Invoke-WebRequest -UseBasicParsing "$dist/$file" -OutFile (Join-Path $tmp 'node.zip')
    Expand-Archive -Path (Join-Path $tmp 'node.zip') -DestinationPath (Join-Path $tmp 'node')
    # Installs the runtime into Pangolin's folder, so the host does not depend on Node being installed.
    $nodeDir = Join-Path $tmp ('node\' + [IO.Path]::GetFileNameWithoutExtension($file))
    $node = Join-Path $nodeDir 'node.exe'
    & $node (Join-Path $tmp 'package\host\install.mjs') --setup --node $nodeDir
  } else {
    & $node (Join-Path $tmp 'package\host\install.mjs') --setup
  }
  if ($LASTEXITCODE -ne 0) { throw "Installer failed with exit code $LASTEXITCODE." }
} finally {
  Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
}
