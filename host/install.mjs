// Registers (or removes) the native messaging host for Chrome on Windows.
// Usage: npm run host:install [-- --uninstall]
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOST_NAME = 'com.pangolin.browser';
const here = dirname(fileURLToPath(import.meta.url));
const { id } = JSON.parse(readFileSync(join(here, '..', 'extension-key.json'), 'utf8'));

if (process.platform !== 'win32') {
  console.error('host:install currently supports Windows only.');
  process.exit(1);
}

const manifestPath = join(here, `${HOST_NAME}.json`);
const regKey = `HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\${HOST_NAME}`;

if (process.argv.includes('--uninstall')) {
  try { execFileSync('reg', ['delete', regKey, '/f'], { stdio: 'ignore' }); } catch {}
  rmSync(manifestPath, { force: true });
  console.log('Removed', HOST_NAME);
} else {
  mkdirSync(here, { recursive: true });
  writeFileSync(
    manifestPath,
    JSON.stringify(
      {
        name: HOST_NAME,
        description: 'Pangolin Browser local agent host',
        path: join(here, 'host.cmd'),
        type: 'stdio',
        allowed_origins: [`chrome-extension://${id}/`],
      },
      null,
      2,
    ),
  );
  execFileSync('reg', ['add', regKey, '/ve', '/t', 'REG_SZ', '/d', manifestPath, '/f'], { stdio: 'ignore' });
  console.log(`Registered ${HOST_NAME} for extension ${id}`);
}
