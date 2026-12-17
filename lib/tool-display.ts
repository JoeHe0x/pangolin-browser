import type { Component } from 'svelte';
import Brain from '@lucide/svelte/icons/brain';
import AppWindow from '@lucide/svelte/icons/app-window';
import Bookmark from '@lucide/svelte/icons/bookmark';
import Camera from '@lucide/svelte/icons/camera';
import Clock from '@lucide/svelte/icons/clock';
import Code from '@lucide/svelte/icons/code';
import FilePen from '@lucide/svelte/icons/file-pen';
import FileSearch from '@lucide/svelte/icons/file-search';
import FileText from '@lucide/svelte/icons/file-text';
import FolderSearch from '@lucide/svelte/icons/folder-search';
import Globe from '@lucide/svelte/icons/globe';
import Hourglass from '@lucide/svelte/icons/hourglass';
import Keyboard from '@lucide/svelte/icons/keyboard';
import ListChecks from '@lucide/svelte/icons/list-checks';
import ListTree from '@lucide/svelte/icons/list-tree';
import Bot from '@lucide/svelte/icons/bot';
import MousePointerClick from '@lucide/svelte/icons/mouse-pointer-click';
import MoveVertical from '@lucide/svelte/icons/move-vertical';
import Network from '@lucide/svelte/icons/network';
import Navigation from '@lucide/svelte/icons/navigation';
import PanelTop from '@lucide/svelte/icons/panel-top';
import PanelsTopLeft from '@lucide/svelte/icons/panels-top-left';
import Plug from '@lucide/svelte/icons/plug';
import ScrollText from '@lucide/svelte/icons/scroll-text';
import ScanSearch from '@lucide/svelte/icons/scan-search';
import Search from '@lucide/svelte/icons/search';
import Terminal from '@lucide/svelte/icons/terminal';
import TextCursorInput from '@lucide/svelte/icons/text-cursor-input';
import Timer from '@lucide/svelte/icons/timer';
import X from '@lucide/svelte/icons/x';
import Wrench from '@lucide/svelte/icons/wrench';
import { t } from './i18n.svelte';
import type { ChatMessage } from './host.svelte';
import type { ToolName } from './protocol';

type Icon = Component<{ class?: string }>;

/** Browser tools the panel runs itself (the side panel's tab tools). */
export const PAGE_TOOL_ICONS: Record<ToolName, Icon> = {
  get_page: PanelTop,
  screenshot: Camera,
  snapshot: ScanSearch,
  click: MousePointerClick,
  type: Keyboard,
  select: TextCursorInput,
  navigate: Navigation,
  find_elements: Search,
  get_ax_tree: ListTree,
  scroll_page: MoveVertical,
  wait: Timer,
  wait_for_element: Hourglass,
  list_tabs: PanelsTopLeft,
  open_tab: AppWindow,
  close_tab: X,
  read_console_messages: ScrollText,
  network_recent: Network,
  manage_bookmarks: Bookmark,
  browse_history: Clock,
  evaluate: Code,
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
  snapshot: 'Read page structure',
  click: 'Click element',
  type: 'Type text',
  select: 'Choose option',
  navigate: 'Open page',
  find_elements: 'Find elements',
  get_ax_tree: 'Read accessibility tree',
  scroll_page: 'Scroll page',
  wait: 'Wait',
  wait_for_element: 'Wait for element',
  list_tabs: 'List tabs',
  open_tab: 'Open new tab',
  close_tab: 'Close tab',
  read_console_messages: 'Read console',
  network_recent: 'Read network requests',
  manage_bookmarks: 'Bookmarks',
  browse_history: 'Search history',
  evaluate: 'Run script',
};

type Kind = 'command' | 'search' | 'file' | 'edit' | 'page' | 'tool';

