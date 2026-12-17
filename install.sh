#!/bin/bash
# One-line install for macOS:
#   curl -fsSL https://raw.githubusercontent.com/JoeHe0x/pangolin-browser/main/install.sh | bash
# Downloads the latest release, then runs its installer (copies Pangolin to ~/Library/Application Support/PangolinBrowser
# and registers the native host for Chrome). Files fetched by curl are not quarantined, so Gatekeeper does not interfere.
set -eu

if [ "$(uname)" != "Darwin" ]; then
  echo "This script is for macOS. On Windows, use install.ps1 in PowerShell."
  exit 1
fi

# A Terminal started from Finder or an app may not have the Homebrew / nvm paths.
PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.nvm/current/bin:$PATH"

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

node_major() { node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0; }

echo "Downloading Pangolin Browser..."
curl -fsSL "https://github.com/JoeHe0x/pangolin-browser/releases/latest/download/pangolin-browser.zip" -o "$tmp/pangolin.zip"
unzip -q "$tmp/pangolin.zip" -d "$tmp/pangolin"

if command -v node >/dev/null 2>&1 && [ "$(node_major)" -ge 24 ]; then
  node_args=""
else
  echo "Node.js 24 or newer not found; downloading Node.js 24 for the host..."
  case "$(uname -m)" in
    arm64 | aarch64) arch=arm64 ;;
    x86_64 | amd64) arch=x64 ;;
    *) echo "Unsupported CPU architecture: $(uname -m)"; exit 1 ;;
  esac
  curl -fsSL https://nodejs.org/dist/latest-v24.x/SHASUMS256.txt -o "$tmp/SHASUMS256.txt"
  file=$(grep -Eo "node-v[0-9.]+-darwin-${arch}\.tar\.gz" "$tmp/SHASUMS256.txt" | head -n 1)
  curl -fsSL "https://nodejs.org/dist/latest-v24.x/$file" -o "$tmp/node.tar.gz"
  mkdir "$tmp/node"
  tar -xzf "$tmp/node.tar.gz" -C "$tmp/node" --strip-components 1
  # Installs the runtime into Pangolin's folder, so the host does not depend on Node being installed.
  node="$tmp/node/bin/node"
  node_args="--node $tmp/node"
fi

if [ -n "$node_args" ]; then
  # shellcheck disable=SC2086
  "$node" "$tmp/pangolin/host/install.mjs" --setup $node_args
else
  node "$tmp/pangolin/host/install.mjs" --setup
fi
