// Native Messaging host: bridges the Side Panel to a local Claude Code session through the Agent SDK.
// stdout carries only framed protocol messages; every log goes to stderr.
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { arch, homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createSdkMcpServer, forkSession, getSessionMessages, query, renameSession, tool } from '@anthropic-ai/claude-agent-sdk';
import { z } from 'zod';
import { applyConfig, previewConfig, readConfig, readSkillDetail, serverConfigForTest } from './config.mjs';

const VERSION = '0.1.0';
const TOOL_TIMEOUT_MS = 30_000;
const runs = new Map(); // request id -> AbortController
const waiting = new Map(); // callId / requestId -> resolve(reply from the Side Panel)

function send(msg) {
  const body = Buffer.from(JSON.stringify(msg), 'utf8');
  const header = Buffer.alloc(4);
  header.writeUInt32LE(body.length);
  process.stdout.write(Buffer.concat([header, body]));
}

let modelsPromise = null;
let commandList = [];
let account = null; // filled while the model list loads; never holds the email or organization

/** Versions and sign-in state for the Side Panel's diagnostics. No paths, no account identity, no secrets. */
function diagnostics() {
  let claudeCodeVersion;
  let sdkVersion;
  try {
    // The package does not export its own package.json, so read it next to the module that is loaded.
    const entry = fileURLToPath(import.meta.resolve('@anthropic-ai/claude-agent-sdk'));
    const dir = entry.slice(0, entry.lastIndexOf('node_modules') + 'node_modules'.length);
    const pkg = JSON.parse(readFileSync(`${dir}/@anthropic-ai/claude-agent-sdk/package.json`, 'utf8'));
    claudeCodeVersion = pkg.claudeCodeVersion;
    sdkVersion = pkg.version;
  } catch {
    // versions are optional
  }
  return {
    type: 'info',
    node: process.version,
    platform: `${process.platform} ${arch()}`,
    claudeCodeVersion,
    sdkVersion,
    account,
  };
}

/** List the selectable models once. An idle streaming input keeps the query from sending any prompt. */
function loadModels() {
  modelsPromise ??= (async () => {
    let release;
    const idle = (async function* () {
      await new Promise((resolve) => (release = resolve));
    })();
    const abort = new AbortController();
    const q = query({ prompt: idle, options: { abortController: abort, cwd: homedir(), tools: [] } });
    try {
      commandList = await q.supportedCommands().then(
        (list) => list.map((c) => ({ name: c.name, description: c.description, argumentHint: c.argumentHint })),
        () => [], // commands are a convenience; the model list is what matters
      );
      account = await q.accountInfo().then(
        (a) => ({
          signedIn: Boolean(a.email || a.tokenSource || a.apiKeySource) || (!!a.apiProvider && a.apiProvider !== 'firstParty'),
          provider: a.apiProvider,
          plan: a.subscriptionType,
        }),
        () => null,
      );
      const list = await q.supportedModels();
      return list
        .filter((m) => m.value !== 'default') // "default" resolves differently from what Claude Code actually uses
        .map((m) => ({
          value: m.value,
          resolved: m.resolvedModel ?? m.value,
          name: m.displayName,
          description: m.description,
          efforts: m.supportsEffort ? (m.supportedEffortLevels ?? []) : [],
        }));
    } finally {
      release?.();
      abort.abort();
    }
  })().catch((err) => {
    modelsPromise = null; // let the next request retry
    throw err;
  });
  return modelsPromise;
}

const MCP_PROBE_MS = 10_000;
const clipText = (text, max) => (typeof text === 'string' && text.length > max ? `${text.slice(0, max)}…` : text);
let mcpProbe = null;
const TEST_SERVER = 'pangolin-test';

