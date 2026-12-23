// Reads and writes Claude Code's own skill, MCP and plugin configuration files for the Side Panel.
// Every write is planned first so the panel can show a diff; secrets are never returned or logged.
import { createHash, randomUUID } from 'node:crypto';
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, resolve, sep } from 'node:path';

// The project is the folder the agent runs in (host/host.mjs passes the same cwd). It defaults to the home folder.
// Exported functions take it as `cwd`; everything below is synchronous, so a module variable is safe for the call.
let projectRoot = null;
const projectDir = () => projectRoot ?? homedir();
/** Claude Code keys `~/.claude.json` projects with forward slashes, also on Windows (C:/Code/app). */
const projectKey = () => projectDir().replaceAll('\\', '/');
function inProject(cwd, fn) {
  const previous = projectRoot;
  projectRoot = cwd ?? null;
  try {
    return fn();
  } finally {
    projectRoot = previous;
  }
}
const claudeJsonPath = () => join(homedir(), '.claude.json');
const userSettingsPath = () => join(homedir(), '.claude', 'settings.json');
const localSettingsPath = () => join(projectDir(), '.claude', 'settings.local.json');
const projectMcpPath = () => join(projectDir(), '.mcp.json');
const userSkillsDir = () => join(homedir(), '.claude', 'skills');
const projectSkillsDir = () => join(projectDir(), '.claude', 'skills');
const pluginsRoot = () => process.env.CLAUDE_CODE_PLUGIN_CACHE_DIR || join(homedir(), '.claude', 'plugins');
const installedPluginsPath = () => join(pluginsRoot(), 'installed_plugins.json');

const MAX_SKILL_BYTES = 512_000;
const MAX_SKILL_FILES = 100;
const MAX_DIFF_LINES = 400;

const SECRET_KEY = /(api[-_]?key|access[-_]?key|private[-_]?key|secret|token|password|passwd|credential|authorization|auth|cookie|bearer)/i;
function isSecretKey(key) {
  return typeof key === 'string' && (SECRET_KEY.test(key) || /(^|[-_])key($|[-_])/i.test(key) || /key$/i.test(key));
}

function label(path) {
  const home = homedir();
  if (path === home) return '~';
  if (path.startsWith(home + sep)) return '~/' + path.slice(home.length + 1).split(sep).join('/');
  return path.split(sep).join('/');
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function readText(path) {
  try {
    return readFileSync(path, 'utf8');
  } catch (err) {
    if (err?.code === 'ENOENT') return null;
    throw new Error(`Could not read ${label(path)}.`);
  }
}

function parseJsonText(path, text, empty) {
  if (text === null || text.trim() === '') return empty;
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`${label(path)} is not valid JSON. Fix it manually and try again.`);
  }
}

function jsonOnDisk(path, empty = {}) {
  const text = readText(path);
  const data = parseJsonText(path, text, empty);
  return isPlainObject(data) ? data : empty;
}

/** Replace secret values with a short fingerprint so a diff can show a change without echoing the value. */
function redactSecrets(value) {
  if (Array.isArray(value)) return value.map(redactSecrets);
  if (!isPlainObject(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => {
      if (isSecretKey(key) && typeof item === 'string') {
        const print = createHash('sha256').update(item).digest('hex').slice(0, 6);
        return [key, item ? `•••••• (${print})` : ''];
      }
      return [key, redactSecrets(item)];
    }),
  );
}

function snapshotEnv(map) {
  if (!isPlainObject(map)) return [];
  return Object.entries(map).map(([key, value]) => {
    const text = typeof value === 'string' ? value : String(value ?? '');
    if (isSecretKey(key)) return { key, secret: true, hasValue: text.length > 0 };
    return { key, secret: false, value: text };
  });
}

function transportOf(config) {
  if (config.url !== undefined || config.type === 'http' || config.type === 'sse' || config.type === 'ws') {
    return config.type === 'sse' ? 'sse' : 'http';
  }
  return 'stdio';
}

function snapshotServer(name, scope, config, enabled) {
  if (!isPlainObject(config)) return null;
  const transport = transportOf(config);
  const entry = { name, scope, transport, enabled: Boolean(enabled) };
  if (transport === 'stdio') {
    entry.command = typeof config.command === 'string' ? config.command : '';
    if (Array.isArray(config.args)) entry.args = config.args.filter((a) => typeof a === 'string');
    entry.env = snapshotEnv(config.env);
  } else {
    entry.url = typeof config.url === 'string' ? config.url : '';
    entry.headers = snapshotEnv(config.headers);
  }
  return entry;
}

// --- skills ---
function parseFrontmatter(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
  if (!match) return null;
  const lines = match[1].split(/\r?\n/);
  const fields = {};
  for (let i = 0; i < lines.length; i += 1) {
    const m = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(lines[i]);
    if (!m) continue;
    const [, key, raw] = m;
    let value = raw.trim();
    if (/^[>|][-+]?$/.test(value)) {
      const block = [];
      while (i + 1 < lines.length && /^\s+/.test(lines[i + 1])) {
        i += 1;
        block.push(lines[i].trim());
      }
      value = value.startsWith('|') ? block.join('\n') : block.join(' ');
    } else if (value.length >= 2 && ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")))) {
      value = value.slice(1, -1);
    }
    fields[key] = value;
  }
  return fields;
}

function readSkills(scope, dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    // Skill installers (npx skills, skillshub) link folders into place, so a symlink to a folder counts too.
    if (entry.name.startsWith('.') || !(entry.isDirectory() || entry.isSymbolicLink())) continue;
    const skillDir = join(dir, entry.name);
    const skillFile = join(skillDir, 'SKILL.md');
    if (!existsSync(skillFile)) continue;
    try {
      const fm = parseFrontmatter(readFileSync(skillFile, 'utf8')) ?? {};
      out.push({ name: entry.name, scope, dir: skillDir, description: fm.description ?? '' });
    } catch {
      // Unreadable skill folder; skip rather than blocking the whole page.
    }
  }
  return out;
}

function effectiveSkillOverrides() {
  const merged = {};
  const seen = new Set();
  for (const path of [userSettingsPath(), join(projectDir(), '.claude', 'settings.json'), localSettingsPath()]) {
    const key = resolve(path);
    if (seen.has(key) || !existsSync(path)) continue;
    seen.add(key);
    const data = jsonOnDisk(path);
    if (isPlainObject(data.skillOverrides)) Object.assign(merged, data.skillOverrides);
  }
  return merged;
}

// --- plugins ---
const PLUGIN_SCOPES = ['local', 'project', 'user']; // highest precedence first

/**
 * Settings files Claude Code merges `enabledPlugins` from, highest precedence first. When the project is the home
 * folder, its project settings file is the user settings file and is only counted once, as user settings.
 */
function pluginSettingsFiles() {
  const userPath = userSettingsPath();
  const files = [];
  const seen = new Set();
  const add = (scope, path) => {
    const key = resolve(path);
    if (seen.has(key)) return;
    seen.add(key);
    files.push({ scope, path });
  };
  add('local', localSettingsPath());
  const projectPath = join(projectDir(), '.claude', 'settings.json');
  if (resolve(projectPath) !== resolve(userPath)) add('project', projectPath);
  add('user', userPath);
  return files;
}

