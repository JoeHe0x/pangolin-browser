/** Native Messaging protocol between the Side Panel and the host. Keep in sync with host/host.mjs. */
export const HOST_NAME = 'com.pangolin.browser';

export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max';
export type PermissionMode = 'default' | 'acceptEdits' | 'bypassPermissions' | 'plan' | 'dontAsk' | 'auto';
/** One selectable model; `efforts` is empty when the model has no effort levels. */
export type ModelOption = { value: string; resolved: string; name: string; description: string; efforts: Effort[] };

export type ToolName =
  | 'get_page'
  | 'screenshot'
  | 'snapshot'
  | 'click'
  | 'type'
  | 'select'
  | 'navigate'
  | 'find_elements'
  | 'get_ax_tree'
  | 'scroll_page'
  | 'wait'
  | 'wait_for_element'
  | 'list_tabs'
  | 'open_tab'
  | 'close_tab'
  | 'read_console_messages'
  | 'network_recent'
  | 'manage_bookmarks'
  | 'browse_history'
  | 'evaluate';
/** Arguments of the browser tools; each tool reads only the fields its host schema declares (host/host.mjs). */
export type ToolArgs = {
  selector?: string;
  text?: string;
  value?: string;
  url?: string;
  direction?: 'up' | 'down' | 'top' | 'bottom';
  seconds?: number;
  limit?: number;
  tabId?: number;
  action?: 'search' | 'add' | 'remove';
  query?: string;
  title?: string;
  id?: string;
  days?: number;
  expression?: string;
  offset?: number;
};
/** A question the agent asks the user (Claude's AskUserQuestion tool). The form always adds a free-text answer. */
export type AgentQuestion = {
  question: string;
  header: string;
  multiSelect?: boolean;
  options: { label: string; description?: string }[];
};

export type ToolContent =
  | { type: 'text'; text: string }
  | { type: 'image'; data: string; mimeType: string };

/** One restored transcript entry; timing is not kept in Claude's session files. */
export type HistoryItem =
  /** `extras`: attachment blocks that came with the prompt, whose content is not replayed. */
  | { role: 'user'; text: string; parentUuid?: string; extras?: number }
  | { role: 'assistant'; text: string }
  | { role: 'thinking'; text: string }
  | { role: 'tool'; name: ToolName; status: 'done' | 'error'; detail?: string }
  /** A tool the agent ran itself (an MCP server's, a built-in): `name` is the full tool name. */
  | { role: 'mcp'; name: string; status: 'done' | 'error'; input?: string; detail?: string };

export type PromptImage = { mimeType: string; data: string };
/** A skill the local Claude Code offers, including built-in, plugin and MCP-provided skills. */
export type CommandInfo = { name: string; description: string; argumentHint: string; builtin?: boolean };
export type CommandKind = 'skill' | 'mcp' | 'plugin' | 'builtin';

export function commandKind(command: CommandInfo): CommandKind {
  if (command.builtin) return 'builtin';
  if (/^mcp(?:__|:|\/)/i.test(command.name) || /\s*\(mcp\)\s*$/i.test(command.name)) return 'mcp';
  if (command.name.includes(':')) return 'plugin';
  return 'skill';
}
/** Current context-window use reported after a completed run. `percent` may exceed 100 when the window is over limit. */
export type ContextUsage = { tokens: number; limit: number; percent: number };

export type ConfigScope = 'user' | 'project' | 'local';
export type SkillScope = 'user' | 'project';
export type McpTransport = 'stdio' | 'http' | 'sse';

/** One env/header row. Secret values are never sent from the host: only `hasValue`; edits send `keep` to preserve them. */
export type ConfigValueEntry = { key: string; value?: string; secret: boolean; hasValue?: boolean; keep?: boolean };

export type McpServerEntry = {
  name: string;
  scope: ConfigScope;
  transport: McpTransport;
  command?: string;
  args?: string[];
  env?: ConfigValueEntry[];
  url?: string;
  headers?: ConfigValueEntry[];
  enabled: boolean;
};

