<script lang="ts">
  import { t } from '../i18n.svelte';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import type { UserItem } from '../host.svelte';
  import { formatDuration, spanLabel } from '../turns';

  let {
    user,
    live,
    expanded,
    ontoggle,
    onretry,
  }: { user: UserItem; live: boolean; expanded: boolean; ontoggle: () => void; onretry?: () => void } = $props();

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
</script>

<!-- Once settled, the duration toggles the turn's thinking and tool steps. -->
<button
  type="button"
  class="flex min-h-7.5 w-fit items-center gap-1 rounded-sm border border-border bg-card/30 px-2 py-1 font-code text-xs text-muted-foreground transition-colors hover:border-ring hover:text-foreground disabled:pointer-events-none {user.outcome === 'failed' ? 'text-destructive' : ''}"
  disabled={live}
  aria-expanded={expanded}
  onclick={ontoggle}
>
  <span class={live ? 'shimmer' : ''}>{label}</span>
  {#if !live}<ChevronRight class="size-3.5 transition-transform {expanded ? 'rotate-90' : ''}" />{/if}
</button>
{#if onretry && (user.outcome === 'failed' || user.outcome === 'interrupted')}
  <button type="button" class="flex w-fit items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground" onclick={onretry}>
    <RotateCcw class="size-3.5" /> {t('Retry')}
  </button>
{/if}
