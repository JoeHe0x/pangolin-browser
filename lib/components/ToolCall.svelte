<script lang="ts">
  import { t } from '../i18n.svelte';
  import * as CodeBlock from '@/lib/components/ui/code-block';
  import * as Trace from '@/lib/components/ui/trace';
  import type { ToolItem } from '../host.svelte';
  import { PAGE_TOOL_ICONS } from '../tool-display';
  import TraceMarker from './TraceMarker.svelte';

  let { item }: { item: ToolItem } = $props();
  const { name, status, detail, args } = $derived(item);
  // What the call targets, so a line reads "Click element · button.buy" rather than just the verb.
  const target = $derived(args?.selector ?? args?.url ?? args?.text);

  const meta = {
    get_page: 'Read page',
    screenshot: 'Take screenshot',
    click: 'Click element',
    type: 'Type text',
    select: 'Choose option',
    navigate: 'Open page',
  } as const;
  const lineStatus = $derived(status === 'done' ? undefined : status);
</script>

{#snippet line()}
  <Trace.Line
    status={lineStatus}
    class="min-h-7.5 w-fit gap-1.5 rounded-sm border border-border bg-card/30 px-2 py-1 font-code text-xs text-secondary transition-colors hover:border-ring hover:bg-accent"
  >
    <TraceMarker {status} icon={PAGE_TOOL_ICONS[name]} />
    <Trace.Title class="text-primary">{t(meta[name])}</Trace.Title>
    {#if target}<Trace.Description class="max-w-40 truncate">{target}</Trace.Description>{/if}
  </Trace.Line>
{/snippet}

<Trace.Root>
  {#if detail}
    <Trace.Collapsible>
      <Trace.CollapsibleTrigger class="max-w-full">{@render line()}</Trace.CollapsibleTrigger>
      <Trace.CollapsibleContent class="mt-1.5 mr-0 mb-1 ml-0 border-l-0 pr-0 pl-0">
        <CodeBlock.Root size="sm">
          <CodeBlock.Content wrap class="max-h-48" code={detail.slice(0, 2000)} />
        </CodeBlock.Root>
      </Trace.CollapsibleContent>
    </Trace.Collapsible>
  {:else}
    {@render line()}
  {/if}
</Trace.Root>
