import type { ChatMessage, UserItem } from './host.svelte';

/** One user prompt and everything the agent did in answer, in order. */
export type Turn = { user: UserItem; items: ChatMessage[]; live: boolean };

export function groupTurns(messages: readonly ChatMessage[], busy: boolean): Turn[] {
  const turns: Turn[] = [];
  for (const m of messages) {
    if (m.role === 'user') turns.push({ user: m, items: [], live: false });
    else turns.at(-1)?.items.push(m);
  }
  const last = turns.at(-1);
  if (last) last.live = busy;
  return turns;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(1, Math.round(seconds));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}

/** The span as text, or `undefined` for a restored item whose timing Claude did not keep. */
export function spanLabel(startedAt: number | undefined, endedAt: number): string | undefined {
  return startedAt && endedAt > startedAt ? formatDuration((endedAt - startedAt) / 1000) : undefined;
}
