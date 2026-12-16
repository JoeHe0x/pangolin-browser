<script lang="ts">
  import * as CodeBlock from '@/lib/components/ui/code-block';
  import * as Trace from '@/lib/components/ui/trace';
  import { t } from '../i18n.svelte';
  import type { McpItem } from '../host.svelte';
  import { inputSummary, mcpToolIcon } from '../tool-display';
  import TraceMarker from './TraceMarker.svelte';

  let { item }: { item: McpItem } = $props();

  /** `mcp__<server>__<tool>` -> the server and tool; built-in tools have no server. */
  const source = $derived.by(() => {
    const m = /^mcp__(.+?)__(.+)$/.exec(item.name);
    return m ? { server: m[1]!, tool: m[2]! } : { server: null, tool: item.name };
  });
  const summary = $derived(inputSummary(item.input));
  const lineStatus = $derived(item.status === 'done' ? undefined : item.status);
  const hasDetail = $derived(Boolean(item.input && item.input !== '{}') || Boolean(item.detail));
</script>

{#snippet line()}
  <Trace.Line
    status={lineStatus}
    class="min-h-7.5 w-fit gap-1.5 rounded-sm border border-border bg-card/30 px-2 py-1 font-code text-xs text-secondary transition-colors hover:border-ring"
  >
    <TraceMarker status={item.status} icon={mcpToolIcon(item.name)} />
    <Trace.Title class="text-primary">{source.tool}</Trace.Title>
    {#if source.server}<Trace.Description class="max-w-40 truncate">{source.server}</Trace.Description>{:else if summary}<Trace.Description class="max-w-40 truncate">{summary}</Trace.Description>{/if}
  </Trace.Line>
{/snippet}

<Trace.Root>
  {#if hasDetail}
    <Trace.Collapsible>
      <Trace.CollapsibleTrigger class="max-w-full">{@render line()}</Trace.CollapsibleTrigger>
      <Trace.CollapsibleContent class="mt-1.5 mr-0 mb-1 ml-0 flex flex-col gap-2 border-l-0 pr-0 pl-0">
        {#if item.input && item.input !== '{}'}
          <p class="text-xs">{t('Input')}</p>
          <CodeBlock.Root size="sm"><CodeBlock.Content wrap class="max-h-32" code={item.input} /></CodeBlock.Root>
        {/if}
        {#if item.detail}
          <p class="text-xs">{item.status === 'error' ? t('Error') : t('Result')}</p>
          <CodeBlock.Root size="sm"><CodeBlock.Content wrap class="max-h-48" code={item.detail} /></CodeBlock.Root>
        {/if}
      </Trace.CollapsibleContent>
    </Trace.Collapsible>
  {:else}
    {@render line()}
  {/if}
</Trace.Root>
