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