/** Where a plugin's enabled state currently comes from, or null when no settings file mentions it. */
function pluginSettingFor(id) {
  for (const { scope, path } of pluginSettingsFiles()) {
    if (!existsSync(path)) continue;
    const plugins = jsonOnDisk(path).enabledPlugins;
    if (isPlainObject(plugins) && Object.hasOwn(plugins, id)) return { scope, enabled: plugins[id] === true };
  }
  return null;
}

function sameProjectPath(a, b) {
  const normalize = (value) => {
    const full = resolve(value);
    return process.platform === 'win32' ? full.toLowerCase() : full;
  };
  return normalize(a) === normalize(b);
}

function installRecords(record) {
  if (Array.isArray(record)) return record.filter(isPlainObject);
  return isPlainObject(record) ? [record] : [];
}

function validInstallRecord(record) {
  if (!['user', 'project', 'local'].includes(record.scope)) return false;
  if (typeof record.installPath !== 'string' || !isAbsolute(record.installPath)) return false;
  // A project or local install belongs to one folder; without a path it cannot be matched to this project.
  if (record.scope !== 'user') return typeof record.projectPath === 'string' && sameProjectPath(record.projectPath, projectDir());
  return true;
}

/** Installed marketplace plugins for this project, one entry per id (highest-precedence install record wins). */
function installedPluginsNow() {
  const path = installedPluginsPath();
  if (!existsSync(path)) return [];
  let data;
  try {
    data = jsonOnDisk(path);
  } catch {
    return []; // a broken install ledger must not take the whole configuration page down
  }
  if (!isPlainObject(data.plugins)) return [];
  const out = [];
  for (const [id, raw] of Object.entries(data.plugins)) {
    if (typeof id !== 'string' || !id) continue;
    const records = installRecords(raw).filter(validInstallRecord);
    if (records.length === 0) continue;
    records.sort((a, b) => PLUGIN_SCOPES.indexOf(a.scope) - PLUGIN_SCOPES.indexOf(b.scope));
    out.push({ id, record: records[0] });
  }
  return out;
}

function readPluginManifest(installPath) {
  try {
    const data = JSON.parse(readFileSync(join(installPath, '.claude-plugin', 'plugin.json'), 'utf8'));
    return isPlainObject(data) ? data : null;
  } catch {
    return null; // plugins without a manifest still load from the standard layout
  }
}

function pluginAuthor(author) {
  if (typeof author === 'string') return author.trim();
  if (isPlainObject(author) && typeof author.name === 'string') return author.name.trim();
  return '';
}

function readPluginsNow() {
  const out = [];
  for (const { id, record } of installedPluginsNow()) {
    const manifest = readPluginManifest(record.installPath);
    const baseName = id.includes('@') ? id.slice(0, id.lastIndexOf('@')) : id;
    const displayName = typeof manifest?.displayName === 'string' ? manifest.displayName.trim() : '';
    const version =
      (typeof record.version === 'string' && record.version.trim()) ||
      (typeof manifest?.version === 'string' && manifest.version.trim()) ||
      '';
    const state = pluginSettingFor(id);
    const author = pluginAuthor(manifest?.author);
    out.push({
      id,
      name: displayName || baseName,
      scope: record.scope,
      version,
      description: typeof manifest?.description === 'string' ? manifest.description : '',
      ...(author ? { author } : {}),
      enabled: state?.enabled === true,
    });
  }
  out.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  return out;
}

const MAX_PLUGIN_LIST = 100;

/** A JSON file inside the plugin folder, or null. Paths that leave the folder are ignored. */
function readPluginJson(base, relative) {
  try {
    const file = resolve(base, relative);
    if (file !== base && !file.startsWith(base + sep)) return null;
    const data = JSON.parse(readFileSync(file, 'utf8'));
    return isPlainObject(data) ? data : null;
  } catch {
    return null;
  }
}

/** Names of the `.md` files (commands, agents) or folders with a SKILL.md (skills) directly under `dir`. */
function listPluginEntries(dir, kind) {
  try {
    const out = [];
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (kind === 'skills' ? entry.isDirectory() && existsSync(join(dir, entry.name, 'SKILL.md')) : entry.isFile() && entry.name.endsWith('.md')) {
        out.push(kind === 'skills' ? entry.name : entry.name.slice(0, -3));
      }
    }
    return out.sort().slice(0, MAX_PLUGIN_LIST);
  } catch {
    return [];
  }
}

/** What an installed plugin brings with it, read from its folder. Only names and hook commands; no env or header values. */
function readPluginContentsNow(id) {
  const found = installedPluginsNow().find((p) => p.id === id);
  if (!found) throw new Error('Plugin is no longer installed.');
  const base = resolve(found.record.installPath);
  const manifest = readPluginManifest(base) ?? {};

  // hooks: `hooks/hooks.json` by default; the manifest may inline them or point at a file.
  let hookRoot = null;
  if (isPlainObject(manifest.hooks)) hookRoot = manifest.hooks;
  else hookRoot = readPluginJson(base, typeof manifest.hooks === 'string' ? manifest.hooks : 'hooks/hooks.json');
  const hooks = [];
  const events = isPlainObject(hookRoot?.hooks) ? hookRoot.hooks : (hookRoot ?? {});
  for (const [event, groups] of Object.entries(events)) {
    if (!Array.isArray(groups)) continue;
    for (const group of groups) {
      if (!isPlainObject(group) || !Array.isArray(group.hooks)) continue;
      for (const hook of group.hooks) {
        if (!isPlainObject(hook)) continue;
        const action = String(hook.command ?? hook.prompt ?? hook.url ?? hook.type ?? '').slice(0, 300);
        hooks.push({ event, ...(typeof group.matcher === 'string' && group.matcher ? { matcher: group.matcher } : {}), action });
      }
    }
  }

  // MCP servers: manifest `mcpServers` (object or file path), else `.mcp.json`.
  let mcpRoot = null;
  if (isPlainObject(manifest.mcpServers)) mcpRoot = manifest.mcpServers;
  else mcpRoot = readPluginJson(base, typeof manifest.mcpServers === 'string' ? manifest.mcpServers : '.mcp.json');
  const servers = isPlainObject(mcpRoot?.mcpServers) ? mcpRoot.mcpServers : (mcpRoot ?? {});
  const mcp = Object.entries(servers)
    .filter(([, server]) => isPlainObject(server))
    .map(([name, server]) => ({ name, transport: typeof server.type === 'string' ? server.type : server.url ? 'http' : 'stdio' }));

  return {
    id,
    skills: listPluginEntries(join(base, 'skills'), 'skills'),
    commands: listPluginEntries(join(base, 'commands'), 'commands'),
    agents: listPluginEntries(join(base, 'agents'), 'agents'),
    hooks: hooks.slice(0, MAX_PLUGIN_LIST),
    mcp: mcp.slice(0, MAX_PLUGIN_LIST),
  };
}

