// Builds the extension and assembles a release package (Windows + macOS): release/pangolin-browser-<version>.zip
// Usage: npm run package
import { execFileSync, execSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const name = `pangolin-browser-${pkg.version}`;
const stage = join(root, 'release', name);
const zip = join(root, 'release', `${name}.zip`);

execSync('npm run build', { cwd: root, stdio: 'inherit' });

rmSync(stage, { recursive: true, force: true });
rmSync(zip, { force: true });
mkdirSync(join(stage, 'host'), { recursive: true });

cpSync(join(root, '.output', 'chrome-mv3'), join(stage, 'extension'), { recursive: true });
for (const file of ['host.mjs', 'host.cmd', 'install.mjs']) cpSync(join(root, 'host', file), join(stage, 'host', file));
cpSync(join(root, 'extension-key.json'), join(stage, 'extension-key.json'));
for (const file of ['install.cmd', 'uninstall.cmd', 'install.command', 'uninstall.command', 'INSTALL.md']) cpSync(join(root, 'scripts', 'package', file), join(stage, file));

// Runtime dependencies only, pinned to the versions this build was tested with.
const installed = (dep) => JSON.parse(readFileSync(join(root, 'node_modules', dep, 'package.json'), 'utf8')).version;
const dependencies = Object.fromEntries(Object.keys(pkg.dependencies).map((dep) => [dep, installed(dep)]));
writeFileSync(
  join(stage, 'package.json'),
  JSON.stringify({ name: pkg.name, version: pkg.version, private: true, type: 'module', engines: pkg.engines, dependencies }, null, 2),
);

// `zip` keeps the executable bit on the .command files; Compress-Archive (Windows) cannot, so macOS users run them via bash there.
if (process.platform === 'win32') {
  execFileSync('powershell', ['-NoProfile', '-Command', `Compress-Archive -Path '${stage}\\*' -DestinationPath '${zip}'`], { stdio: 'inherit' });
} else {
  execFileSync('zip', ['-qr', zip, '.'], { cwd: stage, stdio: 'inherit' });
}
console.log(`\nPackage: ${zip}`);
