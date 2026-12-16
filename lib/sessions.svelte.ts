import { t } from './i18n.svelte';
/** Session records kept by the extension (PRD §4.7): id, title, time and project folder; content stays in Claude's session files. */
export type SessionRecord = { id: string; title: string; updatedAt: number; /** Project folder the chat runs in; absent means the home folder. Claude files sessions per folder. */ cwd?: string };

const KEY = 'pangolin.sessions';

export async function loadSessionRecords(): Promise<SessionRecord[]> {
  const saved = (await chrome.storage.local.get(KEY))[KEY] as SessionRecord[] | undefined;
  return (saved ?? []).toSorted((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveSessionRecords(records: SessionRecord[]) {
  await chrome.storage.local.set({ [KEY]: $state.snapshot(records) });
}

export function titleFrom(prompt: string): string {
  const line = prompt.trim().split('\n')[0] ?? '';
  return line.length > 60 ? `${line.slice(0, 60)}…` : line || t('New chat');
}
