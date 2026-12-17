import { t } from './i18n.svelte';
/** Session records kept by the extension (PRD §4.7): id, title, time and project folder; content stays in Claude's session files. */
export type SessionRecord = { id: string; title: string; updatedAt: number; /** Project folder the chat runs in; absent means the home folder. Claude files sessions per folder. */ cwd?: string; /** True after the user renamed the chat here, so automatic titles never replace it. */ renamed?: boolean };

const KEY = 'pangolin.sessions';

export async function loadSessionRecords(): Promise<SessionRecord[]> {
  const saved = (await chrome.storage.local.get(KEY))[KEY] as SessionRecord[] | undefined;
  return (saved ?? []).toSorted((a, b) => b.updatedAt - a.updatedAt).map((record) => ({ ...record, title: cleanTitle(record.title) || t('New chat') }));
}

export async function saveSessionRecords(records: SessionRecord[]) {
  await chrome.storage.local.set({ [KEY]: $state.snapshot(records) });
}

const GENERIC_HEADINGS = new Set([
  'task', 'tasks', 'request', 'context', 'background', 'goal', 'goals', 'objective', 'requirements', 'instructions', 'variables', 'notes',
  '任务', '需求', '背景', '目标', '要求', '说明', '指令', '变量', '限制', '输入', '输出', '步骤', '注意事项',
]);

/** One line of text with common Markdown syntax removed, for readable history titles. */
export function cleanTitle(value: string): string {
  let line = value.replace(/\s+/g, ' ').trim();
  // Strip stacked leading markers such as "> ## Title" or "- **item**".
  for (;;) {
    const next = line.replace(/^(?:#{1,6}\s+|>\s*|[-*+]\s+|\d+[.)]\s+)/, '').trimStart();
    if (next === line) break;
    line = next;
  }
  return line
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__|~~|[*`])/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function titleFrom(prompt: string): string {
  const lines = prompt
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map(cleanTitle)
    .filter(Boolean);
  let index = 0;
  while (index < lines.length - 1 && GENERIC_HEADINGS.has(lines[index]!.replace(/[:：]$/, '').toLowerCase())) index++;
  const line = lines[index] ?? '';
  return line.length > 60 ? `${line.slice(0, 60)}…` : line || t('New chat');
}