const PERMISSION_MODES = new Set(['default', 'acceptEdits', 'bypassPermissions', 'plan', 'dontAsk', 'auto']);
/** Modes that project and local settings cannot select on their own; Claude Code ignores them there. */
const USER_ONLY_MODES = new Set(['bypassPermissions', 'auto']);

/**
 * The permission mode Claude Code will start a session with for this folder, following its own settings rules:
 * local > project > user for `permissions.defaultMode`, but only user settings may select bypassPermissions or auto,
 * and `disableBypassPermissionsMode` in any settings file turns bypass mode off. Used to decide whether the session
 * runs with Claude Code's default built-in tools (full access) or the restricted browser-only tool list.
 */
export function effectivePermissionMode(cwd) {
  return inProject(cwd, () => {
    const userPath = resolve(userSettingsPath());
    const files = [
      { scope: 'local', path: localSettingsPath() },
      // When the folder is the home folder, the project settings path is the user settings file itself.
      ...(resolve(join(projectDir(), '.claude', 'settings.json')) === userPath ? [] : [{ scope: 'project', path: join(projectDir(), '.claude', 'settings.json') }]),
      { scope: 'user', path: userSettingsPath() },
    ];
    const seen = new Set();
    const settings = [];
    for (const file of files) {
      const key = resolve(file.path);
      if (seen.has(key)) continue;
      seen.add(key);
      settings.push({ scope: file.scope, data: existsSync(file.path) ? jsonOnDisk(file.path) : {} });
    }
    const bypassDisabled = settings.some(({ data }) => data.permissions?.disableBypassPermissionsMode === 'disable');
    for (const { scope, data } of settings) {
      let mode = data.permissions?.defaultMode;
      if (mode === 'manual') mode = 'default';
      if (!PERMISSION_MODES.has(mode)) continue;
      if (USER_ONLY_MODES.has(mode) && scope !== 'user') continue;
      if (mode === 'bypassPermissions' && bypassDisabled) continue;
      return mode;
    }
    return 'default';
  });
}

/** Change `permissions.defaultMode` in the user's Claude settings, keeping everything else in that file. */
export function setPermissionMode(mode, cwd) {
  if (!PERMISSION_MODES.has(mode)) throw new Error('Unknown permission mode.');
  inProject(cwd, () => {
    const path = userSettingsPath();
    const beforeText = readText(path);
    const data = parseJsonText(path, beforeText, {});
    if (!isPlainObject(data)) throw new Error(`${label(path)} must contain a JSON object.`);
    const permissions = isPlainObject(data.permissions) ? data.permissions : {};
    if (mode === 'default') delete permissions.defaultMode;
    else permissions.defaultMode = mode;
    if (Object.keys(permissions).length === 0) delete data.permissions;
    else data.permissions = permissions;
    const eol = beforeText === null ? '\n' : beforeText.endsWith('\n') ? '\n' : '';
    const indent = beforeText?.match(/^[ \t]+/m)?.[0]?.includes('\t') ? '\t' : '  ';
    const afterText = JSON.stringify(data, null, indent) + eol;
    if (afterText !== beforeText) writeAtomic(path, afterText, 0o600);
  });
  return effectivePermissionMode(cwd);
}

/** `mcp__…` permission rules from the user, project and local settings, grouped by what they do. Other rules are not sent. */
function readToolRules() {
  const rules = { allow: [], ask: [], deny: [] };
  const seen = new Set();
  for (const path of [userSettingsPath(), join(projectDir(), '.claude', 'settings.json'), localSettingsPath()]) {
    const key = resolve(path);
    if (seen.has(key) || !existsSync(path)) continue;
    seen.add(key);
    const permissions = jsonOnDisk(path).permissions;
    if (!isPlainObject(permissions)) continue;
    for (const kind of Object.keys(rules)) {
      for (const rule of Array.isArray(permissions[kind]) ? permissions[kind] : []) {
        if (typeof rule === 'string' && rule.startsWith('mcp__') && !rules[kind].includes(rule)) rules[kind].push(rule);
      }
    }
  }
  return rules;
}

// --- snapshot ---
function readConfigNow() {
  const claude = jsonOnDisk(claudeJsonPath());
  const project = isPlainObject(claude.projects?.[projectKey()]) ? claude.projects[projectKey()] : {};
  const projectMcp = jsonOnDisk(projectMcpPath());
  const overrides = effectiveSkillOverrides();

  const disabledUser = isPlainObject(claude.pangolinDisabledMcpServers) ? claude.pangolinDisabledMcpServers : {};
  const disabledLocal = isPlainObject(project.pangolinDisabledMcpServers) ? project.pangolinDisabledMcpServers : {};
  const projectDisabled = new Set(Array.isArray(project.disabledMcpjsonServers) ? project.disabledMcpjsonServers : []);
  const projectEnabled = new Set(Array.isArray(project.enabledMcpjsonServers) ? project.enabledMcpjsonServers : []);
  const projectAll = project.enableAllProjectMcpServers === true;

  const mcp = [];
  const addScope = (scope, active, disabled, enabledOf) => {
    if (isPlainObject(active)) {
      for (const [name, config] of Object.entries(active)) {
        const entry = snapshotServer(name, scope, config, enabledOf(name));
        if (entry) mcp.push(entry);
      }
    }
    if (isPlainObject(disabled)) {
      for (const [name, config] of Object.entries(disabled)) {
        if (isPlainObject(active) && Object.hasOwn(active, name)) continue;
        const entry = snapshotServer(name, scope, config, false);
        if (entry) mcp.push(entry);
      }
    }
  };
  addScope('user', claude.mcpServers, disabledUser, () => true);
  addScope('local', project.mcpServers, disabledLocal, () => true);
  addScope('project', projectMcp.mcpServers, null, (name) => !projectDisabled.has(name) && (projectAll || projectEnabled.has(name)));

  const skills = [];
  const userSkills = readSkills('user', userSkillsDir());
  skills.push(...userSkills.map((s) => ({ name: s.name, scope: s.scope, description: s.description, enabled: overrides[s.name] !== 'off' })));
  const projectSkillsPath = projectSkillsDir();
  if (resolve(projectSkillsPath) !== resolve(userSkillsDir())) {
    skills.push(
      ...readSkills('project', projectSkillsPath).map((s) => ({
        name: s.name,
        scope: s.scope,
        description: s.description,
        enabled: overrides[s.name] !== 'off',
      })),
    );
  }
  skills.sort((a, b) => a.name.localeCompare(b.name));

  return { mcp, skills, plugins: readPluginsNow(), toolRules: readToolRules() };
}

// --- writing plan ---
function loadJsonFile(state, path) {
  if (state.has(path)) return state.get(path);
  const beforeText = readText(path);
  const data = parseJsonText(path, beforeText, {});
  const entry = { path, kind: 'json', beforeText, data: isPlainObject(data) ? data : {} };
  state.set(path, entry);
  return entry;
}

function loadTextFile(state, path) {
  if (state.has(path)) return state.get(path);
  const beforeText = readText(path);
  const entry = { path, kind: 'text', beforeText };
  state.set(path, entry);
  return entry;
}

