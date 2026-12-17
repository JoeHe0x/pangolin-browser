#!/bin/bash
# One-line install for macOS:
#   curl -fsSL https://raw.githubusercontent.com/JoeHe0x/pangolin-browser/main/install.sh | bash
# Downloads the latest release, then runs its installer (copies Pangolin to ~/Library/Application Support/PangolinBrowser
# and registers the native host for Chrome). Files fetched by curl are not quarantined, so Gatekeeper does not interfere.
set -eu

if [ "$(uname)" != "Darwin" ]; then
  echo "This script is for macOS. On Windows, use install.cmd from the release package."
  exit 1
fi

# A Terminal started from Finder or an app may not have the Homebrew / nvm paths.
PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.nvm/current/bin:$PATH"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 24 or newer is required. Install it from https://nodejs.org and run this again."
  exit 1
fi

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

echo "Downloading Pangolin Browser..."
curl -fsSL "https://github.com/JoeHe0x/pangolin-browser/releases/latest/download/pangolin-browser.zip" -o "$tmp/pangolin.zip"
unzip -q "$tmp/pangolin.zip" -d "$tmp/pangolin"
node "$tmp/pangolin/host/install.mjs" --setup
