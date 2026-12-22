# Pangolin Browser

A thin Chrome side-panel skin for your local coding agent. The agent loop, sessions, skills, and MCP
servers stay in Claude Code; this project provides the browser UI and a bridge.

```text
Side Panel (Svelte 5 + Tailwind 4) ── Native Messaging ──> host/host.mjs ── Agent SDK ──> Claude Code
```

Status: locally usable on Windows and macOS.

- **Chat:** streamed Markdown replies, collapsible thinking, and a turn view ("Worked for 12s") that folds
  each turn's steps. Messages sent during a run queue up; a failed turn can be retried and an earlier
  prompt edited and resent (the chat forks from there). Find in chat (Ctrl/Cmd+F), a "New messages" pill,
  page-based suggestions on the empty screen, and copy on replies.
- **Sessions:** a history list that resumes past chats, renames them, or removes them from the list
  (Claude's own session file is kept). The extension keeps only ids, titles and times; the content comes
  from Claude's own session files.
- **Window modes:** Settings → Window switches between the side panel, a floating window inside the page, and a
  standalone window. The standalone window is a browser window of its own that does not belong to any tab: it
  follows the active tab of the browser window you used last, and clicking the toolbar icon again brings it
  forward. It is an ordinary window, so the browser window can cover it. Alt+P does the same as clicking the
  toolbar icon (change it at `chrome://extensions/shortcuts`).
- **Multiple tabs:** every floating chat window shares one live host connection, so switching tabs keeps
  streaming replies, permission cards and queued messages in sync instead of showing a stale copy.
- **Composer:** image and text attachments (button, paste, drag), shared tabs (the active tab is shared
  by default; the + menu, the tab chip or `@` adds other open tabs' text), `/` for the local Claude Code's
  commands and skills, an element picker, and a model and effort picker. Tabs showing a browser error page
  are flagged instead of being read.
- **Browser tools:** `get_page`, `snapshot` (a text list of the page's interactive elements with `@eN` refs that
  `click`, `type` and `select` accept; the agent is steered to it and `get_page` before the token-heavy `screenshot`),
  `screenshot`, `find_elements`, `get_ax_tree`, `wait` and
  `wait_for_element` run without asking; `scroll_page`, `click`, `type`, `select`, `navigate`, `list_tabs`, `open_tab`,
  `close_tab`, `read_console_messages`, `network_recent`, `manage_bookmarks`, `browse_history` and `evaluate`
  (JavaScript in the page, confirmed every time, never "allow for this chat") ask first. They act on the
  working tab (the tab shared when a prompt is sent; `open_tab` opens a background tab in a "Pangolin" tab group and makes it the working tab; `navigate` on a tab outside that group opens a new one instead of replacing the user's page) and run in the
  Side Panel; the host registers them with the Agent SDK as an in-process MCP server. `get_ax_tree`,
  `read_console_messages` and `evaluate` attach Chrome's debugger for the call and keep it a few seconds after the last one, so Chrome briefly shows its
  "debugging this browser" bar. Every other tool, including those of the MCP servers Claude Code already has, asks for confirmation in the
  panel (unless your own Claude settings allow it) and shows up in the chat as a trace row. Skills are
  available too.
- **Permissions:** permission rules and mode come from your Claude Code settings (`~/.claude/settings.json` and the
  project's `.claude/settings*.json`). Read-only browser tools run without asking; every other tool asks in the panel
  unless Claude's `permissions.allow` rules allow it. Setting `"permissions": { "defaultMode": "bypassPermissions" }`
  in your user settings turns on full access: Claude Code's default built-in tools (including Bash) become available
  and actions skip the confirmation card (except explicit deny rules); the panel shows a warning while it is on.
  The permission-mode dropdown in the composer changes that Claude Code `permissions.defaultMode` setting for you.
- **Project folder:** the picker at the left of the header chooses the folder Claude Code runs in (default: your home
  folder). The host opens the system folder dialog, since a browser extension cannot see absolute paths. Each chat
  remembers its folder; the Extensions page, project skills and slash commands follow it. Claude Code loads that
  folder's own `.mcp.json`, settings, hooks and skills, so only choose folders you trust.
- **Extensions:** a configuration page (the blocks icon in the header) lists and manages the local Claude
  Code's MCP servers, skills and installed plugins, with search and grouping by scope. MCP servers can be added, edited, deleted,
  enabled or disabled across user, project and local scopes, and each row shows whether the server actually
  connects and which tools it offers. The add/edit form has a Test connection button that starts the unsaved
  server on its own. Each tool of a connected server can be set to Default, Always allow or Always ask; that writes
  a rule to Claude's own permission settings, and Always allow skips the confirmation card for that tool. Skills
  can be installed by pasting a `SKILL.md` or choosing a folder, read in the page,
  edited (`SKILL.md` only), toggled or deleted. Installed marketplace plugins are listed with their description,
  version, author and install scope, and can be enabled or disabled (installing and removing them stays in Claude
  Code). Every write goes through the host, shows a redacted diff first,
  and is applied only after confirmation. Secret env/header values are never sent back to the panel; leaving a
  secret field blank while editing keeps the saved value.
- **Settings:** the status dot in the header opens host and Claude Code versions, sign-in state, a "Copy
  diagnostics" button, a light/dark/system theme switch and an English/中文 switch.

Reading pages and taking screenshots need access to all sites (`<all_urls>`), so Chrome warns about it at
install time.

## Run it

Requires Node.js 24 (source installs only), Chrome, and a signed-in Claude Code (`claude`) on this machine. The host uses that
`claude` (version 2.1.326 or newer); without one it falls back to the copy bundled with the Agent SDK (~300 MB). Source installs work on
Windows and macOS.

```bash
npm install
npm run host:install   # registers the native host for Chrome (Windows registry / macOS NativeMessagingHosts, current user)
npm run build          # outputs .output/chrome-mv3
```

Open `chrome://extensions`, enable Developer mode, choose **Load unpacked**, and select
`.output/chrome-mv3`. Click the toolbar icon to open the side panel; the dot in the header turns green
once the host connects.

The extension ID is fixed by the public key in `extension-key.json`, so the host manifest's
`allowed_origins` matches without extra steps. Remove the registration with `npm run host:uninstall`.

## Install

Requirements: Chrome on Windows or macOS, and Claude Code signed in on the same machine. Node.js 24+ is used if
already installed; otherwise the installer downloads Node 24 into Pangolin's folder.

**macOS**

1. In Terminal, run:
   ```bash
   curl -fsSL https://raw.githubusercontent.com/JoeHe0x/pangolin-browser/main/install.sh | bash
   ```
   It downloads the latest release, copies Pangolin to `~/Library/Application Support/PangolinBrowser`, installs
   dependencies, and registers the native host.
2. Open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked**, and select
   `~/Library/Application Support/PangolinBrowser/extension`.
3. Click the Pangolin toolbar icon; the dot in the panel header turns green once the host is connected.

**Windows**

1. Either run this one-liner in PowerShell:
   ```powershell
   powershell -c "irm https://raw.githubusercontent.com/JoeHe0x/pangolin-browser/main/install.ps1 | iex"
   ```
   or download [`pangolin-browser.zip`](https://github.com/JoeHe0x/pangolin-browser/releases/latest/download/pangolin-browser.zip)
   ([release page](https://github.com/JoeHe0x/pangolin-browser/releases/tag/v0.1.4)), unzip it, and double-click
   `install.cmd`. Either way Pangolin is copied to `%LOCALAPPDATA%\PangolinBrowser`, dependencies are installed, and
   the native host is registered. If Windows Defender blocks the one-liner (its ClickFix heuristic flags
   `irm ... | iex` command lines), use the zip instead.
2. Open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked**, and select
   `%LOCALAPPDATA%\PangolinBrowser\extension`.
3. Click the Pangolin toolbar icon; the dot in the panel header turns green once the host is connected.

To publish a release: `npm run package`, copy `release/pangolin-browser-<version>.zip` to `release/pangolin-browser.zip`,
then `gh release create v<version> release/pangolin-browser.zip` (or `gh release upload`).

## Build a release package

`npm run package` builds the extension and writes `release/pangolin-browser-<version>.zip` (see `INSTALL.md` inside the
package for the manual install steps). Set `PANGOLIN_DIR` to install somewhere else.

## Layout

| Path | Role |
| --- | --- |
| `entrypoints/sidepanel/` | Svelte UI |
| `lib/theme/` | Design tokens and base styles copied from zuri-agent (Apache-2.0); `theme.css` maps them to Tailwind |
| `lib/components/` | Chat UI pieces: turns and their rows (user, assistant, thinking, tool, MCP), composer and its menu, shared tabs, page suggestions, session list, find bar, skills and MCP configuration page and forms, diagnostics and settings, permission card, welcome, error notice |
| `lib/components/ui/` | shadcn-svelte components (vendored, generated by `npx shadcn-svelte add <name>`; config in `components.json`) |
| `lib/host.svelte.ts` | Side Panel connection to the host: messages, queue, shared tabs, sessions; drops events from obsolete runs |
| `lib/turns.ts`, `lib/sessions.svelte.ts`, `lib/attachments.ts` | Turn grouping, the extension's session records, attachment and tab reading |
| `lib/i18n.svelte.ts`, `lib/locales/`, `lib/appearance.svelte.ts` | `t()` with English as the key, the Chinese dictionary, theme and language preferences |
| `lib/protocol.ts` | Message types shared with the host |
| `lib/page-tools.ts` | Runs the browser tools on the working tab (the tab shared when a prompt is sent) |
| `lib/element-picker.ts` | Injects the element picker into the active tab and returns the chosen element |
| `entrypoints/page-reader.content.ts` | Injected on demand; extracts the main text with Readability |
| `host/host.mjs` | Native messaging host; drives Claude Code through the Agent SDK |
| `host/config.mjs` | Reads and writes Claude Code's skill/MCP/plugin configuration files with diff preview and secret redaction; also reads a skill's `SKILL.md` and builds the config for a connection test |
| `host/install.mjs` | Registers or removes the host on Windows and macOS; `--setup` is the packaged install (Windows) |
| `scripts/package.mjs` | Assembles the release zip (templates in `scripts/package/`) |

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | WXT dev build with reload |
| `npm run build` | Production build |
| `npm run package` | Build and zip a Windows release package into `release/` |
| `npm run typecheck` | Type-check the extension and Svelte components (`svelte-check`) |

TypeScript is pinned to 6.x because `svelte-check` does not yet support 7.0.