function ensureObject(parent, key) {
  if (!isPlainObject(parent[key])) parent[key] = {};
  return parent[key];
}

function ensureProject(claude) {
  const projects = ensureObject(claude, 'projects');
  if (!isPlainObject(projects[projectKey()])) projects[projectKey()] = {};
  return projects[projectKey()];
}

function claudeFile(state, touch = true) {
  const file = loadJsonFile(state, claudeJsonPath());
  if (touch) file.touched = true;
  return file;
}

function mcpFileForScope(state, scope, create) {
  if (scope === 'project') {
    const file = loadJsonFile(state, projectMcpPath());
    if (create) {
      file.touched = true;
      ensureObject(file.data, 'mcpServers');
    }
    return { file, map: isPlainObject(file.data.mcpServers) ? file.data.mcpServers : null };
  }
  if (!create && !existsSync(claudeJsonPath())) return { file: null, map: null };
  const file = claudeFile(state, create);
  if (scope === 'user') {
    if (create) {
      file.touched = true;
      ensureObject(file.data, 'mcpServers');
    }
    return { file, map: isPlainObject(file.data.mcpServers) ? file.data.mcpServers : null };
  }
  const project = create ? ensureProject(file.data) : file.data.projects?.[projectKey()];
  if (create) {
    file.touched = true;
    ensureObject(project, 'mcpServers');
  }
  return { file, map: isPlainObject(project?.mcpServers) ? project.mcpServers : null };
}

function disabledMapForScope(state, scope, create) {
  if (scope === 'project') return { file: null, map: null };
  const file = create ? claudeFile(state, true) : loadJsonFile(state, claudeJsonPath());
  let holder;
  if (scope === 'user') holder = file.data;
  else holder = create ? ensureProject(file.data) : file.data.projects?.[projectKey()];
  if (create) {
    file.touched = true;
    ensureObject(holder, 'pangolinDisabledMcpServers');
  }
  return { file, map: isPlainObject(holder?.pangolinDisabledMcpServers) ? holder.pangolinDisabledMcpServers : null };
}

function validName(name) {
  return typeof name === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(name);
}

function validScope(scope) {
  return scope === 'user' || scope === 'project' || scope === 'local';
}

function validateEntries(entries, kind) {
  if (entries === undefined) return [];
  if (!Array.isArray(entries)) throw new Error(`${kind} must be a list.`);
  if (entries.length > 100) throw new Error(`Too many ${kind.toLowerCase()} entries.`);
  return entries.map((entry) => {
    if (!isPlainObject(entry) || typeof entry.key !== 'string' || !entry.key.trim()) throw new Error('Every entry needs a key.');
    const key = entry.key.trim();
    if (kind === 'Environment') {
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) throw new Error(`Invalid environment variable name: ${key}`);
    } else if (/[\r\n:]/.test(key)) {
      throw new Error('Header names cannot contain colons or newlines.');
    }
    if (entry.value !== undefined && typeof entry.value !== 'string') throw new Error(`Value for ${key} must be text.`);
    return { key, value: entry.value, keep: entry.keep === true };
  });
}

function resolveEntries(entries, existing, kind) {
  const out = {};
  const existingMap = isPlainObject(existing) ? existing : {};
  const seen = new Set();
  for (const entry of entries) {
    if (seen.has(entry.key)) throw new Error(`Duplicate ${kind.toLowerCase()} entry: ${entry.key}`);
    seen.add(entry.key);
    if (entry.keep) {
      if (!Object.hasOwn(existingMap, entry.key)) throw new Error(`The saved value for ${entry.key} is no longer available. Enter it again.`);
      out[entry.key] = String(existingMap[entry.key] ?? '');
    } else {
      out[entry.key] = entry.value ?? '';
    }
  }
  return out;
}

