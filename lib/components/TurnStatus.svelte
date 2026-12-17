<script lang="ts">
  import { t } from '../i18n.svelte';
  import Check from '@lucide/svelte/icons/check';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import X from '@lucide/svelte/icons/x';
  import type { ChatMessage, UserItem } from '../host.svelte';
  import { formatDuration, spanLabel } from '../turns';
  import Odometer from './Odometer.svelte';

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
  const elapsed = $derived(formatDuration((now - (user.startedAt ?? now)) / 1000));
  const label = $derived.by(() => {
    if (user.endedAt === undefined && user.outcome === undefined) return t('{phase} · {span}', { phase, span: elapsed });
    // A restored turn has no clock, so the label drops the duration.
    const span = user.endedAt === undefined ? undefined : spanLabel(user.startedAt, user.endedAt);
    if (user.outcome === 'interrupted') return span ? t('Interrupted after {span}', { span }) : t('Interrupted');
    if (user.outcome === 'failed') return span ? t('Failed after {span}', { span }) : t('Failed');
    return span ? t('Worked for {span}', { span }) : t('Worked');
  });
  const failed = $derived(user.outcome === 'failed');
  const stopped = $derived(user.outcome === 'interrupted');

  // A retry starts a short cooldown; pressing too early is refused with the seconds left.
  const COOLDOWN_SECONDS = 4;
  let cooldownUntil = $state(0);
  let cooling = $state(0);
  let tip = $state('');
  let shaking = $state(false);
  let shakeTimer: ReturnType<typeof setTimeout> | undefined;
  let tipTimer: ReturnType<typeof setTimeout> | undefined;

  $effect(() => {
    if (cooldownUntil <= Date.now()) {
      cooling = 0;
      return;
    }
    cooling = Math.max(1, Math.ceil((cooldownUntil - Date.now()) / 1000));
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
      cooling = left;
      if (left <= 0) {
        cooldownUntil = 0;
        clearInterval(timer);
      }
    }, 200);
    return () => clearInterval(timer);
  });
  $effect(() => () => {
    clearTimeout(shakeTimer);
    clearTimeout(tipTimer);
  });

  function handleRetry() {
    if (!onretry) return;
    const remaining = Math.ceil((cooldownUntil - Date.now()) / 1000);
    if (remaining > 0) {
      shaking = false;
      requestAnimationFrame(() => (shaking = true));
      clearTimeout(shakeTimer);
      shakeTimer = setTimeout(() => (shaking = false), 450);
      tip = t('Wait {seconds}s', { seconds: remaining });
      clearTimeout(tipTimer);
      tipTimer = setTimeout(() => (tip = ''), 1300);
      return;
    }
    onretry();
    cooldownUntil = Date.now() + COOLDOWN_SECONDS * 1000;
    cooling = COOLDOWN_SECONDS;
  }
</script>

<!-- The turn's clock, at the turn's end. -->
<div class="flex items-center gap-1.5 text-xs tabular-nums {failed ? 'text-destructive' : 'text-muted-foreground'}">
  <span class={live ? 'shimmer' : ''}>
    {#if live}{phase} · <Odometer value={elapsed} />{:else}{label}{/if}
  </span>
  {#if !live}
    {#if failed || stopped}<X class="size-3.5" />{:else}<Check class="size-3.5 text-success" />{/if}
  {/if}
</div>
{#if onretry && (failed || stopped)}
  <span class="relative inline-flex">
    <button
      type="button"
      class="flex w-fit items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs text-foreground transition-colors hover:bg-accent {shaking ? 'field-shake' : ''} {cooling > 0 ? 'text-muted-foreground' : ''}"
      onclick={handleRetry}
    >
      <span class="relative flex size-4 items-center justify-center">
        <RotateCcw class="size-3.5" />
        {#if cooling > 0}
          <svg class="absolute -inset-1 size-6 -rotate-90" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2" class="opacity-20" />
            <circle
              cx="12"
              cy="12"
              r="10"
              pathLength="100"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-dasharray="{(cooling / COOLDOWN_SECONDS) * 100} 100"
            />
          </svg>
        {/if}
      </span>
      {cooling > 0 ? t('Retry in {seconds}s', { seconds: cooling }) : t('Retry')}
    </button>
    {#if tip}<span class="copy-tip" role="status">{tip}</span>{/if}
  </span>
{/if}
