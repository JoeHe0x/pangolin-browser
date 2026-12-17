# Pangolin Browser: install

Requirements: Windows or macOS, Chrome, [Node.js 24+](https://nodejs.org), and Claude Code signed in on this machine. If `claude` is
installed (2.1.326+), Pangolin uses it and the installer skips the ~300 MB bundled copy; otherwise it downloads that copy.

1. Unzip this package anywhere.
2. Run the installer. It copies Pangolin to a fixed folder, installs its dependencies there (needs network;
   a few hundred MB), and registers the native host for Chrome.
   - **Windows:** double-click `install.cmd`. Installs to `%LOCALAPPDATA%\PangolinBrowser`.
   - **macOS:** double-click `install.command`. The first time macOS says it cannot verify the developer: right-click
     the file → **Open** → **Open**. Installs to `~/Library/Application Support/PangolinBrowser`. A Terminal window
     shows the progress; press Return when it finishes. (Fallback: in Terminal run `bash install.command`.)
3. In Chrome open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked**, and select the
   `extension` folder inside the install folder (the installer prints the exact path).
4. Click the Pangolin toolbar icon. The dot in the panel header turns green once the host is connected.
   Click it for versions, sign-in state and a "Copy diagnostics" button.

Chrome warns that the extension can read all sites: it needs that to read pages and take screenshots.

To remove: run `uninstall.cmd` (Windows) or `uninstall.command` (macOS), then remove the extension in `chrome://extensions`.

Problems: if the panel says the host is not installed or stopped, run the installer again. Managed (company)
Chrome can block native messaging hosts by policy; ask your administrator.