function buildServerConfig(input, existingRaw) {
  const base = isPlainObject(existingRaw) ? { ...existingRaw } : {};
  for (const key of ['type', 'command', 'args', 'env', 'url', 'headers']) delete base[key];
  if (input.transport === 'stdio') {
    if (typeof input.command !== 'string' || !input.command.trim()) throw new Error('A command is required for a standard MCP server.');
    const args = Array.isArray(input.args) ? input.args : [];
    if (args.length > 100 || args.some((a) => typeof a !== 'string' || a.length > 4000)) throw new Error('Arguments must be short text values.');
    const env = resolveEntries(validateEntries(input.env, 'Environment'), existingRaw?.env, 'Environment');
    base.type = 'stdio';
    base.command = input.command.trim();
    if (args.length) base.args = args;
    if (Object.keys(env).length) base.env = env;
  } else {
    let url;
    try {
      url = new URL(String(input.url ?? ''));
    } catch {
      throw new Error('Enter a valid http(s) URL.');
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('Enter a valid http(s) URL.');
    if (String(input.url).length > 2048) throw new Error('URL is too long.');
    const headers = resolveEntries(validateEntries(input.headers, 'Header'), existingRaw?.headers, 'Header');
    base.type = input.transport;
    base.url = String(input.url);
    if (Object.keys(headers).length) base.headers = headers;
  }
  return base;
}

function setList(holder, key, values) {
  const unique = [...new Set(values)];
  if (unique.length) holder[key] = unique;
  else delete holder[key];
}

function removeApproval(file, name) {
  const project = ensureProject(file.data);
  const enabled = Array.isArray(project.enabledMcpjsonServers) ? project.enabledMcpjsonServers : [];
  const disabled = Array.isArray(project.disabledMcpjsonServers) ? project.disabledMcpjsonServers : [];
  if (enabled.includes(name)) setList(project, 'enabledMcpjsonServers', enabled.filter((n) => n !== name));
  if (disabled.includes(name)) setList(project, 'disabledMcpjsonServers', disabled.filter((n) => n !== name));
}

function setProjectEnabled(file, name, enabled) {
  const project = ensureProject(file.data);
  const currentEnabled = Array.isArray(project.enabledMcpjsonServers) ? project.enabledMcpjsonServers : [];
  const currentDisabled = Array.isArray(project.disabledMcpjsonServers) ? project.disabledMcpjsonServers : [];
  if (enabled) {
    if (currentDisabled.includes(name)) setList(project, 'disabledMcpjsonServers', currentDisabled.filter((n) => n !== name));
    if (!currentEnabled.includes(name)) setList(project, 'enabledMcpjsonServers', [...currentEnabled, name]);
  } else {
    if (currentEnabled.includes(name)) setList(project, 'enabledMcpjsonServers', currentEnabled.filter((n) => n !== name));
    if (!currentDisabled.includes(name)) setList(project, 'disabledMcpjsonServers', [...currentDisabled, name]);
  }
  file.touched = true;
}

/** The saved config of a server (enabled or disabled), so edits can keep its secret values. */
function existingServerRaw(state, original) {
  const active = mcpFileForScope(state, original.scope, false);
  if (active.map && Object.hasOwn(active.map, original.name)) return active.map[original.name];
  const disabled = disabledMapForScope(state, original.scope, false);
  if (disabled.map && Object.hasOwn(disabled.map, original.name)) return disabled.map[original.name];
  throw new Error(`MCP server "${original.name}" no longer exists.`);
}

/** The runnable config for an unsaved form, with kept secrets filled in from disk. Nothing is written. */
function serverConfigForTestNow(server, original) {
  if (!isPlainObject(server)) throw new Error('Missing server details.');
  if (!['stdio', 'http', 'sse'].includes(server.transport)) throw new Error('Unknown transport.');
  if (original !== undefined && (!isPlainObject(original) || !validName(original.name) || !validScope(original.scope))) throw new Error('Invalid original server.');
  return buildServerConfig(server, original ? existingServerRaw(new Map(), original) : undefined);
}

function planMcpUpsert(state, change) {
  const input = change.server;
  if (!isPlainObject(input)) throw new Error('Missing server details.');
  if (!validScope(input.scope)) throw new Error('Unknown MCP scope.');
  if (!validName(input.name)) throw new Error('Server names may contain letters, numbers, underscores and hyphens (max 64).');
  if (!['stdio', 'http', 'sse'].includes(input.transport)) throw new Error('Unknown transport.');
  const original = change.original;
  if (original !== undefined && (!validName(original.name) || !validScope(original.scope))) throw new Error('Invalid original server.');

  const existingRaw = original ? existingServerRaw(state, original) : undefined;

  const config = buildServerConfig(input, existingRaw);
  const sameTarget = Boolean(original && original.name === input.name && original.scope === input.scope);

  const activeNow = mcpFileForScope(state, input.scope, false);
  const disabledNow = disabledMapForScope(state, input.scope, false);
  const existingDisabled = Boolean(disabledNow.map && Object.hasOwn(disabledNow.map, input.name));
  // A disabled user/local server stays disabled while edited; new servers default to enabled.
  const enabled = input.enabled !== undefined ? input.enabled !== false : !existingDisabled;

  // Refuse to overwrite a different server.
  if (!sameTarget) {
    const exists =
      (activeNow.map && Object.hasOwn(activeNow.map, input.name)) ||
      (disabledNow.map && Object.hasOwn(disabledNow.map, input.name));
    if (exists) throw new Error(`An MCP server named "${input.name}" already exists in that scope.`);
  }

  if (original && !sameTarget) {
    if (activeNow.map && Object.hasOwn(activeNow.map, original.name) && original.scope === input.scope) {
      delete activeNow.map[original.name];
      if (activeNow.file) activeNow.file.touched = true;
    }
    const oldActive = mcpFileForScope(state, original.scope, false);
    if (oldActive.map && Object.hasOwn(oldActive.map, original.name)) {
      delete oldActive.map[original.name];
      if (oldActive.file) oldActive.file.touched = true;
    }
    const oldDisabled = disabledMapForScope(state, original.scope, false);
    if (oldDisabled.map && Object.hasOwn(oldDisabled.map, original.name)) {
      delete oldDisabled.map[original.name];
      if (oldDisabled.file) oldDisabled.file.touched = true;
    }
    if (original.scope === 'project') {
      const cf = claudeFile(state, true);
      removeApproval(cf, original.name);
    }
  }

  if (input.scope === 'project') {
    const targetActive = mcpFileForScope(state, 'project', true);
    targetActive.file.touched = true;
    targetActive.map[input.name] = config;
    const cf = claudeFile(state, true);
    setProjectEnabled(cf, input.name, enabled);
    return;
  }

  if (enabled) {
    if (disabledNow.map && Object.hasOwn(disabledNow.map, input.name)) {
      delete disabledNow.map[input.name];
      if (disabledNow.file) disabledNow.file.touched = true;
    }
    const targetActive = mcpFileForScope(state, input.scope, true);
    targetActive.file.touched = true;
    targetActive.map[input.name] = config;
  } else {
    if (activeNow.map && Object.hasOwn(activeNow.map, input.name)) {
      delete activeNow.map[input.name];
      if (activeNow.file) activeNow.file.touched = true;
    }
    const targetDisabled = disabledMapForScope(state, input.scope, true);
    targetDisabled.map[input.name] = config;
    targetDisabled.file.touched = true;
  }
}

function planMcpToggle(state, change) {
  const { name, scope, enabled } = change;
  if (!validName(name) || !validScope(scope)) throw new Error('Invalid server.');
  if (scope === 'project') {
    const active = mcpFileForScope(state, 'project', false);
    if (!active.map || !Object.hasOwn(active.map, name)) throw new Error(`MCP server "${name}" no longer exists.`);
    const cf = claudeFile(state, true);
    setProjectEnabled(cf, name, enabled);
    return;
  }
  const active = mcpFileForScope(state, scope, false);
  const disabled = disabledMapForScope(state, scope, false);
  if (enabled) {
    if (!disabled.map || !Object.hasOwn(disabled.map, name)) {
      if (active.map && Object.hasOwn(active.map, name)) return; // already enabled
      throw new Error(`MCP server "${name}" no longer exists.`);
    }
    const config = disabled.map[name];
    delete disabled.map[name];
    if (disabled.file) disabled.file.touched = true;
    const targetActive = mcpFileForScope(state, scope, true);
    targetActive.file.touched = true;
    targetActive.map[name] = config;
  } else {
    if (!active.map || !Object.hasOwn(active.map, name)) {
      if (disabled.map && Object.hasOwn(disabled.map, name)) return; // already disabled
      throw new Error(`MCP server "${name}" no longer exists.`);
    }
    const config = active.map[name];
    delete active.map[name];
    active.file.touched = true;
    const targetDisabled = disabledMapForScope(state, scope, true);
    targetDisabled.map[name] = config;
    targetDisabled.file.touched = true;
  }
}

const TOOL_NAME = /^[A-Za-z0-9_.-]{1,128}$/;

/**
 * Always allow or always ask for one MCP tool, as a rule in Claude's own permission settings. The rule goes to the
 * user settings for a user server and to the project's local settings otherwise; the same rule is removed from
 * both personal files first, so a tool is in at most one list. The shared project settings.json is never edited.
 */
function planMcpToolPermission(state, change) {
  const { name, scope, tool, mode } = change;
  if (!validName(name)) throw new Error('Invalid MCP server name.');
  if (!validScope(scope)) throw new Error('Unknown MCP scope.');
  if (typeof tool !== 'string' || !TOOL_NAME.test(tool)) throw new Error('Invalid tool name.');
  if (!['default', 'allow', 'ask'].includes(mode)) throw new Error('Unknown permission mode.');
  const rule = `mcp__${name}__${tool}`;
  const target = resolve(scope === 'user' ? userSettingsPath() : localSettingsPath());
  const paths = [...new Set([resolve(userSettingsPath()), resolve(localSettingsPath())])];
  for (const path of paths) {
    const file = loadJsonFile(state, path);
    const permissions = isPlainObject(file.data.permissions) ? file.data.permissions : null;
    for (const list of ['allow', 'ask']) {
      const keep = path === target && mode === list; // already where it should be: leave the order alone
      if (!keep && permissions && Array.isArray(permissions[list]) && permissions[list].includes(rule)) {
        permissions[list] = permissions[list].filter((entry) => entry !== rule);
        if (permissions[list].length === 0) delete permissions[list];
        file.touched = true;
      }
    }
    if (permissions && Object.keys(permissions).length === 0) delete file.data.permissions;
    if (path === target && mode !== 'default') {
      const holder = ensureObject(file.data, 'permissions');
      if (!Array.isArray(holder[mode])) holder[mode] = [];
      if (!holder[mode].includes(rule)) {
        holder[mode].push(rule);
        file.touched = true;
      }
    }
  }
}

function planMcpDelete(state, change) {
  const { name, scope } = change;
  if (!validName(name) || !validScope(scope)) throw new Error('Invalid server.');
  if (scope === 'project') {
    const active = mcpFileForScope(state, 'project', false);
    if (!active.map || !Object.hasOwn(active.map, name)) throw new Error(`MCP server "${name}" no longer exists.`);
    delete active.map[name];
    active.file.touched = true;
    const cf = claudeFile(state, true);
    removeApproval(cf, name);
    return;
  }
  const active = mcpFileForScope(state, scope, false);
  const disabled = disabledMapForScope(state, scope, false);
  const inActive = Boolean(active.map && Object.hasOwn(active.map, name));
  const inDisabled = Boolean(disabled.map && Object.hasOwn(disabled.map, name));
  if (!inActive && !inDisabled) throw new Error(`MCP server "${name}" no longer exists.`);
  if (inActive) {
    delete active.map[name];
    active.file.touched = true;
  }
  if (inDisabled) {
    delete disabled.map[name];
    disabled.file.touched = true;
  }
}

function skillRoot(scope) {
  if (scope === 'user') return userSkillsDir();
  if (scope === 'project') return projectSkillsDir();
  throw new Error('Unknown skill scope.');
}

function safeSkillPath(root, relativePath) {
  if (typeof relativePath !== 'string' || !relativePath || relativePath.includes('\0')) throw new Error('Invalid file path in skill.');
  const normalized = relativePath.replaceAll('\\', '/');
  if (normalized.startsWith('/') || /^[A-Za-z]:/.test(normalized)) throw new Error('Invalid file path in skill.');
  const parts = normalized.split('/');
  if (parts.some((p) => p === '' || p === '.' || p === '..')) throw new Error('Invalid file path in skill.');
  const target = resolve(root, normalized);
  const base = resolve(root);
  if (target !== base && !target.startsWith(base + sep)) throw new Error('Invalid file path in skill.');
  return { target, relative: normalized };
}

function walkFiles(dir) {
  const out = [];
  const stack = [dir];
  while (stack.length) {
    const current = stack.pop();
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      const stat = lstatSync(full);
      if (stat.isSymbolicLink()) throw new Error('This skill folder contains a symbolic link. Remove it manually first.');
      if (stat.isDirectory()) stack.push(full);
      else if (stat.isFile()) out.push(full);
    }
  }
  return out.sort();
}