/** Start Claude Code with an idle input and report the MCP servers once none is still connecting. */
async function probeMcp(options = {}) {
  let release;
  const idle = (async function* () {
    await new Promise((resolve) => (release = resolve));
  })();
  const abort = new AbortController();
  const q = query({ prompt: idle, options: { abortController: abort, cwd: homedir(), tools: [], ...options } });
  try {
    const deadline = Date.now() + MCP_PROBE_MS;
    let list = await q.mcpServerStatus();
    while ((list.length === 0 || list.some((s) => s.status === 'pending')) && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      list = await q.mcpServerStatus();
    }
    return list.map((s) => ({
      name: s.name,
      state: s.status,
      error: s.status === 'failed' ? clipText(s.error, 300) : undefined,
      serverInfo: s.serverInfo,
      tools: s.tools?.slice(0, 200).map((t) => ({
        name: t.name,
        description: clipText(t.description, 300),
        readOnly: t.annotations?.readOnly,
        destructive: t.annotations?.destructive,
      })),
    }));
  } finally {
    release?.();
    abort.abort();
  }
}

/**
 * Connection state and tool list of the configured MCP servers, as a real run would see them (same cwd and settings).
 * Config values (env, headers) are never returned, and error text is clipped, since a failing server may echo what it was started with.
 */
function loadMcpStatus() {
  mcpProbe ??= probeMcp().finally(() => {
    mcpProbe = null;
  });
  return mcpProbe;
}

/** Try an unsaved server from the form on its own. The user asked for it by pressing Test, and sees the command first. */
async function testMcpServer(server, original) {
  const config = serverConfigForTest(server, original);
  const list = await probeMcp({ strictMcpConfig: true, mcpServers: { [TEST_SERVER]: config } });
  const result = list.find((s) => s.name === TEST_SERVER);
  if (!result) throw new Error('Claude Code did not report this server.');
  return { ...result, name: server.name };
}

async function sendModels() {
  try {
    send({ type: 'models', models: await loadModels() });
    send({ type: 'commands', commands: commandList });
    send(diagnostics());
  } catch (err) {
    console.error(err);
    send({ type: 'models', models: [], error: err instanceof Error ? err.message : String(err) });
  }
}

/** Send a request to the Side Panel and wait for its reply; cancelling the run (or the deadline) rejects. */
function ask(message, key, signal, timeoutMs) {
  return new Promise((resolve, reject) => {
    let timer;
    const finish = (settle, value) => {
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
      waiting.delete(key);
      settle(value);
    };
    const onAbort = () => finish(reject, new Error('Run cancelled'));
    if (signal.aborted) return onAbort();
    signal.addEventListener('abort', onAbort, { once: true });
    if (timeoutMs) timer = setTimeout(() => finish(reject, new Error('The browser did not respond in time')), timeoutMs);
    waiting.set(key, (reply) => finish(resolve, reply));
    send(message);
  });
}

/** Browser tools run in the Side Panel; this in-process MCP server only forwards the calls. */
function browserServer(runId, signal) {
  const forward = (name) => async (args = {}) => {
    try {
      const callId = randomUUID();
      const reply = await ask({ type: 'tool_request', id: runId, callId, name, args }, callId, signal, TOOL_TIMEOUT_MS);
      if (reply.ok) return { content: reply.content };
      return { content: [{ type: 'text', text: reply.error }], isError: true };
    } catch (err) {
      return { content: [{ type: 'text', text: err instanceof Error ? err.message : String(err) }], isError: true };
    }
  };
  const readOnly = { annotations: { readOnlyHint: true } };
  return createSdkMcpServer({
    name: 'browser',
    tools: [
      tool('get_page', "Read the title, URL and main text of the user's current browser tab.", {}, forward('get_page'), readOnly),
      tool('screenshot', "Capture the visible area of the user's current browser tab as an image.", {}, forward('screenshot'), readOnly),
      tool(
        'click',
        "Click an element on the user's current tab, identified by a CSS selector (for example the one from an element the user selected). The user confirms each click.",
        { selector: z.string().min(1).max(1000) },
        forward('click'),
      ),
      tool(
        'type',
        "Type text into an input, textarea or editable element on the user's current tab, identified by a CSS selector. Replaces the current value. The user confirms each use.",
        { selector: z.string().min(1).max(1000), text: z.string().max(10000) },
        forward('type'),
      ),
      tool(
        'select',
        "Choose an option in a <select> dropdown on the user's current tab, identified by a CSS selector. `value` matches the option's value or its visible label. The user confirms each use.",
        { selector: z.string().min(1).max(1000), value: z.string().max(1000) },
        forward('select'),
      ),
      tool(
        'navigate',
        "Navigate the user's current tab to an http(s) URL. The user confirms each use and sees the URL first.",
        { url: z.url().max(2000) },
        forward('navigate'),
      ),
    ],
  });
}

