# Pangolin Browser: install

Requirements: Windows or macOS, Chrome, and Claude Code signed in on this machine. Node.js 24+ is used if already
installed; otherwise the installer downloads Node 24 into Pangolin's folder. If `claude` is
installed (2.1.326+), Pangolin uses it and the installer skips the ~300 MB bundled copy; otherwise it downloads that copy.

1. Unzip this package anywhere.
2. Run the installer. It copies Pangolin to a fixed folder, installs its dependencies there (needs network;
   a few hundred MB), and registers the native host for Chrome.
   - **Windows:** double-click `install.cmd`. Installs to `%LOCALAPPDATA%\PangolinBrowser` and downloads Node 24 if
     no Node 24+ is installed.
   - **macOS:** in Terminal run `bash ` followed by the path of `install.command` (drag the file into the window).
     Installs to `~/Library/Application Support/PangolinBrowser`. Double-clicking works too, but the first time macOS
     blocks it: right-click the file → **Open** → **Open**.
3. In Chrome open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked**, and select the
   `extension` folder inside the install folder (the installer prints the exact path).
4. Click the Pangolin toolbar icon. The dot in the panel header turns green once the host is connected.
   Click it for versions, sign-in state and a "Copy diagnostics" button.

Chrome warns that the extension can read all sites: it needs that to read pages and take screenshots.

To remove: run `uninstall.cmd` (Windows) or `uninstall.command` (macOS), then remove the extension in `chrome://extensions`.

macOS shortcut: instead of this package you can run
`curl -fsSL https://raw.githubusercontent.com/JoeHe0x/pangolin-browser/main/install.sh | bash` in Terminal; it downloads
the latest release and runs the same installer.

Problems: if the panel says the host is not installed or stopped, run the installer again. Managed (company)
Chrome can block native messaging hosts by policy; ask your administrator.
