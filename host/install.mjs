// Registers (or removes) the native messaging host for Chrome on Windows and macOS.
//   npm run host:install                 register the host in this folder (development)
//   npm run host:uninstall               remove the registration
//   node host/install.mjs --setup        packaged install: copy to %LOCALAPPDATA%\PangolinBrowser (Windows) or
//                                        ~/Library/Application Support/PangolinBrowser (macOS), install
//                                        dependencies there, register from there
//   ... --setup --node <dir>             also copy this Node distribution (downloaded by install.sh / install.ps1 when the
//                                        machine has no Node 24+) into the install folder and run the host with it
//   node host/install.mjs --uninstall --purge   also delete the packaged install folder
import { execFileSync, execSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findLocalClaude } from './claude-local.mjs';

const HOST_NAME = 'com.pangolin.browser';
const MIN_NODE = 24;
const here = dirname(fileURLToPath(import.meta.url));
const sourceRoot = resolve(here, '..');
const argv = process.argv.slice(2);
const args = new Set(argv);
const nodeArg = argv.includes('--node') ? argv[argv.indexOf('--node') + 1] : null;
const isWindows = process.platform === 'win32';
const isMac = process.platform === 'darwin';

if (!isWindows && !isMac) {
  console.error('The installer supports Windows and macOS only.');
  process.exit(1);
}

const installDir = isWindows
  ? process.env.PANGOLIN_DIR ?? join(process.env.LOCALAPPDATA ?? join(process.env.USERPROFILE ?? '', 'AppData', 'Local'), 'PangolinBrowser')
  : process.env.PANGOLIN_DIR ?? join(homedir(), 'Library', 'Application Support', 'PangolinBrowser');
const regKey = `HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\${HOST_NAME}`;
const macManifestDir = join(homedir(), 'Library', 'Application Support', 'Google', 'Chrome', 'NativeMessagingHosts');
const macManifestPath = join(macManifestDir, `${HOST_NAME}.json`);