/** Read-only browser tools run without asking. Listed here, not in `allowedTools`, so `canUseTool` still sees every call. */
const PRE_APPROVED = new Set(['mcp__browser__get_page', 'mcp__browser__screenshot']);
const MAX_TOOL_TEXT = 4000; // a Native Messaging reply to Chrome is capped at 1 MB; a tool call is only shown, not replayed
const clip = (text) => (text.length > MAX_TOOL_TEXT ? `${text.slice(0, MAX_TOOL_TEXT)}…` : text);
const toolResultText = (content) =>
  typeof content === 'string' ? content : (content ?? []).map((c) => (c.type === 'text' ? c.text : '[image]')).join('\n');

const BROWSER_TOOLS = new Set(['get_page', 'screenshot', 'click', 'type', 'select', 'navigate']);

/** Flatten a Claude session transcript into the entries the Side Panel draws. */
function toHistory(messages) {
  const items = [];
  let prev; // uuid of the message before the current one
  const tools = new Map(); // tool_use id -> its item, to attach the result
  for (const m of messages) {
    if (m.parent_tool_use_id) continue; // subagent traffic
    const content = m.message?.content;
    const blocks = typeof content === 'string' ? [{ type: 'text', text: content }] : Array.isArray(content) ? content : [];
    if (m.type === 'user') {
      for (const b of blocks) {
        const item = b.type === 'tool_result' ? tools.get(b.tool_use_id) : undefined;
        if (!item) continue;
        if (b.is_error) item.status = 'error';
        const parts = typeof b.content === 'string' ? [{ type: 'text', text: b.content }] : (b.content ?? []);
        item.detail = item.role === 'mcp' ? clip(toolResultText(b.content)) : parts.map((c) => (c.type === 'text' ? c.text : '[image]')).join('\n');
      }
      // What the user typed is the last text block; blocks before it are attachments and context.
      const shown = blocks.filter((b) => b.type === 'text' || b.type === 'image');
      const text = shown.findLast((b) => b.type === 'text')?.text;
      if (text) items.push({ role: 'user', text, parentUuid: prev, extras: shown.length - 1 || undefined });
    } else if (m.type === 'assistant') {
      for (const b of blocks) {
        if (b.type === 'text' && b.text) items.push({ role: 'assistant', text: b.text });
        else if (b.type === 'thinking' && b.thinking) items.push({ role: 'thinking', text: b.thinking });
        else if (b.type === 'tool_use') {
          const browser = b.name?.startsWith('mcp__browser__') ? b.name.slice('mcp__browser__'.length) : null;
          if (browser && !BROWSER_TOOLS.has(browser)) continue;
          const item = browser
            ? { role: 'tool', name: browser, status: 'done' }
            : { role: 'mcp', name: b.name, status: 'done', input: clip(JSON.stringify(b.input ?? {}, null, 2)) };
          tools.set(b.id, item);
          items.push(item);
        }
      }
    }
    prev = m.uuid;
  }
  return items;
}

async function loadSession(sessionId) {
  try {
    const messages = await getSessionMessages(sessionId, { dir: homedir() });
    const main = messages.filter((m) => !m.parent_tool_use_id);
    send({ type: 'history', sessionId, items: toHistory(main), lastUuid: main.at(-1)?.uuid });
  } catch (err) {
    console.error(err);
    send({ type: 'history', sessionId, items: [], error: err instanceof Error ? err.message : String(err) });
  }
}

async function fork(sessionId, upToMessageId) {
  try {
    const { sessionId: forked } = await forkSession(sessionId, { dir: homedir(), upToMessageId });
    send({ type: 'forked', from: sessionId, sessionId: forked });
  } catch (err) {
    console.error(err);
    send({ type: 'forked', from: sessionId, sessionId: '', error: err instanceof Error ? err.message : String(err) });
  }
}