export type SkillEntry = { name: string; scope: SkillScope; description: string; enabled: boolean };
/** An installed Claude Code marketplace plugin, as recorded in `installed_plugins.json` and the merged settings. */
export type PluginEntry = {
  /** `name@marketplace`, the key Claude Code uses in `enabledPlugins`. */
  id: string;
  name: string;
  scope: ConfigScope;
  version: string;
  description: string;
  author?: string;
  enabled: boolean;
};
/** `mcp__<server>__<tool>` rules from the Claude settings files; the host sends no other kind of rule. */
export type ToolRules = { allow: string[]; ask: string[]; deny: string[] };
export type ConfigSnapshot = { mcp: McpServerEntry[]; skills: SkillEntry[]; plugins: PluginEntry[]; toolRules: ToolRules };

export type McpTool = { name: string; description?: string; readOnly?: boolean; destructive?: boolean };
/** Live state of one configured server, as a real run would see it. `error` is clipped and never carries config values. */
export type McpStatus = {
  name: string;
  state: 'connected' | 'failed' | 'needs-auth' | 'pending' | 'disabled';
  error?: string;
  serverInfo?: { name: string; version: string };
  tools?: McpTool[];
};

/** An installed skill's SKILL.md and its other files. `content` is empty when `truncated`, since a cut-off file must not be edited. */
export type SkillDetail = { name: string; scope: SkillScope; content: string; truncated: boolean; files: string[] };

/** What an installed plugin brings with it. `hooks` run commands automatically; `action` is the command (or prompt/url). */
export type PluginContents = {
  id: string;
  skills: string[];
  commands: string[];
  agents: string[];
  hooks: { event: string; matcher?: string; action: string }[];
  mcp: { name: string; transport: string }[];
};

/** One of a skill's other files, read-only. `content` is empty when `unsupported` (binary or too large). */
export type SkillFile = { path: string; content: string; unsupported: boolean };

export type DiffLine = { type: 'same' | 'add' | 'del'; text: string };
export type ConfigDiffFile = {
  path: string;
  kind: 'added' | 'modified' | 'deleted' | 'binary';
  hunks: DiffLine[][];
  note?: string;
};
export type ConfigPreview = { token: string; files: ConfigDiffFile[] };

export type McpServerInput = {
  name: string;
  scope: ConfigScope;
  transport: McpTransport;
  command?: string;
  args?: string[];
  env?: ConfigValueEntry[];
  url?: string;
  headers?: ConfigValueEntry[];
  enabled?: boolean;
};

export type ConfigChange =
  | { kind: 'mcp_upsert'; original?: { name: string; scope: ConfigScope }; server: McpServerInput }
  | { kind: 'mcp_toggle'; name: string; scope: ConfigScope; enabled: boolean }
  | { kind: 'mcp_delete'; name: string; scope: ConfigScope }
  /** `default` removes the rule. Written to Claude's permission settings, so the CLI applies it itself. */
  | { kind: 'mcp_tool_permission'; name: string; scope: ConfigScope; tool: string; mode: 'default' | 'allow' | 'ask' }
  | { kind: 'skill_toggle'; name: string; scope: SkillScope; enabled: boolean }
  | { kind: 'plugin_toggle'; id: string; enabled: boolean }
  | { kind: 'skill_save'; scope: SkillScope; name: string; content: string }
  | { kind: 'skill_add'; scope: SkillScope; name: string; files: { path: string; contentBase64: string }[] }
  | { kind: 'skill_delete'; name: string; scope: SkillScope };

/** What the host can tell about itself and the local Claude Code; nothing that identifies the account. */
export type HostInfo = {
  node: string;
  platform: string;
  claudeCodeVersion?: string;
  /** `local`: the user's own Claude Code; `bundled`: the copy shipped with the Agent SDK. */
  claudeCodeSource?: 'local' | 'bundled';
  sdkVersion?: string;
  account: { signedIn: boolean; provider?: string; plan?: string } | null;
};

