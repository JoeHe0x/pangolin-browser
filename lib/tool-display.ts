import type { Component } from 'svelte';
import Brain from '@lucide/svelte/icons/brain';
import Camera from '@lucide/svelte/icons/camera';
import FilePen from '@lucide/svelte/icons/file-pen';
import FileSearch from '@lucide/svelte/icons/file-search';
import FileText from '@lucide/svelte/icons/file-text';
import FolderSearch from '@lucide/svelte/icons/folder-search';
import Globe from '@lucide/svelte/icons/globe';
import Keyboard from '@lucide/svelte/icons/keyboard';
import ListChecks from '@lucide/svelte/icons/list-checks';
import Bot from '@lucide/svelte/icons/bot';
import MousePointerClick from '@lucide/svelte/icons/mouse-pointer-click';
import Navigation from '@lucide/svelte/icons/navigation';
import PanelTop from '@lucide/svelte/icons/panel-top';
import Plug from '@lucide/svelte/icons/plug';
import Terminal from '@lucide/svelte/icons/terminal';
import TextCursorInput from '@lucide/svelte/icons/text-cursor-input';
import Wrench from '@lucide/svelte/icons/wrench';
import { t } from './i18n.svelte';
import type { ChatMessage } from './host.svelte';
import type { ToolName } from './protocol';

type Icon = Component<{ class?: string }>;

/** Browser tools the panel runs itself (the side panel's tab tools). */
export const PAGE_TOOL_ICONS: Record<ToolName, Icon> = {
  get_page: PanelTop,
  screenshot: Camera,
  click: MousePointerClick,
  type: Keyboard,
  select: TextCursorInput,
  navigate: Navigation,
};

/** Claude Code's own tools, by name; an MCP tool falls back to the plug icon. */
const BUILT_IN: Record<string, Icon> = {
  Read: FileText,
  Write: FilePen,
  Edit: FilePen,
  MultiEdit: FilePen,
  NotebookEdit: FilePen,
  Grep: FileSearch,
  Glob: FolderSearch,
  Bash: Terminal,
  WebFetch: Globe,
  WebSearch: Globe,
  TodoWrite: ListChecks,
  Task: Bot,
  Agent: Bot,
};

export const THINKING_ICON: Icon = Brain;

export function mcpToolIcon(name: string): Icon {
  if (name.startsWith('mcp__')) return Plug;
  return BUILT_IN[name] ?? Wrench;
}

const SUMMARY_KEYS = ['file_path', 'path', 'pattern', 'command', 'url', 'query', 'description', 'prompt'];

/** One short line on what a call targets, taken from its JSON input ("README.md", "git status"). */
export function inputSummary(input: string | undefined): string | undefined {
  if (!input) return undefined;
  let value: unknown;
  try {
    value = JSON.parse(input);
  } catch {
    return undefined;
  }
  if (!value || typeof value !== 'object') return undefined;
  const record = value as Record<string, unknown>;
  for (const key of SUMMARY_KEYS) {
    const v = record[key];
    if (typeof v !== 'string' || !v) continue;
    // Paths read better as the file name; everything else is cut to one line.
    const text = key === 'file_path' || key === 'path' ? (v.split(/[\\/]/).filter(Boolean).at(-1) ?? v) : v;
    return text.replace(/\s+/g, ' ').trim();
  }
  return undefined;
}

/** Labels of the page tools; pass through `t()` where shown. */
export const PAGE_TOOL_LABELS: Record<ToolName, string> = {
  get_page: 'Read page',
  screenshot: 'Take screenshot',
  click: 'Click element',
  type: 'Type text',
  select: 'Choose option',
  navigate: 'Open page',
};

type Kind = 'command' | 'file' | 'edit' | 'page' | 'tool';

function kindOf(m: ChatMessage): Kind | null {
  if (m.role === 'tool') return 'page';
  if (m.role !== 'mcp') return null;
  if (m.name === 'Bash') return 'command';
  if (m.name === 'Read' || m.name === 'Grep' || m.name === 'Glob') return 'file';
  if (['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(m.name)) return 'edit';
  return 'tool';
}

const COUNT_TEXT: Record<Kind, [one: string, many: string]> = {
  command: ['ran {n} command', 'ran {n} commands'],
  file: ['read {n} file', 'read {n} files'],
  edit: ['edited {n} file', 'edited {n} files'],
  page: ['{n} page action', '{n} page actions'],
  tool: ['called {n} tool', 'called {n} tools'],
};

/** "ran 2 commands, read 1 file": what a turn did, in the order each kind first appeared. */
export function activitySummary(items: readonly ChatMessage[]): string {
  const counts = new Map<Kind, number>();
  for (const m of items) {
    const kind = kindOf(m);
    if (kind) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  }
  const text = [...counts].map(([kind, n]) => t(COUNT_TEXT[kind][n === 1 ? 0 : 1], { n })).join(t(', '));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The latest tool call as "Bash git status", for the line shown while the agent works. */
export function currentCall(items: readonly ChatMessage[]): string | undefined {
  const last = items.findLast((m) => m.role === 'tool' || m.role === 'mcp');
  if (!last) return undefined;
  if (last.role === 'tool') return [t(PAGE_TOOL_LABELS[last.name]), last.args?.selector ?? last.args?.url ?? last.args?.text].filter(Boolean).join(' ');
  const source = /^mcp__.+?__(.+)$/.exec(last.name);
  return [source ? source[1] : last.name, inputSummary(last.input)].filter(Boolean).join(' ');
}