function skillRelative(root, full) {
  return full.slice(resolve(root).length + 1).split(sep).join('/');
}

const SKILL_NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;

function validateSkillMd(text, name) {
  if (text.includes('\0')) throw new Error('SKILL.md must be a text file.');
  const fm = parseFrontmatter(text);
  if (!fm) throw new Error('SKILL.md must start with YAML frontmatter (---).');
  if (!fm.name) throw new Error('SKILL.md frontmatter needs a name.');
  if (fm.name !== name) throw new Error(`The skill name must match "name: ${fm.name}" in SKILL.md.`);
  if (!fm.description) throw new Error('SKILL.md frontmatter needs a description.');
}

/** SKILL.md and the other files of an installed skill, for the details view and the editor. Read-only. */
function readSkillDetailNow(scope, name) {
  if (typeof name !== 'string' || !SKILL_NAME.test(name)) throw new Error('Invalid skill.');
  const dir = resolve(skillRoot(scope), name);
  const file = join(dir, 'SKILL.md');
  if (!existsSync(file) || lstatSync(file).isSymbolicLink()) throw new Error(`Skill "${name}" no longer exists.`);
  const size = statSync(file).size;
  // A cut-off SKILL.md must not be editable: saving it would drop the rest.
  const truncated = size > MAX_SKILL_BYTES;
  const content = truncated ? '' : readFileSync(file, 'utf8');
  let files = [];
  try {
    files = walkFiles(dir)
      .map((full) => skillRelative(dir, full))
      .filter((path) => path !== 'SKILL.md')
      .slice(0, MAX_SKILL_FILES);
  } catch {
    // a symbolic link inside the folder: still show SKILL.md, just not the file list
  }
  return { name, scope, content, truncated, files };
}

/** One of an installed skill's other files, read-only. Only paths from the skill's own file list are served. */
function readSkillFileNow(scope, name, path) {
  if (typeof name !== 'string' || !SKILL_NAME.test(name)) throw new Error('Invalid skill.');
  const dir = resolve(skillRoot(scope), name);
  const { target, relative } = safeSkillPath(dir, path);
  if (relative === 'SKILL.md') throw new Error('Invalid file path in skill.');
  const listed = walkFiles(dir).some((full) => full === target);
  if (!listed) throw new Error(`File "${relative}" no longer exists.`);
  if (statSync(target).size > MAX_SKILL_BYTES) return { path: relative, content: '', unsupported: true };
  const bytes = readFileSync(target);
  if (bytes.includes(0)) return { path: relative, content: '', unsupported: true };
  return { path: relative, content: bytes.toString('utf8'), unsupported: false };
}

function planSkillSave(state, change) {
  const { scope, name, content } = change;
  if (typeof name !== 'string' || !SKILL_NAME.test(name)) throw new Error('Invalid skill.');
  if (typeof content !== 'string') throw new Error('Missing SKILL.md content.');
  const bytes = Buffer.from(content, 'utf8');
  if (bytes.length > MAX_SKILL_BYTES) throw new Error('SKILL.md is too large (limit 500 KB).');
  validateSkillMd(content, name);
  const file = join(resolve(skillRoot(scope), name), 'SKILL.md');
  if (!existsSync(file) || lstatSync(file).isSymbolicLink()) throw new Error(`Skill "${name}" no longer exists.`);
  state.set(file, { path: file, kind: 'text', beforeText: readText(file), afterContent: bytes });
}