export type ClientMessage =
  /** `context` blocks (files, pages, the picked element) go ahead of `text`, which is what the user typed. `files` are too long for that: the host stores them and the agent reads them with Read/Grep. */
  | { type: 'prompt'; id: string; text: string; context?: string[]; images?: PromptImage[]; files?: { name: string; text: string }[]; sessionId?: string; model?: string; effort?: Effort; cwd?: string }
  /** `cwd` is the project folder; absent means the home folder. Every message that touches Claude Code state carries it. */
  | { type: 'list_models'; cwd?: string }
  /** Ask the host to open the system folder dialog; the browser cannot return absolute paths. Answered by `folder`. */
  | { type: 'pick_folder'; id: string }
  /** Three prompt ideas for the page, written in `language` (its name, e.g. "English"). `avoid` lists ones already shown. Answered by `suggestions`. */
  | { type: 'suggest'; id: string; page: { title: string; url: string; text: string }; avoid: string[]; /** What the user asked before on this site, newest first. */ history: string[]; language: string; model?: string; cwd?: string }
  | { type: 'load_session'; sessionId: string; cwd?: string }
  /** Refresh the history titles from Claude Code's own session metadata. */
  | { type: 'sync_session_titles'; sessions: { sessionId: string; cwd?: string }[] }
  | { type: 'rename_session'; sessionId: string; title: string; cwd?: string }
  | { type: 'fork_session'; sessionId: string; upToMessageId: string; cwd?: string }
  | { type: 'cancel'; id: string }
  | { type: 'tool_result'; callId: string; ok: true; content: ToolContent[] }
  | { type: 'tool_result'; callId: string; ok: false; error: string }
  | { type: 'permission_reply'; requestId: string; allow: boolean }
  /** The user's answers keyed by question text; absent when the form was dismissed. */
  | { type: 'question_reply'; requestId: string; answers?: Record<string, string> }
  /** Change `permissions.defaultMode` in the user's Claude settings. */
  | { type: 'set_permission_mode'; mode: PermissionMode; cwd?: string }
  | { type: 'config_read'; id: string; cwd?: string }
  /** Start the configured MCP servers briefly and report connection state and tools. Slower than `config_read`. */
  | { type: 'config_status'; id: string; cwd?: string }
  /** Try an unsaved server on its own. `original` lets kept secrets be read from the saved entry. */
  | { type: 'config_skill'; id: string; scope: SkillScope; name: string; file?: string; cwd?: string }
  | { type: 'config_plugin'; id: string; pluginId: string; cwd?: string }
  | { type: 'config_test'; id: string; server: McpServerInput; original?: { name: string; scope: ConfigScope } }
  /** Without `token` this asks for a diff preview; with it, applies the reviewed plan. */
  | { type: 'config_write'; id: string; change: ConfigChange; token?: string };

export type HostMessage =
  | { type: 'ready'; version: string }
  | { type: 'session'; id: string; sessionId: string; model: string; permissionMode?: PermissionMode }
  | { type: 'permission_mode'; mode: PermissionMode; error?: string }
  | { type: 'models'; models: ModelOption[]; error?: string }
  | { type: 'commands'; commands: CommandInfo[] }
  | ({ type: 'info' } & HostInfo)
  | { type: 'history'; sessionId: string; items: HistoryItem[]; lastUuid?: string; error?: string }
  | { type: 'context_usage'; sessionId: string; contextUsage: ContextUsage }
  | { type: 'session_titles'; titles: { sessionId: string; title: string }[] }
  | { type: 'forked'; from: string; sessionId: string; error?: string }
  | { type: 'delta'; id: string; text: string }
  | { type: 'thinking'; id: string; text: string }
  | { type: 'tool_use'; id: string; callId: string; name: string; input?: string }
  | { type: 'tool_end'; id: string; callId: string; ok: boolean; content: string }
  | { type: 'tool_request'; id: string; callId: string; name: ToolName; args?: ToolArgs }
  | { type: 'permission_request'; id: string; requestId: string; tool: string; input: Record<string, unknown>; askRule?: boolean }
  | { type: 'question_request'; id: string; requestId: string; questions: AgentQuestion[] }
  | { type: 'done'; id: string; text: string; lastUuid?: string; contextUsage?: ContextUsage }
  | { type: 'error'; id: string; message: string }
  | { type: 'suggestions'; id: string; items: string[] }
  | { type: 'folder'; id: string; path?: string; cancelled?: boolean; error?: string }
  | { type: 'config'; id: string; snapshot?: ConfigSnapshot; preview?: ConfigPreview; status?: McpStatus[]; tested?: McpStatus; skill?: SkillDetail; skillFile?: SkillFile; plugin?: PluginContents; applied?: boolean; error?: string };
