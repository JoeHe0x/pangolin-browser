<script lang="ts">
  import { t } from '../i18n.svelte';
  import Clock from '@lucide/svelte/icons/clock';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import X from '@lucide/svelte/icons/x';
  import { Button } from '@/lib/components/ui/button';
  import type { QueuedMessage } from '../host.svelte';
  import { chipOut } from '../motion';
  import Hint from './Hint.svelte';

  let {
    queue,
    onremove,
    onrestore,
  }: {
    queue: QueuedMessage[];
    onremove: (index: number) => void;
    onrestore: (index: number, message: QueuedMessage) => void;
  } = $props();

  type Removed = { key: number; index: number; message: QueuedMessage };
  let removed = $state<Removed[]>([]);
  const timers = new Map<number, ReturnType<typeof setTimeout>>();
  let nextKey = 0;

  function remove(index: number) {
    const message = queue[index];
    if (!message) return;
    onremove(index);
    const key = nextKey++;
    removed = [...removed, { key, index, message }];
    timers.set(key, setTimeout(() => drop(key), 4000));
  }

  function drop(key: number) {
    clearTimeout(timers.get(key));
    timers.delete(key);
    removed = removed.filter((entry) => entry.key !== key);
  }

  function undo(key: number) {
    const entry = removed.find((r) => r.key === key);
    if (!entry) return;
    clearTimeout(timers.get(key));
    timers.delete(key);
    removed = removed.filter((r) => r.key !== key);
    onrestore(entry.index, entry.message);
  }

  $effect(() => () => {
    for (const timer of timers.values()) clearTimeout(timer);
    timers.clear();
  });
</script>

{#snippet removedRow(entry: Removed)}
  <!-- A removed message becomes its own undo slot; the line drains before it closes (DawnUI Dismiss Chip). -->
  <li class="relative flex h-9 items-center overflow-hidden rounded-full border border-border bg-card text-sm text-muted-foreground">
    <button type="button" class="flex min-w-0 flex-1 items-center gap-2 px-3.5 text-left" onclick={() => undo(entry.key)}>
      <RotateCcw class="size-3.5 shrink-0" />
      <span class="min-w-0 flex-1 truncate">{t('Message removed')}</span>
      <span class="shrink-0 text-xs font-medium text-foreground">{t('Undo')}</span>
    </button>
    <span class="dismiss-drain absolute inset-x-0 bottom-0 h-0.5 origin-left bg-ai/60" aria-hidden="true"></span>
  </li>
{/snippet}

{#if queue.length > 0 || removed.length > 0}
  <ul class="mb-2 flex flex-col gap-1 px-1" aria-label={t('Queued messages')}>
    {#each queue as q, i (q)}
      {#each removed.filter((entry) => entry.index === i) as entry (entry.key)}
        {@render removedRow(entry)}
      {/each}
      <li class="flex h-9 items-center gap-2 rounded-full border border-border bg-card px-3.5 text-sm text-muted-foreground" out:chipOut>
        <Clock class="size-3.5 shrink-0" />
        <Hint content={q.text} class="min-w-0 flex-1">
          <span class="min-w-0 flex-1 truncate">{q.text}</span>
        </Hint>
        <Button variant="ghost" size="icon-xs" class="shrink-0 rounded-full" aria-label={t('Remove queued message')} onclick={() => remove(i)}>
          <X />
        </Button>
      </li>
    {/each}
    {#each removed.filter((entry) => entry.index >= queue.length).sort((a, b) => a.index - b.index) as entry (entry.key)}
      {@render removedRow(entry)}
    {/each}
  </ul>
{/if}
