#!/bin/sh
cd "$(dirname "$0")" || exit 1
PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.nvm/current/bin:$PATH"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is required to run the uninstaller."
  printf "Press Return to close..."; read _
  exit 1
fi
node host/install.mjs --uninstall --purge
echo
echo "Remove the extension itself in chrome://extensions."
printf "Press Return to close..."; read _