function kindOf(m: ChatMessage): Kind | null {
  if (m.role === 'tool') return 'page';
  if (m.role !== 'mcp') return null;
  if (m.name === 'Bash') return 'command';
  if (m.name === 'Grep' || m.name === 'Glob') return 'search';
  if (m.name === 'Read') return 'file';
  if (['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(m.name)) return 'edit';
  return 'tool';
}

const KIND_ICONS: Record<Kind, Icon> = { command: Terminal, search: FileSearch, file: FileText, edit: FilePen, page: PanelTop, tool: Plug };

/** The icon of the first kind of step in a run; the summary text names the rest. */
export function activityIcon(items: readonly ChatMessage[]): Icon | undefined {
  for (const m of items) {
    const kind = kindOf(m);
    if (kind) return KIND_ICONS[kind];
  }
  return undefined;
}

const COUNT_TEXT: Record<Kind, { done: [string, string]; live: [string, string] }> = {
  command: { done: ['ran {n} command', 'ran {n} commands'], live: ['running {n} command', 'running {n} commands'] },
  search: { done: ['searched {n} time', 'searched {n} times'], live: ['searching {n} time', 'searching {n} times'] },
  file: { done: ['read {n} file', 'read {n} files'], live: ['reading {n} file', 'reading {n} files'] },
  edit: { done: ['edited {n} file', 'edited {n} files'], live: ['editing {n} file', 'editing {n} files'] },
  page: { done: ['{n} page action', '{n} page actions'], live: ['{n} page action', '{n} page actions'] },
  tool: { done: ['used {n} tool', 'used {n} tools'], live: ['using {n} tool', 'using {n} tools'] },
};

/** "Ran 2 commands, read 1 file" (or "Running…" while live): what a run of steps did, in the order each kind first appeared. */
export function activitySummary(items: readonly ChatMessage[], live = false): string {
  const counts = new Map<Kind, number>();
  for (const m of items) {
    const kind = kindOf(m);
    if (kind) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  }
  const tense = live ? 'live' : 'done';
  // Keep each phrase together when a narrow panel wraps the summary at its separators.
  const text = [...counts]
    .map(([kind, n]) => t(COUNT_TEXT[kind][tense][n === 1 ? 0 : 1], { n }).replace(/ /g, '\u00a0'))
    .join(live ? t(' and ') : t(', '));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function failedCount(items: readonly ChatMessage[]): number {
  return items.filter((m) => (m.role === 'tool' || m.role === 'mcp') && m.status === 'error').length;
}

/** A built-in tool call as a weak verb plus its target ("Read" + "README.md"); a command is just its text. */
export function callLabel(name: string, input: string | undefined): { verb?: string; target?: string } {
  const target = inputSummary(input);
  switch (name) {
    case 'Bash':
      return { target };
    case 'Read':
      return { verb: t('Read'), target };
    case 'Edit':
    case 'MultiEdit':
    case 'NotebookEdit':
      return { verb: t('Edited'), target };
    case 'Write':
      return { verb: t('Wrote'), target };
    case 'Grep':
      return { verb: t('Searched'), target };
    case 'Glob':
      return { verb: t('Listed'), target };
    case 'WebFetch':
      return { verb: t('Fetched'), target };
    case 'WebSearch':
      return { verb: t('Searched the web'), target };
    default:
      return { verb: name, target };
  }
}

/** What to show when a step opens: a command as plain text, anything else as its JSON input. */
export function inputDetail(name: string, input: string | undefined): string | undefined {
  if (!input || input === '{}') return undefined;
  if (name === 'Bash') {
    try {
      const command = (JSON.parse(input) as { command?: unknown }).command;
      if (typeof command === 'string') return command;
    } catch {
      // fall through to the raw input
    }
  }
  return input;
}

/** The latest tool call as "Bash git status", for the line shown while the agent works. */
export function currentCall(items: readonly ChatMessage[]): string | undefined {
  const last = items.findLast((m) => m.role === 'tool' || m.role === 'mcp');
  if (!last) return undefined;
  if (last.role === 'tool') return [t(PAGE_TOOL_LABELS[last.name]), last.args?.selector ?? last.args?.url ?? last.args?.text ?? last.args?.query ?? last.args?.expression].filter(Boolean).join(' ');
  const source = /^mcp__.+?__(.+)$/.exec(last.name);
  return [source ? source[1] : last.name, inputSummary(last.input)].filter(Boolean).join(' ');
}