function planSkillAdd(state, change) {
  const { scope, name, files } = change;
  const root = skillRoot(scope);
  if (typeof name !== 'string' || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(name)) throw new Error('Skill names use lowercase letters, numbers and hyphens (max 64).');
  if (!Array.isArray(files) || files.length === 0) throw new Error('Add a SKILL.md file.');
  if (files.length > MAX_SKILL_FILES) throw new Error(`A skill can contain at most ${MAX_SKILL_FILES} files.`);
  const targetDir = resolve(root, name);
  if (existsSync(targetDir)) throw new Error(`A skill named "${name}" already exists.`);

  let total = 0;
  let skillMd = null;
  const decoded = [];
  for (const file of files) {
    if (!isPlainObject(file) || typeof file.path !== 'string' || typeof file.contentBase64 !== 'string') throw new Error('Invalid file in skill.');
    const { target, relative } = safeSkillPath(targetDir, file.path);
    const bytes = Buffer.from(file.contentBase64, 'base64');
    total += bytes.length;
    if (total > MAX_SKILL_BYTES) throw new Error('Skill files are too large (limit 500 KB).');
    if (relative === 'SKILL.md') skillMd = bytes;
    decoded.push({ target, relative, bytes });
  }
  if (!skillMd) throw new Error('The skill folder needs a SKILL.md at its root.');
  validateSkillMd(skillMd.toString('utf8'), name);

  for (const file of decoded) {
    const entry = { path: file.target, kind: 'text', beforeText: null, afterContent: file.bytes };
    state.set(file.target, entry);
  }
}

function planSkillDelete(state, change) {
  const { scope, name } = change;
  const root = skillRoot(scope);
  if (typeof name !== 'string' || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(name)) throw new Error('Invalid skill.');
  const targetDir = resolve(root, name);
  if (targetDir !== resolve(root) && !targetDir.startsWith(resolve(root) + sep)) throw new Error('Invalid skill.');
  if (!existsSync(targetDir)) throw new Error(`Skill "${name}" no longer exists.`);
  const files = walkFiles(targetDir);
  state.set(`\0delete:${targetDir}`, { path: targetDir, kind: 'removedDir', dir: targetDir, files });
}

function planSkillToggle(state, change) {
  const { scope, name, enabled } = change;
  const root = skillRoot(scope);
  if (typeof name !== 'string' || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(name)) throw new Error('Invalid skill.');
  if (!existsSync(join(root, name, 'SKILL.md'))) throw new Error(`Skill "${name}" no longer exists.`);
  const path = scope === 'project' ? localSettingsPath() : userSettingsPath();
  const file = loadJsonFile(state, path);
  file.touched = true;
  const overrides = ensureObject(file.data, 'skillOverrides');
  overrides[name] = enabled ? 'on' : 'off';
}

function planPluginToggle(state, change) {
  const { id, enabled } = change;
  if (typeof id !== 'string' || !id || id.length > 256 || /[\0\r\n]/.test(id)) throw new Error('Invalid plugin.');
  if (typeof enabled !== 'boolean') throw new Error('Invalid plugin state.');
  const installed = installedPluginsNow().find((entry) => entry.id === id);
  if (!installed) throw new Error(`Plugin "${id}" is not installed for this project.`);
  const current = pluginSettingFor(id);
  if ((current?.enabled === true) === enabled) return; // already in that state

  // Follow Claude Code's precedence (local > project > user) while keeping shared project settings untouched:
  // overriding a project-level setting goes to this project's local settings file.
  const scope = current ? (current.scope === 'user' ? 'user' : 'local') : installed.record.scope === 'user' ? 'user' : 'local';
  const path = scope === 'user' ? userSettingsPath() : localSettingsPath();
  const file = loadJsonFile(state, path);
  file.touched = true;
  const plugins = ensureObject(file.data, 'enabledPlugins');
  plugins[id] = enabled;
}

/** Find every file the change would touch, without writing anything. */
function plan(change) {
  if (!isPlainObject(change) || typeof change.kind !== 'string') throw new Error('Invalid configuration change.');
  const state = new Map();
  switch (change.kind) {
    case 'mcp_upsert':
      planMcpUpsert(state, change);
      break;
    case 'mcp_toggle':
      planMcpToggle(state, change);
      break;
    case 'mcp_tool_permission':
      planMcpToolPermission(state, change);
      break;
    case 'mcp_delete':
      planMcpDelete(state, change);
      break;
    case 'skill_add':
      planSkillAdd(state, change);
      break;
    case 'skill_save':
      planSkillSave(state, change);
      break;
    case 'skill_delete':
      planSkillDelete(state, change);
      break;
    case 'skill_toggle':
      planSkillToggle(state, change);
      break;
    case 'plugin_toggle':
      planPluginToggle(state, change);
      break;
    default:
      throw new Error('Unknown configuration change.');
  }

  const claude = state.get(claudeJsonPath());
  if (claude?.kind === 'json') {
    if (isPlainObject(claude.data.pangolinDisabledMcpServers) && Object.keys(claude.data.pangolinDisabledMcpServers).length === 0) {
      delete claude.data.pangolinDisabledMcpServers;
    }
    const project = claude.data.projects?.[projectKey()];
    if (isPlainObject(project?.pangolinDisabledMcpServers) && Object.keys(project.pangolinDisabledMcpServers).length === 0) {
      delete project.pangolinDisabledMcpServers;
    }
  }

  const changes = [];
  const removals = [];
  for (const entry of state.values()) {
    if (entry.kind === 'removedDir') {
      removals.push(entry.dir);
      for (const full of entry.files) {
        const bytes = readFileSync(full);
        changes.push({
          path: full,
          label: label(full),
          before: bytes,
          after: null,
          kind: 'deleted',
        });
      }
      continue;
    }
    if (entry.kind === 'json') {
      if (!entry.touched) continue;
      const eol = entry.beforeText === null ? '\n' : entry.beforeText.endsWith('\n') ? '\n' : '';
      const indent = entry.beforeText?.match(/^[ \t]+/m)?.[0]?.includes('\t') ? '\t' : '  ';
      const afterText = JSON.stringify(entry.data, null, indent) + eol;
      if (afterText === entry.beforeText) continue;
      changes.push({
        path: entry.path,
        label: label(entry.path),
        before: entry.beforeText,
        after: afterText,
        kind: entry.beforeText === null ? 'added' : 'modified',
        json: true,
      });
      continue;
    }
    if (entry.kind === 'text') {
      const beforeText = entry.beforeText;
      const afterBuffer = entry.afterContent;
      const beforeBuffer = beforeText === null ? null : Buffer.from(beforeText);
      if (Buffer.isBuffer(afterBuffer) && beforeBuffer && beforeBuffer.equals(afterBuffer)) continue;
      changes.push({
        path: entry.path,
        label: label(entry.path),
        before: beforeBuffer,
        after: afterBuffer,
        kind: beforeBuffer === null ? 'added' : 'modified',
      });
    }
  }
  changes.sort((a, b) => a.label.localeCompare(b.label));
  return { changes, removals };
}

function bytesOf(value) {
  if (value === null || value === undefined) return Buffer.alloc(0);
  return Buffer.isBuffer(value) ? value : Buffer.from(value, 'utf8');
}

function tokenFor({ changes, removals }) {
  const hash = createHash('sha256');
  for (const change of changes) {
    hash.update(change.label);
    hash.update('\0');
    hash.update(change.kind);
    hash.update('\0');
    hash.update(bytesOf(change.before));
    hash.update('\0');
    hash.update(bytesOf(change.after));
    hash.update('\0');
  }
  for (const dir of removals.sort()) {
    hash.update(`remove:${dir}\0`);
  }
  return hash.digest('hex');
}

