<script lang="ts">
  import { t } from '../i18n.svelte';
  import Check from '@lucide/svelte/icons/check';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import X from '@lucide/svelte/icons/x';
  import type { ChatMessage, UserItem } from '../host.svelte';
  import { formatDuration, spanLabel } from '../turns';

  let { user, items, live, waiting = false, onretry }: { user: UserItem; items: ChatMessage[]; live: boolean; /** A permission request is open. */ waiting?: boolean; onretry?: () => void } = $props();

  let now = $state(Date.now());
  $effect(() => {
    if (!live) return;
    const timer = setInterval(() => (now = Date.now()), 1000);
    return () => clearInterval(timer);
  });

  /** What the agent is doing right now, from the newest step. */
  const phase = $derived.by(() => {
    if (waiting) return t('Waiting for your approval…');
    const last = items.at(-1);
    if (!last) return t('Waiting for Claude…');
    if (last.role === 'thinking') return t('Thinking…');
    if (last.role === 'assistant') return t('Replying…');
    if (last.role === 'decision') return t('Working…');
    return t('Working…');
  });
  const label = $derived.by(() => {
    if (user.endedAt === undefined && user.outcome === undefined) return t('{phase} · {span}', { phase, span: formatDuration((now - (user.startedAt ?? now)) / 1000) });
    // A restored turn has no clock, so the label drops the duration.
    const span = user.endedAt === undefined ? undefined : spanLabel(user.startedAt, user.endedAt);
    if (user.outcome === 'interrupted') return span ? t('Interrupted after {span}', { span }) : t('Interrupted');
    if (user.outcome === 'failed') return span ? t('Failed after {span}', { span }) : t('Failed');
    return span ? t('Worked for {span}', { span }) : t('Worked');
  });
  const failed = $derived(user.outcome === 'failed');
  const stopped = $derived(user.outcome === 'interrupted');
</script>

<!-- The turn's clock, at the turn's end. -->
<div class="flex items-center gap-1.5 text-xs tabular-nums {failed ? 'text-destructive' : 'text-muted-foreground'}">
  <span class={live ? 'shimmer' : ''}>{label}</span>
  {#if !live}
    {#if failed || stopped}<X class="size-3.5" />{:else}<Check class="size-3.5 text-success" />{/if}
  {/if}
</div>
{#if onretry && (failed || stopped)}
  <button type="button" class="flex w-fit items-center gap-1.5 rounded-full border border-border/70 bg-card/60 px-3 py-1 text-xs text-foreground shadow-sm transition-all hover:-translate-y-px hover:bg-card" onclick={onretry}>
    <RotateCcw class="size-3.5" /> {t('Retry')}
  </button>
{/if}
