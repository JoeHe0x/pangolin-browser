<script lang="ts">
  import { t } from '../i18n.svelte';
  import Check from '@lucide/svelte/icons/check';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import X from '@lucide/svelte/icons/x';
  import type { ChatMessage, UserItem } from '../host.svelte';
  import { activitySummary, currentCall } from '../tool-display';
  import { formatDuration, spanLabel } from '../turns';

  let {
    user,
    items,
    live,
    expanded,
    ontoggle,
    onretry,
  }: { user: UserItem; items: ChatMessage[]; live: boolean; expanded: boolean; ontoggle: () => void; onretry?: () => void } = $props();

  let now = $state(Date.now());
  $effect(() => {
    if (!live) return;
    const timer = setInterval(() => (now = Date.now()), 1000);
    return () => clearInterval(timer);
  });

  const label = $derived.by(() => {
    if (user.endedAt === undefined && user.outcome === undefined) return t('Working for {span}', { span: formatDuration((now - (user.startedAt ?? now)) / 1000) });
    // A restored turn has no clock, so the label drops the duration.
    const span = user.endedAt === undefined ? undefined : spanLabel(user.startedAt, user.endedAt);
    if (user.outcome === 'interrupted') return span ? t('Interrupted after {span}', { span }) : t('Interrupted');
    if (user.outcome === 'failed') return span ? t('Failed after {span}', { span }) : t('Failed');
    return span ? t('Worked for {span}', { span }) : t('Worked');
  });
  const summary = $derived(activitySummary(items));
  const current = $derived(live ? currentCall(items) : undefined);
  const failed = $derived(user.outcome === 'failed');
  const stopped = $derived(user.outcome === 'interrupted');
</script>

<!-- The duration and what the agent did; it toggles the turn's thinking and tool steps. -->
<button
  type="button"
  class="flex w-full min-w-0 items-start gap-1.5 py-0.5 text-left text-xs text-muted-foreground transition-colors hover:text-foreground {failed ? 'text-destructive' : ''}"
  aria-expanded={expanded}
  onclick={ontoggle}
>
  <ChevronRight class="mt-px size-3.5 shrink-0 transition-transform {expanded ? 'rotate-90' : ''}" />
  {#if summary}
    <span class="min-w-0 break-words {live ? 'shimmer' : ''}">{summary}</span>
    {#if !live}
      {#if failed || stopped}<X class="mt-px size-3.5 shrink-0" />{:else}<Check class="mt-px size-3.5 shrink-0 text-success" />{/if}
    {/if}
    <span class="ml-auto shrink-0 pl-2 tabular-nums text-muted-foreground/70">{label}</span>
  {:else}
    <span class="shrink-0 {live ? 'shimmer' : ''}">{label}</span>
    {#if !live}
      {#if failed || stopped}<X class="mt-px size-3.5 shrink-0" />{:else}<Check class="mt-px size-3.5 shrink-0 text-success" />{/if}
    {/if}
  {/if}
</button>
{#if current}
  <p class="-mt-1 truncate pl-5 font-code text-xs text-muted-foreground/70">{current}</p>
{/if}
{#if onretry && (failed || stopped)}
  <button type="button" class="flex w-fit items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground" onclick={onretry}>
    <RotateCcw class="size-3.5" /> {t('Retry')}
  </button>
{/if}
