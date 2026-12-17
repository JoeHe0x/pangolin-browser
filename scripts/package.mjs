// Builds the extension and assembles a release package (Windows + macOS): release/pangolin-browser-<version>.zip
// Usage: npm run package
import { execSync } from 'node:child_process';
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';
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
for (const file of ['host.mjs', 'config.mjs', 'claude-local.mjs', 'host.cmd', 'install.mjs']) cpSync(join(root, 'host', file), join(stage, 'host', file));
cpSync(join(root, 'extension-key.json'), join(stage, 'extension-key.json'));
for (const file of ['install.cmd', 'uninstall.cmd', 'install.command', 'uninstall.command', 'INSTALL.md']) cpSync(join(root, 'scripts', 'package', file), join(stage, file));
cpSync(join(root, 'install.ps1'), join(stage, 'install.ps1'));

// Runtime dependencies only, pinned to the versions this build was tested with.
const installed = (dep) => JSON.parse(readFileSync(join(root, 'node_modules', dep, 'package.json'), 'utf8')).version;
const dependencies = Object.fromEntries(Object.keys(pkg.dependencies).map((dep) => [dep, installed(dep)]));
writeFileSync(
  join(stage, 'package.json'),
  JSON.stringify({ name: pkg.name, version: pkg.version, private: true, type: 'module', engines: pkg.engines, dependencies }, null, 2),
);

// Write the zip here: Compress-Archive cannot mark files executable, and the .command files must be double-clickable on macOS.
const files = [];
const walk = (dir) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else files.push(relative(stage, full).split(sep).join('/'));
  }
};
walk(stage);
const parts = [];
const central = [];
let offset = 0;
for (const entryName of files) {
  const data = readFileSync(join(stage, entryName));
  const packed = deflateRawSync(data);
  const nameBuf = Buffer.from(entryName);
  const crc = crc32(data);
  const header = Buffer.alloc(30);
  header.writeUInt32LE(0x04034b50, 0);
  header.writeUInt16LE(20, 4); // version needed
  header.writeUInt16LE(0x0800, 6); // UTF-8 names
  header.writeUInt16LE(8, 8); // deflate
  header.writeUInt32LE(crc, 14);
  header.writeUInt32LE(packed.length, 18);
  header.writeUInt32LE(data.length, 22);
  header.writeUInt16LE(nameBuf.length, 26);
  parts.push(header, nameBuf, packed);
  const entry = Buffer.alloc(46);
  entry.writeUInt32LE(0x02014b50, 0);
  entry.writeUInt16LE((3 << 8) | 20, 4); // made by Unix, so the mode below is honored
  entry.writeUInt16LE(20, 6);
  entry.writeUInt16LE(0x0800, 8);
  entry.writeUInt16LE(8, 10);
  entry.writeUInt32LE(crc, 16);
  entry.writeUInt32LE(packed.length, 20);
  entry.writeUInt32LE(data.length, 24);
  entry.writeUInt16LE(nameBuf.length, 28);
  entry.writeUInt32LE(((entryName.endsWith('.command') ? 0o100755 : 0o100644) << 16) >>> 0, 38);
  entry.writeUInt32LE(offset, 42);
  central.push(entry, nameBuf);
  offset += header.length + nameBuf.length + packed.length;
}
const centralBuf = Buffer.concat(central);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0);
end.writeUInt16LE(files.length, 8);
end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(centralBuf.length, 12);
end.writeUInt32LE(offset, 16);
writeFileSync(zip, Buffer.concat([...parts, centralBuf, end]));
console.log(`\nPackage: ${zip}`);
