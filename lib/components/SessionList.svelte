<script lang="ts">
  import { resolvedLanguage, t } from '../i18n.svelte';
  import History from '@lucide/svelte/icons/history';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import { Button } from '@/lib/components/ui/button';
  import * as DropdownMenu from '@/lib/components/ui/dropdown-menu';
  import { folderName } from '../project';
  import type { SessionRecord } from '../sessions.svelte';

  let {
    sessions,
    current,
    onopen,
    onrename,
    ondelete,
  }: {
    sessions: SessionRecord[];
    current: string | null;
    onopen: (id: string) => void;
    onrename: (id: string, title: string) => void;
    ondelete: (id: string) => void;
  } = $props();

  const DAY = 86_400_000;
  /** Today / Yesterday / This week / Earlier, from the local midnight so "yesterday" means the calendar day. */
  function bucket(updatedAt: number): string {
    const midnight = new Date().setHours(0, 0, 0, 0);
    if (updatedAt >= midnight) return 'Today';
    if (updatedAt >= midnight - DAY) return 'Yesterday';
    if (updatedAt >= midnight - 6 * DAY) return 'Last 7 days';
    return 'Earlier';
  }
  const groups = $derived.by(() => {
    const out: { label: string; items: SessionRecord[] }[] = [];
    for (const s of sessions) {
      const label = bucket(s.updatedAt);
      const last = out.at(-1);
      if (last?.label === label) last.items.push(s);
      else out.push({ label, items: [s] });
    }
    return out;
  });
  function ago(updatedAt: number): string {
    const seconds = Math.round((updatedAt - Date.now()) / 1000);
    const rtf = new Intl.RelativeTimeFormat(resolvedLanguage(), { numeric: 'auto', style: 'short' });
    if (Math.abs(seconds) < 3600) return rtf.format(Math.round(seconds / 60), 'minute');
    if (Math.abs(seconds) < 86_400) return rtf.format(Math.round(seconds / 3600), 'hour');
    return rtf.format(Math.round(seconds / 86_400), 'day');
  }

  function rename(s: SessionRecord) {
    const title = prompt(t('Rename chat'), s.title);
    if (title) onrename(s.id, title);
  }

  function remove(s: SessionRecord) {
    // Only the extension's record goes; Claude keeps its own session file.
    if (confirm(t('Remove "{title}" from this list?\n\nClaude Code\'s own session file is kept.', { title: s.title }))) ondelete(s.id);
  }
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger>
    {#snippet child({ props })}
      <Button {...props} variant="ghost" size="icon" class="text-muted-foreground" aria-label={t('Chat history')} title={t('Chat history')}>
        <History />
      </Button>
    {/snippet}
  </DropdownMenu.Trigger>

  <DropdownMenu.Content align="start" sideOffset={4} collisionPadding={8} class="max-h-80 w-72 text-xs">
    {#if sessions.length === 0}
      <p class="px-2 py-1.5 text-muted-foreground">{t('No chats yet.')}</p>
    {/if}
    {#each groups as group (group.label)}
      <DropdownMenu.Label class="px-2 pt-2 pb-0.5 text-muted-foreground">{t(group.label)}</DropdownMenu.Label>
      {#each group.items as s (s.id)}
        <DropdownMenu.Item class="group/session gap-1 py-1.5 {s.id === current ? 'bg-accent' : ''}" onSelect={() => onopen(s.id)}>
          <span class="min-w-0 flex-1">
            <span class="block truncate">{s.title}</span>
            <span class="block truncate text-muted-foreground">
              {ago(s.updatedAt)}{s.cwd ? ` · ${folderName(s.cwd)}` : ''}
            </span>
          </span>
          <span class="flex opacity-0 transition-opacity group-hover/session:opacity-100 group-focus/session:opacity-100 group-data-highlighted/session:opacity-100">
            <button
              type="button"
              class="rounded p-1 text-muted-foreground hover:text-foreground"
              aria-label={t('Rename chat')}
              onclick={(e) => { e.stopPropagation(); rename(s); }}
            ><Pencil class="size-3.5" /></button>
            <button
              type="button"
              class="rounded p-1 text-muted-foreground hover:text-destructive"
              aria-label={t('Remove chat')}
              onclick={(e) => { e.stopPropagation(); remove(s); }}
            ><Trash2 class="size-3.5" /></button>
          </span>
        </DropdownMenu.Item>
      {/each}
    {/each}
  </DropdownMenu.Content>
</DropdownMenu.Root>
