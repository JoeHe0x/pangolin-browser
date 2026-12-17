<script lang="ts">
  import { t } from '../i18n.svelte';
  import Clock from '@lucide/svelte/icons/clock';
  import X from '@lucide/svelte/icons/x';
  import { Button } from '@/lib/components/ui/button';
  import type { QueuedMessage } from '../host.svelte';
  import { chipOut } from '../motion';

  let { queue, onremove }: { queue: QueuedMessage[]; onremove: (index: number) => void } = $props();
</script>

{#if queue.length > 0}
  <ul class="mb-2 flex flex-col gap-1 px-1" aria-label={t('Queued messages')}>
    {#each queue as q, i (q)}
      <li class="flex h-9 items-center gap-2 rounded-full border border-border bg-card px-3.5 text-sm text-muted-foreground" out:chipOut>
        <Clock class="size-3.5 shrink-0" />
        <span class="min-w-0 flex-1 truncate" title={q.text}>{q.text}</span>
        <Button variant="ghost" size="icon-xs" class="shrink-0 rounded-full" aria-label={t('Remove queued message')} onclick={() => onremove(i)}>
          <X />
        </Button>
      </li>
    {/each}
  </ul>
{/if}
