# Pangolin Browser: install

Requirements: Windows, Chrome, [Node.js 24+](https://nodejs.org), and Claude Code signed in on this machine.

1. Unzip this package anywhere.
2. Double-click `install.cmd`. It copies Pangolin to `%LOCALAPPDATA%\PangolinBrowser`, installs its
   dependencies there (needs network; a few hundred MB), and registers the native host for Chrome.
3. In Chrome open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked**, and select
   `%LOCALAPPDATA%\PangolinBrowser\extension`.
4. Click the Pangolin toolbar icon. The dot in the panel header turns green once the host is connected.
   Click it for versions, sign-in state and a "Copy diagnostics" button.

Chrome warns that the extension can read all sites: it needs that to read pages and take screenshots.

To remove: run `uninstall.cmd`, then remove the extension in `chrome://extensions`.

Problems: if the panel says the host is not installed or stopped, run `install.cmd` again. Managed (company)
Chrome can block native messaging hosts by policy; ask your administrator.
