<script lang="ts">
  import * as CodeBlock from '@/lib/components/ui/code-block';
  import * as Trace from '@/lib/components/ui/trace';
  import { t } from '../i18n.svelte';
  import type { McpItem } from '../host.svelte';
  import { callLabel, inputDetail, mcpToolIcon } from '../tool-display';
  import { diffFromInput } from '../diff';
  import DiffView from './DiffView.svelte';
  import TraceMarker from './TraceMarker.svelte';

  let { item }: { item: McpItem } = $props();

  /** `mcp__<server>__<tool>` -> the server and tool; built-in tools have no server. */
  const source = $derived.by(() => {
    const m = /^mcp__(.+?)__(.+)$/.exec(item.name);
    return m ? { server: m[1]!, tool: m[2]! } : { server: null, tool: item.name };
  });
  const label = $derived(source.server ? { verb: source.tool, target: undefined } : callLabel(item.name, item.input));
  const input = $derived(inputDetail(item.name, item.input));
  const diff = $derived(diffFromInput(item.name, item.input));
  const lineStatus = $derived(item.status === 'done' ? undefined : item.status);
  const hasDetail = $derived(Boolean(input) || Boolean(item.detail));
</script>

{#snippet line()}
  <Trace.Line status={lineStatus} class="step-row w-fit max-w-full gap-2 py-1 text-xs text-muted-foreground hover:text-foreground">
    <TraceMarker status={item.status} icon={mcpToolIcon(item.name)} />
    {#if label.verb}<Trace.Title class="shrink-0 text-muted-foreground">{label.verb}</Trace.Title>{/if}
    {#if label.target}
      <Trace.Description class="min-w-0 max-w-56 truncate font-code text-foreground">{label.target}</Trace.Description>
    {:else if source.server}
      <Trace.Description class="max-w-40 truncate">{source.server}</Trace.Description>
    {/if}
  </Trace.Line>
{/snippet}

<Trace.Root>
  {#if hasDetail}
    <Trace.Collapsible>
      <Trace.CollapsibleTrigger class="max-w-full">{@render line()}</Trace.CollapsibleTrigger>
      <Trace.CollapsibleContent class="mt-1 mr-0 mb-1 ml-5 flex flex-col gap-1.5 border-l-0 pr-0 pl-0">
        {#if diff}
          <DiffView lines={diff} />
        {:else if input}
          <CodeBlock.Root size="sm"><CodeBlock.Content wrap class="max-h-32" code={input} /></CodeBlock.Root>
        {/if}
        {#if item.detail}
          <p class="text-xs text-muted-foreground">{item.status === 'error' ? t('Error') : t('Result')}</p>
          <CodeBlock.Root size="sm"><CodeBlock.Content wrap class="max-h-48" code={item.detail} /></CodeBlock.Root>
        {/if}
      </Trace.CollapsibleContent>
    </Trace.Collapsible>
  {:else}
    {@render line()}
  {/if}
</Trace.Root>
