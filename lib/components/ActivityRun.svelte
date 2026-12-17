<script lang="ts">
  import type { Component } from 'svelte';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import type { ChatMessage } from '../host.svelte';
  import { t } from '../i18n.svelte';
  import { activityIcon, activitySummary, currentCall, failedCount } from '../tool-display';
  import DecisionRow from './DecisionRow.svelte';
  import McpCall from './McpCall.svelte';
  import Thinking from './Thinking.svelte';
  import ToolCall from './ToolCall.svelte';
  import TypingDots from './TypingDots.svelte';

  /** A stretch of thinking and tool steps between two replies. */
  let { items, live }: { items: ChatMessage[]; live: boolean } = $props();

  const rows = { thinking: Thinking, tool: ToolCall, mcp: McpCall, decision: DecisionRow };
  type Row = Component<{ item: ChatMessage }>;

  let open = $state(false);
  const summary = $derived(activitySummary(items, live));
  const Icon = $derived(activityIcon(items));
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
      class="step-row group/run flex min-h-7 w-fit max-w-full min-w-0 items-center gap-1.5 py-1 text-left text-meta"
      aria-expanded={open}
      onclick={() => (open = !open)}
    >
      <ChevronRight class="size-3.5 shrink-0 text-muted-foreground/70 transition-transform duration-300 ease-spring group-hover/run:text-foreground {open ? 'rotate-90' : ''}" />
      {#if Icon}<Icon class="size-3.5 shrink-0 {live ? 'animate-pulse text-warning' : 'text-muted-foreground/80'}" />{/if}
      <span class="min-w-0 break-words {live ? 'shimmer' : 'text-muted-foreground group-hover/run:text-foreground'}">
        {summary || t('Working…')}
      </span>
      {#if live}<TypingDots />{/if}
      {#if failed > 0}<span class="shrink-0 rounded-full bg-destructive/10 px-1.5 tabular-nums text-destructive">{t('{n} failed', { n: failed })}</span>{/if}
    </button>
    {#if current}<p class="truncate pl-10 font-code text-meta text-muted-foreground/60">{current}</p>{/if}
    <!-- Kept mounted so opening and closing both spring; inert while closed keeps it out of the tab order. -->
    <div class="step-body" data-open={open || undefined}>
      <div class="min-h-0 overflow-hidden" inert={!open}>
        <div class="mt-1 mb-0.5 ml-1.5 flex flex-col gap-0.5 border-l border-border pl-2.5">
          {#each items as m (m)}{@render row(m)}{/each}
        </div>
      </div>
    </div>
  </div>
{/if}
