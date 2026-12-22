<script lang="ts">
  import { t } from '../i18n.svelte';
  import type { ContextUsage } from '../protocol';
  import { buttonVariants } from '@/lib/components/ui/button/button.svelte';
  import * as Tooltip from '@/lib/components/ui/tooltip';
  import { cn } from '@/lib/utils.js';
  import Odometer from './Odometer.svelte';

  let { usage }: { usage: ContextUsage | null } = $props();
  const uid = $props.id();
  // One 24-unit wave tile, drawn twice so a -24px shift loops seamlessly.
  const TIDE_WAVE = 'M0 0 Q6 -2 12 0 T24 0 T36 0 T48 0 V24 H0 Z';

  function formatTokens(value: number) {
    if (!Number.isFinite(value) || value <= 0) return '0';
    if (value < 1000) return String(Math.round(value));
    if (value < 1_000_000) {
      const k = value / 1000;
      return `${k >= 100 ? Math.round(k) : Number(k.toFixed(1))}k`;
    }
    return `${Number((value / 1_000_000).toFixed(1))}M`;
  }

  const percent = $derived(usage && Number.isFinite(usage.percent) ? Math.max(0, usage.percent) : 0);
  const filled = $derived(Math.min(100, percent));
  const displayPercent = $derived(Math.round(percent));
  const tone = $derived(percent >= 95 ? 'text-destructive' : percent >= 80 ? 'text-warning' : 'text-foreground');
  const barTone = $derived(percent >= 95 ? 'bg-destructive' : percent >= 80 ? 'bg-warning' : 'bg-foreground');
  const used = $derived(usage ? formatTokens(usage.tokens) : '');
  const limit = $derived(usage ? formatTokens(usage.limit) : '');
  const label = $derived(
    usage
      ? t('Context usage: {used}/{limit} ({percent}%)', { used, limit, percent: displayPercent })
      : t('Context usage'),
  );
</script>

<Tooltip.Provider delayDuration={150}>
  <Tooltip.Root>
    <Tooltip.Trigger
      type="button"
      class={cn(buttonVariants({ variant: 'ghost', size: 'icon-sm' }), 'size-7.5 rounded-full p-0 text-muted-foreground data-open:bg-muted')}
      aria-label={label}
    >
      <svg viewBox="0 0 24 24" class="size-5.5" aria-hidden="true">
        <defs>
          <clipPath id="{uid}-tide"><circle cx="12" cy="12" r="7.8" /></clipPath>
        </defs>
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.5" class="ring-track text-muted-foreground/35" />
        {#if usage && filled > 0}
          <!-- The level is a tide: two wave layers drift under a circle clip; usage sets the waterline. -->
          <g clip-path="url(#{uid}-tide)" class="ring-level {tone}">
            <g class="tide-level" style="transform: translateY({20 - filled * 0.16}px)">
              <path class="tide-wave tide-wave-back" d={TIDE_WAVE} fill="currentColor" />
              <path class="tide-wave" d={TIDE_WAVE} fill="currentColor" />
            </g>
          </g>
        {/if}
      </svg>
    </Tooltip.Trigger>
    <Tooltip.Content
      side="top"
      align="end"
      sideOffset={8}
      collisionPadding={8}
      arrowClasses="hidden"
      class="block w-64 rounded-2xl border border-border bg-popover p-4 text-popover-foreground shadow-md"
    >
      <div class="flex items-baseline justify-between gap-4">
        <span class="text-sm font-medium">{t('Context')}</span>
        {#if usage}
          <span class="whitespace-nowrap font-code text-xs tabular-nums text-muted-foreground">
            <Odometer value={used} />/<Odometer value={limit} /> (<Odometer value={String(displayPercent)} />%)
          </span>
        {:else}
          <span class="text-xs text-muted-foreground">—</span>
        {/if}
      </div>
      {#if usage}
        <div
          class="mt-3 h-1.5 overflow-hidden rounded-full bg-muted-foreground/20"
          role="progressbar"
          aria-label={t('Context usage')}
          aria-valuemin="0"
          aria-valuemax="100"
          aria-valuenow={Math.round(filled)}
          aria-valuetext={`${used}/${limit} (${displayPercent}%)`}
        >
          <div class="fill-spring h-full rounded-full {barTone}" style="width: {filled}%"></div>
        </div>
      {:else}
        <div class="mt-3 h-1.5 rounded-full bg-muted-foreground/20" aria-hidden="true"></div>
        <p class="mt-2 text-xs text-muted-foreground">{t('Usage appears after a reply completes')}</p>
      {/if}
    </Tooltip.Content>
  </Tooltip.Root>
</Tooltip.Provider>
