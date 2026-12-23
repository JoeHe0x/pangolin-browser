<script lang="ts">
  import { tick } from 'svelte';
  import { resolvedLanguage, t } from '../i18n.svelte';
  import Check from '@lucide/svelte/icons/check';
  import History from '@lucide/svelte/icons/history';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import X from '@lucide/svelte/icons/x';
  import { Button } from '@/lib/components/ui/button';
  import * as DropdownMenu from '@/lib/components/ui/dropdown-menu';
  import { Input } from '@/lib/components/ui/input';
  import { Skeleton } from '@/lib/components/ui/skeleton';
  import { folderName } from '../project';
  import type { SessionRecord } from '../sessions.svelte';
  import Hint from './Hint.svelte';

  let {
    sessions,
    loading = false,
    current,
    open = $bindable(false),
    onopen,
    onrename,
    ondelete,
  }: {
    open?: boolean;
    sessions: SessionRecord[];
    loading?: boolean;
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

  // Rename and remove happen in the row itself: a native prompt or confirm would pop over the side panel.
  let editing = $state<string | null>(null);
  let confirming = $state<string | null>(null);
  let renameInput = $state<HTMLInputElement | null>(null);
  let draft = $state('');
  let cancelButton = $state<HTMLButtonElement | null>(null);

  /** The row is swapped out while editing or confirming, so focus falls off the menu; put it back on the row. */
  async function refocusRow(id: string) {
    await tick();
    document.querySelector<HTMLElement>(`[data-session-row="${CSS.escape(id)}"]`)?.focus();
  }

  function endEdit(id: string) {
    editing = null;
    void refocusRow(id);
  }

  function endConfirm(id: string) {
    confirming = null;
    void refocusRow(id);
  }

  async function startRemove(id: string) {
    editing = null;
    confirming = id;
    await tick();
    cancelButton?.focus(); // the safe choice, so a stray Enter doesn't delete
  }

  // The row's pencil / trash buttons are pointer-only (a menu item can't hold tab stops), so the keyboard gets the same actions here.
  function onRowKeydown(e: KeyboardEvent, s: SessionRecord) {
    if (e.key === 'F2') {
      e.preventDefault();
      void startRename(s);
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      void startRemove(s.id);
    }
  }

  async function startRename(s: SessionRecord) {
    confirming = null;
    draft = s.title;
    editing = s.id;
    await tick();
    renameInput?.focus();
    renameInput?.select();
  }

  function saveRename(s: SessionRecord) {
    const title = draft.trim();
    endEdit(s.id);
    if (title && title !== s.title) onrename(s.id, title);
  }

</script>

<DropdownMenu.Root bind:open>
  <DropdownMenu.Trigger>
    {#snippet child({ props })}
      <Hint content={t('Chat history')}>
        <Button {...props} variant="ghost" size="icon" class="text-muted-foreground" aria-label={t('Chat history')}>
          <History />
        </Button>
      </Hint>
    {/snippet}
  </DropdownMenu.Trigger>

  <DropdownMenu.Content align="start" sideOffset={4} collisionPadding={8} class="max-h-80 w-72 text-xs">
    {#if loading && sessions.length === 0}
      <div class="flex flex-col gap-2 p-2" role="status">
        <span class="sr-only">{t('Loading…')}</span>
        {#each Array(3) as _, i (i)}
          <div class="flex flex-col gap-1">
            <Skeleton class="skeleton h-3 w-2/3 animate-none" />
            <Skeleton class="skeleton h-2.5 w-1/3 animate-none" />
          </div>
        {/each}
      </div>
    {:else if sessions.length === 0}
      <p class="px-2 py-1.5 text-muted-foreground">{t('No chats yet.')}</p>
    {/if}
    {#each groups as group (group.label)}
      <DropdownMenu.Label class="px-2 pt-2 pb-0.5 text-muted-foreground">{t(group.label)}</DropdownMenu.Label>
      {#each group.items as s (s.id)}
        {#if editing === s.id}
          <div class="flex items-center gap-1 rounded-xl bg-accent/60 p-1.5">
            <Input
              bind:ref={renameInput}
              bind:value={draft}
              aria-label={t('Rename chat')}
              class="h-7 min-w-0 flex-1 px-2 py-0 text-xs"
              onkeydown={(e) => {
                e.stopPropagation(); // the menu would treat letters as type-ahead
                if (e.key === 'Enter' && !e.isComposing) saveRename(s);
                else if (e.key === 'Escape') endEdit(s.id);
              }}
            />
            <button type="button" class="rounded-lg p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground" aria-label={t('Save')} onclick={() => saveRename(s)}><Check class="size-3.5" /></button>
            <button type="button" class="rounded-lg p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground" aria-label={t('Cancel')} onclick={() => endEdit(s.id)}><X class="size-3.5" /></button>
          </div>
        {:else if confirming === s.id}
          <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
          <!-- Tab doesn't move within a menu, so Delete again confirms and Escape backs out without closing the menu. -->
          <div
            role="group"
            class="flex items-center gap-2 rounded-xl bg-destructive/10 px-2 py-1.5"
            onkeydown={(e) => {
              if (e.key === 'Delete') { e.stopPropagation(); confirming = null; ondelete(s.id); }
              else if (e.key === 'Escape') { e.stopPropagation(); endConfirm(s.id); }
            }}
          >
            <span class="min-w-0 flex-1">
              <span class="block truncate">{t('Remove "{title}"?', { title: s.title })}</span>
              <span class="block text-muted-foreground">{t("Claude Code's own session file is kept.")}</span>
            </span>
            <button type="button" aria-keyshortcuts="Delete" class="rounded-lg px-2 py-1 text-destructive hover:bg-destructive/15" onclick={() => { confirming = null; ondelete(s.id); }}>{t('Remove')}</button>
            <button bind:this={cancelButton} type="button" class="rounded-lg px-2 py-1 text-muted-foreground hover:bg-accent" onclick={() => endConfirm(s.id)}>{t('Cancel')}</button>
          </div>
        {:else}
          <DropdownMenu.Item
            class="group/session gap-1 py-1.5 {s.id === current ? 'bg-accent' : ''}"
            data-session-row={s.id}
            aria-keyshortcuts="F2 Delete"
            onSelect={() => onopen(s.id)}
            onkeydown={(e) => onRowKeydown(e, s)}
          >
            <span class="min-w-0 flex-1">
              <Hint content={s.title} class="flex w-full">
                <span class="block truncate">{s.title}</span>
              </Hint>
              <span class="block truncate text-muted-foreground">
                {ago(s.updatedAt)}{s.cwd ? ` · ${folderName(s.cwd)}` : ''}
              </span>
            </span>
            <span class="flex opacity-0 transition-opacity group-hover/session:opacity-100 group-focus/session:opacity-100 group-data-highlighted/session:opacity-100">
              <button
                type="button"
                class="rounded p-1.5 text-muted-foreground hover:text-foreground"
                aria-label={t('Rename chat')}
                onclick={(e) => { e.stopPropagation(); void startRename(s); }}
              ><Pencil class="size-3.5" /></button>
              <button
                type="button"
                class="rounded p-1.5 text-muted-foreground hover:text-destructive"
                aria-label={t('Remove chat')}
                onclick={(e) => { e.stopPropagation(); void startRemove(s.id); }}
              ><Trash2 class="size-3.5" /></button>
            </span>
          </DropdownMenu.Item>
        {/if}
      {/each}
    {/each}
  </DropdownMenu.Content>
</DropdownMenu.Root>
