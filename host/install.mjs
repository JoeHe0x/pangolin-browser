// Registers (or removes) the native messaging host for Chrome on Windows and macOS.
//   npm run host:install                 register the host in this folder (development)
//   npm run host:uninstall               remove the registration
//   node host/install.mjs --setup        packaged install: copy to %LOCALAPPDATA%\PangolinBrowser (Windows) or
//                                        ~/Library/Application Support/PangolinBrowser (macOS), install
//                                        dependencies there, register from there
//   node host/install.mjs --uninstall --purge   also delete the packaged install folder
import { execFileSync, execSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOST_NAME = 'com.pangolin.browser';
const MIN_NODE = 24;
const here = dirname(fileURLToPath(import.meta.url));
const sourceRoot = resolve(here, '..');
const args = new Set(process.argv.slice(2));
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

/** Write the host manifest and launcher next to `root`'s host, then make Chrome find it. */
function register(root) {
  const { id } = JSON.parse(readFileSync(join(root, 'extension-key.json'), 'utf8'));
  const manifestPath = isMac ? macManifestPath : join(root, 'host', `${HOST_NAME}.json`);
  const launcherPath = isMac ? join(root, 'host', 'host.sh') : join(root, 'host', 'host.cmd');

  if (isMac) {
    // Chrome starts the host without the shell PATH, so point at the Node binary used for install.
    // process.execPath resolves symlinks, which yields Homebrew's versioned Cellar path; use its stable bin symlink instead.
    const cellar = process.execPath.match(/^(.*)\/Cellar\/[^/]+\/[^/]+\/bin\/node$/);
    const nodePath = cellar ? `${cellar[1]}/bin/node` : process.execPath;
    writeFileSync(
      launcherPath,
      // Chrome gives the host a minimal PATH; keep the installing shell's, so Claude can start MCP servers that use npx, uvx, ...
      `#!/bin/sh\n${process.env.PATH ? `export PATH=${shQuote(process.env.PATH)}\n` : ''}exec ${shQuote(nodePath)} ${shQuote(join(root, 'host', 'host.mjs'))}\n`,
    );
    chmodSync(launcherPath, 0o755);
    mkdirSync(macManifestDir, { recursive: true });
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

  console.log('Installing dependencies (the Claude Agent SDK is a few hundred MB; this can take a minute)...');
  execSync('npm install --omit=dev --no-audit --no-fund', { cwd: installDir, stdio: 'inherit' });

  register(installDir);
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
