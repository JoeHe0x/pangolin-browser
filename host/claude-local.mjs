// Finds the user's own Claude Code, so the Agent SDK can use it instead of the copy bundled with the SDK (~300 MB).
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';

// Oldest Claude Code the SDK can drive (it sends MCP server config over stdin; see pathToClaudeCodeExecutable in sdk.d.ts).
const MIN_VERSION = [2, 1, 326];
const isWindows = process.platform === 'win32';

function* candidates() {
  const names = isWindows ? ['claude.exe', 'claude.cmd'] : ['claude'];
  const dirs = [...(process.env.PATH ?? '').split(delimiter), join(homedir(), '.local', 'bin'), join(homedir(), '.claude', 'local')];
  if (!isWindows) dirs.push('/opt/homebrew/bin', '/usr/local/bin'); // Chrome's PATH may lack these
  for (const dir of dirs) {
    if (!dir) continue;
    for (const name of names) {
      const path = join(dir, name);
      if (existsSync(path)) yield path;
    }
  }
}

/** On Windows an npm install leaves claude.cmd, which cannot be spawned directly; the binary sits next to it. */
function spawnable(path) {
  if (!path.endsWith('.cmd')) return path;
  const real = join(dirname(path), 'node_modules', '@anthropic-ai', 'claude-code', 'bin', 'claude.exe');
  return existsSync(real) ? real : null;
}

function versionOf(path) {
  try {
    const out = execFileSync(path, ['--version'], { encoding: 'utf8', timeout: 10_000, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
    const m = /^(\d+)\.(\d+)\.(\d+)/.exec(out.trim());
    return m ? m.slice(1).map(Number) : null;
  } catch {
    return null;
  }
}

const atLeast = (v, min) => {
  for (let i = 0; i < 3; i++) if (v[i] !== min[i]) return v[i] > min[i];
  return true;
};

let found; // undefined = not looked yet; null = none usable

/** `{ path, version }` of the first Claude Code on this machine that is new enough, or null. Looked up once. */
export function findLocalClaude() {
  if (found !== undefined) return found;
  found = null;
  for (const candidate of candidates()) {
    const path = spawnable(candidate);
    const version = path && versionOf(path);
    if (version && atLeast(version, MIN_VERSION)) {
      found = { path, version: version.join('.') };
      break;
    }
  }
  return found;
}