// --- line diff (Myers) ---
function diffOps(a, b) {
  const n = a.length;
  const m = b.length;
  const max = n + m;
  let v = new Map([[1, 0]]);
  const trace = [];
  for (let d = 0; d <= max; d += 1) {
    trace.push(new Map(v));
    for (let k = -d; k <= d; k += 2) {
      let x;
      if (k === -d || (k !== d && (v.get(k - 1) ?? -Infinity) < (v.get(k + 1) ?? -Infinity))) x = v.get(k + 1) ?? 0;
      else x = (v.get(k - 1) ?? 0) + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) {
        x += 1;
        y += 1;
      }
      v.set(k, x);
      if (x >= n && y >= m) {
        const ops = [];
        let px = n;
        let py = m;
        for (let dd = d; dd >= 0; dd -= 1) {
          const vv = trace[dd];
          const kk = px - py;
          let prevK;
          if (kk === -dd || (kk !== dd && (vv.get(kk - 1) ?? -Infinity) < (vv.get(kk + 1) ?? -Infinity))) prevK = kk + 1;
          else prevK = kk - 1;
          const prevX = vv.get(prevK) ?? 0;
          const prevY = prevX - prevK;
          while (px > prevX && py > prevY) {
            ops.push(['same', a[px - 1]]);
            px -= 1;
            py -= 1;
          }
          if (dd > 0) {
            if (px === prevX) {
              ops.push(['add', b[py - 1]]);
              py -= 1;
            } else {
              ops.push(['del', a[px - 1]]);
              px -= 1;
            }
          }
        }
        ops.reverse();
        return ops;
      }
    }
  }
  return [];
}

function splitLines(text) {
  if (text === null) return [];
  if (text === '') return [];
  const lines = text.split('\n');
  if (lines.at(-1) === '') lines.pop();
  return lines;
}

function hunksOf(beforeText, afterText) {
  const before = splitLines(beforeText).map((line) => line.replace(/\r$/, ''));
  const after = splitLines(afterText).map((line) => line.replace(/\r$/, ''));
  const ops = diffOps(before, after);
  const context = 3;
  const changed = [];
  ops.forEach((op, i) => {
    if (op[0] !== 'same') changed.push(i);
  });
  if (!changed.length) return [];
  const ranges = [];
  let start = Math.max(0, changed[0] - context);
  let end = Math.min(ops.length - 1, changed[0] + context);
  for (const index of changed.slice(1)) {
    if (index - context <= end + 1) end = Math.min(ops.length - 1, index + context);
    else {
      ranges.push([start, end]);
      start = Math.max(0, index - context);
      end = Math.min(ops.length - 1, index + context);
    }
  }
  ranges.push([start, end]);
  return ranges.map(([s, e]) =>
    ops.slice(s, e + 1).map(([kind, text]) => ({
      type: kind === 'same' ? 'same' : kind === 'add' ? 'add' : 'del',
      text,
    })),
  );
}

function displayJson(raw) {
  if (raw === null || raw === undefined) return null;
  const text = Buffer.isBuffer(raw) ? raw.toString('utf8') : raw;
  try {
    return JSON.stringify(redactSecrets(JSON.parse(text)), null, 2) + '\n';
  } catch {
    return text;
  }
}

function previewOf(planResult) {
  const files = [];
  for (const change of planResult.changes) {
    const beforeBytes = change.before;
    const afterBytes = change.after;
    const beforeText = beforeBytes === null ? null : Buffer.isBuffer(beforeBytes) ? beforeBytes.toString('utf8') : beforeBytes;
    const afterText = afterBytes === null ? null : Buffer.isBuffer(afterBytes) ? afterBytes.toString('utf8') : afterBytes;
    const binaryBefore = Boolean(beforeBytes && bytesOf(beforeBytes).includes(0));
    const binaryAfter = Boolean(afterBytes && bytesOf(afterBytes).includes(0));
    if (binaryBefore || binaryAfter) {
      const size = bytesOf(afterBytes ?? beforeBytes).length;
      files.push({
        path: change.label,
        kind: 'binary',
        hunks: [[{ type: change.after === null ? 'del' : 'add', text: `${change.after === null ? 'Deleted' : 'Binary file'} (${size} bytes)` }]],
      });
      continue;
    }
    const beforeDisplay = change.json ? displayJson(beforeText) : beforeText;
    const afterDisplay = change.json ? displayJson(afterText) : afterText;
    const hunks = hunksOf(beforeDisplay, afterDisplay);
    const capped = hunks.slice(0, 40).map((lines) => (lines.length > MAX_DIFF_LINES ? lines.slice(0, MAX_DIFF_LINES) : lines));
    const note = capped.length < hunks.length ? `Showing the first ${capped.length} of ${hunks.length} changed sections.` : undefined;
    files.push({ path: change.label, kind: change.kind, hunks: capped, ...(note ? { note } : {}) });
  }
  return { token: tokenFor(planResult), files };
}

function previewConfigNow(change) {
  return previewOf(plan(change));
}

function writeAtomic(path, content, defaultMode) {
  mkdirSync(dirname(path), { recursive: true });
  let mode = defaultMode;
  try {
    mode = statSync(path).mode & 0o777;
  } catch {
    // new file
  }
  const temp = `${path}.pangolin-${process.pid}-${randomUUID()}.tmp`;
  try {
    writeFileSync(temp, content, { mode });
    chmodSync(temp, mode);
    renameSync(temp, path);
  } catch (err) {
    try {
      unlinkSync(temp);
    } catch {
      // best effort
    }
    throw err;
  }
}

function applyConfigNow(change, token) {
  const planResult = plan(change);
  const expected = tokenFor(planResult);
  if (typeof token !== 'string' || token !== expected) {
    throw new Error('The configuration changed on disk after the preview. Review the new diff and try again.');
  }
  for (const dir of planResult.removals) {
    rmSync(dir, { recursive: true, force: true });
  }
  for (const changeFile of planResult.changes) {
    if (changeFile.after === null) {
      try {
        unlinkSync(changeFile.path);
      } catch (err) {
        if (err?.code !== 'ENOENT') throw err;
      }
      continue;
    }
    const defaultMode = changeFile.path.startsWith(resolve(homedir(), '.claude', 'skills')) ? 0o644 : 0o600;
    writeAtomic(changeFile.path, changeFile.after, defaultMode);
  }
  return readConfigNow();
}

export const readConfig = (cwd) => inProject(cwd, readConfigNow);
export const readSkillDetail = (scope, name, cwd) => inProject(cwd, () => readSkillDetailNow(scope, name));
export const readSkillFile = (scope, name, path, cwd) => inProject(cwd, () => readSkillFileNow(scope, name, path));
export const readPluginContents = (id, cwd) => inProject(cwd, () => readPluginContentsNow(id));
export const serverConfigForTest = (server, original, cwd) => inProject(cwd, () => serverConfigForTestNow(server, original));
export const previewConfig = (change, cwd) => inProject(cwd, () => previewConfigNow(change));
export const applyConfig = (change, token, cwd) => inProject(cwd, () => applyConfigNow(change, token));
