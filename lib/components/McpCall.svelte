<script lang="ts">
  import Wrench from '@lucide/svelte/icons/wrench';
  import * as CodeBlock from '@/lib/components/ui/code-block';
  import * as Trace from '@/lib/components/ui/trace';
  import { t } from '../i18n.svelte';
  import type { McpItem } from '../host.svelte';
  import TraceMarker from './TraceMarker.svelte';

  let { item }: { item: McpItem } = $props();

  /** `mcp__<server>__<tool>` -> the server and tool; built-in tools have no server. */
  const source = $derived.by(() => {
    const m = /^mcp__(.+?)__(.+)$/.exec(item.name);
    return m ? { server: m[1]!, tool: m[2]! } : { server: null, tool: item.name };
  });
  const lineStatus = $derived(item.status === 'done' ? undefined : item.status);
  const running = $derived(item.status === 'running');
  const hasDetail = $derived(Boolean(item.input && item.input !== '{}') || Boolean(item.detail));
</script>

{#snippet line()}
  <Trace.Line status={lineStatus}>
    <Trace.Icon><Wrench /></Trace.Icon>
    <Trace.Title>{source.tool}</Trace.Title>
    {#if source.server}<Trace.Description class="max-w-40 truncate">{source.server}</Trace.Description>{/if}
    <TraceMarker {running} />
  </Trace.Line>
{/snippet}

<Trace.Root class="border-l-2 border-transparent pl-2.5 transition-colors {running ? 'border-ai/50' : ''}">
  {#if hasDetail}
    <Trace.Collapsible>
      <Trace.CollapsibleTrigger>{@render line()}</Trace.CollapsibleTrigger>
      <Trace.CollapsibleContent class="ml-0 border-l-0 pl-2 flex flex-col gap-2">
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