/** A plain string when only text was typed (so slash commands work); otherwise one message of content blocks. */
function promptInput(text, context = [], images = []) {
  if (!context.length && !images.length) return text;
  // A slash command is only recognised at the start of a plain string, so its attachments follow as text.
  if (text.startsWith('/')) return [text, ...context].join('\n\n');
  const content = [
    ...images.map((i) => ({ type: 'image', source: { type: 'base64', media_type: i.mimeType, data: i.data } })),
    ...context.map((c) => ({ type: 'text', text: c })),
    { type: 'text', text },
  ];
  return (async function* () {
    yield { type: 'user', message: { role: 'user', content }, parent_tool_use_id: null };
  })();
}

async function runPrompt(req, attempt = 1) {
  const { id, text, context, images, sessionId, model, effort } = req;
  const abort = new AbortController();
  runs.set(id, abort);
  let full = '';
  const browserCalls = new Set(); // tool_use ids of the browser tools, whose results the panel already has
  let lastUuid; // newest message of the main conversation, the anchor for rewinding to the next turn
  try {
    const stream = query({
      prompt: promptInput(text, context, images),
      options: {
        abortController: abort,
        cwd: homedir(),
        resume: sessionId,
        ...(typeof model === 'string' && model ? { model } : {}), // absent: follow the local Claude Code setting
        ...(typeof effort === 'string' && effort ? { effort } : {}),
        includePartialMessages: true,
        thinking: { type: 'adaptive', display: 'summarized' }, // newer models omit thinking text unless asked
        tools: [], // no built-in tools (Bash, file access); only the browser tools below
        mcpServers: { browser: browserServer(id, abort.signal) },
        // Anything but the read-only browser tools is confirmed by the user in the Side Panel.
        canUseTool: async (toolName, input, { signal }) => {
          if (PRE_APPROVED.has(toolName)) return { behavior: 'allow', updatedInput: input };
          const requestId = randomUUID();
          const reply = await ask({ type: 'permission_request', id, requestId, tool: toolName, input }, requestId, signal);
          return reply.allow
            ? { behavior: 'allow', updatedInput: input }
            : { behavior: 'deny', message: 'The user denied this action.' };
        },
      },
    });
    for await (const m of stream) {
      if ((m.type === 'assistant' || m.type === 'user') && m.uuid && !m.parent_tool_use_id) lastUuid = m.uuid;
      if ((m.type === 'assistant' || m.type === 'user') && !m.parent_tool_use_id && Array.isArray(m.message?.content)) {
        // Tools the agent runs itself (MCP servers, built-ins). The browser tools already reach the panel as tool_request.
        for (const b of m.message.content) {
          if (b.type === 'tool_use' && !b.name.startsWith('mcp__browser__')) {
            send({ type: 'tool_use', id, callId: b.id, name: b.name, input: clip(JSON.stringify(b.input ?? {}, null, 2)) });
          } else if (b.type === 'tool_result' && !browserCalls.has(b.tool_use_id)) {
            send({ type: 'tool_end', id, callId: b.tool_use_id, ok: !b.is_error, content: clip(toolResultText(b.content)) });
          }
          if (b.type === 'tool_use' && b.name.startsWith('mcp__browser__')) browserCalls.add(b.id);
        }
      }
      if (m.type === 'system' && m.subtype === 'init') {
        send({ type: 'session', id, sessionId: m.session_id, model: m.model });
      } else if (m.type === 'stream_event') {
        const e = m.event;
        if (e.type === 'content_block_delta' && e.delta.type === 'text_delta') {
          full += e.delta.text;
          send({ type: 'delta', id, text: e.delta.text });
        } else if (e.type === 'content_block_delta' && e.delta.type === 'thinking_delta') {
          send({ type: 'thinking', id, text: e.delta.thinking });
        }
      } else if (m.type === 'result') {
        if (m.is_error) throw new Error(m.errors?.join('; ') || m.result || 'Agent run failed');
        // Local slash commands (/context, /compact) answer in one finished message, not as a stream.
        if (!full && typeof m.result === 'string' && m.result) {
          full = m.result;
          send({ type: 'delta', id, text: m.result });
        }
        send({ type: 'done', id, text: full, lastUuid });
        return;
      }
    }
    send({ type: 'done', id, text: full, lastUuid });
  } catch (err) {
    console.error(err);
    // The first launch of claude.exe can hit a transient EBUSY (likely an antivirus scan); retry before any output.
    if (err?.code === 'EBUSY' && attempt < 3 && !full) {
      await new Promise((r) => setTimeout(r, 500 * attempt));
      return await runPrompt(req, attempt + 1); // await keeps the abort handle registered until the retry ends
    }
    if (abort.signal.aborted) send({ type: 'done', id, text: full, lastUuid });
    else send({ type: 'error', id, message: err instanceof Error ? err.message : String(err) });
  } finally {
    runs.delete(id);
  }
}

