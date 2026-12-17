<script lang="ts">
  import type { Component } from 'svelte';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import type { ChatMessage } from '../host.svelte';
  import { t } from '../i18n.svelte';
  import { activityIcons, activitySummary, currentCall, failedCount } from '../tool-display';
  import DecisionRow from './DecisionRow.svelte';
  import McpCall from './McpCall.svelte';
  import Thinking from './Thinking.svelte';
  import ToolCall from './ToolCall.svelte';

  /** A stretch of thinking and tool steps between two replies. */
  let { items, live }: { items: ChatMessage[]; live: boolean } = $props();

  const rows = { thinking: Thinking, tool: ToolCall, mcp: McpCall, decision: DecisionRow };
  type Row = Component<{ item: ChatMessage }>;

  let open = $state(false);
  const summary = $derived(activitySummary(items, live));
  const icons = $derived(activityIcons(items));
  const failed = $derived(failedCount(items));
  const current = $derived(live ? currentCall(items) : undefined);
</script>

{#snippet row(m: ChatMessage)}
  {@const Row = rows[m.role as keyof typeof rows] as Row}
  <Row item={m} />
{/snippet}

{#if items.length === 1}
  <!-- A single step is clearer as itself than as a summary of one. -->
  {@render row(items[0]!)}
{:else}
  <div>
    <button
      type="button"
      class="step-row group/run flex min-h-6.5 w-full min-w-0 items-baseline gap-1.5 text-left text-xs"
      aria-expanded={open}
      onclick={() => (open = !open)}
    >
      <ChevronRight class="mt-0.5 size-3.5 shrink-0 self-start text-muted-foreground transition-transform {open ? 'rotate-90' : ''}" />
      {#each icons as Icon, i (i)}<Icon class="mt-0.5 size-3.5 shrink-0 self-start text-muted-foreground" />{/each}
      <span class="min-w-0 break-words {live ? 'animate-pulse text-foreground' : 'text-muted-foreground group-hover/run:text-foreground'}">
        {summary || t('Working…')}
      </span>
      {#if failed > 0}<span class="shrink-0 tabular-nums text-destructive">· {t('{n} failed', { n: failed })}</span>{/if}
    </button>
    {#if current}<p class="truncate pl-5 font-code text-xs text-muted-foreground/70">{current}</p>{/if}
    {#if open}
      <div class="ml-1.5 flex flex-col border-l border-border pl-3">
        {#each items as m (m)}{@render row(m)}{/each}
      </div>
    {/if}
  </div>
{/if}
