<script lang="ts">
  import { t } from '../i18n.svelte';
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
    {#each sessions as s (s.id)}
      <DropdownMenu.Item class="group/session gap-1 py-1.5 {s.id === current ? 'bg-accent' : ''}" onSelect={() => onopen(s.id)}>
        <span class="min-w-0 flex-1">
          <span class="block truncate">{s.title}</span>
          <span class="block truncate text-muted-foreground">
            {new Date(s.updatedAt).toLocaleString()}{s.cwd ? ` · ${folderName(s.cwd)}` : ''}
          </span>
        </span>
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
      </DropdownMenu.Item>
    {/each}
  </DropdownMenu.Content>
</DropdownMenu.Root>