function handle(msg) {
  if (msg.type === 'prompt') void runPrompt(msg);
  else if (msg.type === 'cancel') runs.get(msg.id)?.abort();
  else if (msg.type === 'list_models') void sendModels();
  else if (msg.type === 'load_session') void loadSession(msg.sessionId);
  else if (msg.type === 'rename_session') void renameSession(msg.sessionId, msg.title, { dir: homedir() }).catch((err) => console.error(err));
  else if (msg.type === 'fork_session') void fork(msg.sessionId, msg.upToMessageId);
  else if (msg.type === 'tool_result') waiting.get(msg.callId)?.(msg);
  else if (msg.type === 'permission_reply') waiting.get(msg.requestId)?.(msg);
  else if (msg.type === 'config_read') {
    try {
      send({ type: 'config', id: msg.id, snapshot: readConfig() });
    } catch (err) {
      send({ type: 'config', id: msg.id, error: err instanceof Error ? err.message : 'Could not read configuration.' });
    }
  } else if (msg.type === 'config_status') {
    loadMcpStatus().then(
      (status) => send({ type: 'config', id: msg.id, status }),
      (err) => {
        console.error(err);
        send({ type: 'config', id: msg.id, error: err instanceof Error ? err.message : 'Could not check MCP servers.' });
      },
    );
  } else if (msg.type === 'config_skill') {
    try {
      send({ type: 'config', id: msg.id, skill: readSkillDetail(msg.scope, msg.name) });
    } catch (err) {
      send({ type: 'config', id: msg.id, error: err instanceof Error ? err.message : 'Could not read the skill.' });
    }
  } else if (msg.type === 'config_test') {
    testMcpServer(msg.server, msg.original).then(
      (result) => send({ type: 'config', id: msg.id, tested: result }),
      (err) => send({ type: 'config', id: msg.id, error: err instanceof Error ? err.message : 'Could not test the server.' }),
    );
  } else if (msg.type === 'config_write') {
    try {
      if (typeof msg.token === 'string') {
        const snapshot = applyConfig(msg.change, msg.token);
        send({ type: 'config', id: msg.id, snapshot, applied: true });
      } else {
        send({ type: 'config', id: msg.id, preview: previewConfig(msg.change) });
      }
    } catch (err) {
      send({ type: 'config', id: msg.id, error: err instanceof Error ? err.message : 'Configuration update failed.' });
    }
  }
}

let buffer = Buffer.alloc(0);
process.stdin.on('data', (chunk) => {
  buffer = Buffer.concat([buffer, chunk]);
  while (buffer.length >= 4) {
    const length = buffer.readUInt32LE(0);
    if (buffer.length < 4 + length) break;
    const raw = buffer.subarray(4, 4 + length).toString('utf8');
    buffer = buffer.subarray(4 + length);
    try {
      handle(JSON.parse(raw));
    } catch (err) {
      console.error('bad message', err);
    }
  }
});
process.stdin.on('end', () => {
  for (const abort of runs.values()) abort.abort();
  process.exit(0);
});

send({ type: 'ready', version: VERSION });