/** Quote a value for a POSIX shell script. */
function shQuote(value) {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

const nodeIn = (dir) => join(dir, isWindows ? 'node.exe' : join('bin', 'node'));

/** The Node binary that runs the host: the copied runtime if there is one, else the Node running the installer. */
function resolveNode() {
  let runtimeDir = null;
  let nodePath = null;
  if (nodeArg) {
    // One folder per Node version: a running host locks its node.exe on Windows (EPERM), so an old copy cannot always be replaced.
    let version = '';
    try {
      version = execFileSync(nodeIn(nodeArg), ['-p', 'process.versions.node'], { encoding: 'utf8', windowsHide: true }).trim();
    } catch {}
    runtimeDir = join(installDir, version ? `runtime-${version}` : 'runtime');
    if (!existsSync(nodeIn(runtimeDir))) {
      rmSync(runtimeDir, { recursive: true, force: true });
      cpSync(nodeArg, runtimeDir, { recursive: true, force: true });
    }
    nodePath = nodeIn(runtimeDir);
    for (const old of readdirSync(installDir)) {
      if (old === 'runtime' || /^runtime-/.test(old)) {
        if (join(installDir, old) === runtimeDir) continue;
        try { rmSync(join(installDir, old), { recursive: true, force: true }); } catch {} // locked by a running host: left for next time
      }
    }
  } else {
    // process.execPath resolves symlinks, which yields Homebrew's versioned Cellar path; use its stable bin symlink instead.
    const cellar = isMac && process.execPath.match(/^(.*)\/Cellar\/[^/]+\/[^/]+\/bin\/node$/);
    nodePath = cellar ? `${cellar[1]}/bin/node` : process.execPath;
  }
  return { nodePath, runtimeDir };
}

/** Write the host manifest and launcher next to `root`'s host, then make Chrome find it. */
function register(root, nodePath = resolveNode().nodePath) {
  const { id } = JSON.parse(readFileSync(join(root, 'extension-key.json'), 'utf8'));
  const manifestPath = isMac ? macManifestPath : join(root, 'host', `${HOST_NAME}.json`);
  const launcherPath = isMac ? join(root, 'host', 'host.sh') : join(root, 'host', 'host.cmd');

  if (isMac) {
    // Chrome starts the host without the shell PATH, so point at the Node binary directly.
    writeFileSync(
      launcherPath,
      // Chrome gives the host a minimal PATH. Ask the user's login shell for theirs (Homebrew, nvm, ...) on every start, so
      // MCP servers that use npx, uvx, ... work however the installer was launched. stdin is closed: it carries the protocol.
      `#!/bin/sh\nP=$("\${SHELL:-/bin/zsh}" -ilc 'printenv PATH' </dev/null 2>/dev/null | tail -n 1)\n[ -n "$P" ] && export PATH="$P"\nexec ${shQuote(nodePath)} ${shQuote(join(root, 'host', 'host.mjs'))}\n`,
    );
    chmodSync(launcherPath, 0o755);
    mkdirSync(macManifestDir, { recursive: true });
  } else if (resolve(installDir) === root) {
    // Packaged install: an absolute Node path, so the host does not depend on the PATH Chrome gives it.
    writeFileSync(launcherPath, `@echo off\r\n"${nodePath}" "%~dp0host.mjs" %*\r\n`);
  }

  writeFileSync(
    manifestPath,
    JSON.stringify(
      {
        name: HOST_NAME,
        description: 'Pangolin Browser local agent host',
        path: launcherPath,
        type: 'stdio',
        allowed_origins: [`chrome-extension://${id}/`],
      },
      null,
      2,
    ),
  );

  if (!isMac) execFileSync('reg', ['add', regKey, '/ve', '/t', 'REG_SZ', '/d', manifestPath, '/f'], { stdio: 'ignore' });
  console.log(`Registered ${HOST_NAME} for extension ${id}`);
}

function unregister() {
  if (isMac) {
    rmSync(macManifestPath, { force: true });
    rmSync(join(sourceRoot, 'host', 'host.sh'), { force: true });
  } else {
    try { execFileSync('reg', ['delete', regKey, '/f'], { stdio: 'ignore' }); } catch {}
    rmSync(join(sourceRoot, 'host', `${HOST_NAME}.json`), { force: true });
  }
  console.log('Removed', HOST_NAME);
}

/** Packaged install: a copy in a stable folder, so moving or deleting the download does not break Chrome. */
function setup() {
  const major = Number(process.versions.node.split('.')[0]);
  if (major < MIN_NODE) {
    console.error(`Node.js ${MIN_NODE} or newer is required (found ${process.versions.node}). Install it from https://nodejs.org and run this again.`);
    process.exit(1);
  }
  if (!existsSync(join(sourceRoot, 'extension', 'manifest.json'))) {
    console.error('This folder has no built extension. Run the installer from the unzipped release package.');
    process.exit(1);
  }

  if (resolve(installDir) !== sourceRoot) {
    mkdirSync(installDir, { recursive: true });
    for (const name of ['extension', 'host', 'extension-key.json', 'package.json']) {
      cpSync(join(sourceRoot, name), join(installDir, name), { recursive: true, force: true });
    }
  }

  const { nodePath, runtimeDir } = resolveNode();
  // The Agent SDK ships its own Claude Code (~300 MB as an optional dependency); skip it when the user's own one will do.
  const local = findLocalClaude();
  console.log(
    local
      ? `Found Claude Code ${local.version}; the host will use it instead of the bundled copy.\nInstalling dependencies...`
      : 'Installing dependencies (no Claude Code found, so the bundled one is included: a few hundred MB; this can take a minute)...',
  );
  // Use the npm that ships with the Node runtime, which may be the only one on the machine.
  const runtimeNpm = runtimeDir && ['node_modules/npm/bin/npm-cli.js', 'lib/node_modules/npm/bin/npm-cli.js'].map((p) => join(runtimeDir, p)).find(existsSync);
  const npmArgs = ['install', '--omit=dev', ...(local ? ['--omit=optional'] : []), '--no-audit', '--no-fund'];
  if (runtimeNpm) execFileSync(nodePath, [runtimeNpm, ...npmArgs], { cwd: installDir, stdio: 'inherit' });
  else execSync(`npm ${npmArgs.join(' ')}`, { cwd: installDir, stdio: 'inherit' });

  register(installDir, nodePath);
  console.log(`
Installed to ${installDir}

Last step, in Chrome:
  1. Open chrome://extensions and turn on Developer mode.
  2. Choose "Load unpacked" and select:
     ${join(installDir, 'extension')}
  3. Click the Pangolin toolbar icon. The dot in the panel header turns green when the host is connected.

Claude Code must be signed in on this machine. The panel's status dot shows the sign-in state.`);
}

if (args.has('--uninstall')) {
  unregister();
  if (args.has('--purge')) {
    rmSync(installDir, { recursive: true, force: true });
    console.log('Deleted', installDir);
  }
} else if (args.has('--setup')) {
  setup();
} else {
  register(sourceRoot);
}
