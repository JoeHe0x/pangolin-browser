#!/bin/sh
cd "$(dirname "$0")" || exit 1
# Chrome-launched hosts and Finder-launched scripts do not get the shell PATH; pick up common Node locations.
PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.nvm/current/bin:$PATH"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 24 or newer is required. Install it from https://nodejs.org and run this again."
  printf "Press Return to close..."; read _
  exit 1
fi
node host/install.mjs --setup || { echo; echo "Installation failed. The messages above say why."; }
printf "Press Return to close..."; read _
