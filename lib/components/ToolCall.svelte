<script lang="ts">
  import { t } from '../i18n.svelte';
  import * as Trace from '@/lib/components/ui/trace';
  import type { ToolItem } from '../host.svelte';
  import { PAGE_TOOL_ICONS, PAGE_TOOL_LABELS } from '../tool-display';
  import OutputBlock from './OutputBlock.svelte';
  import TraceMarker from './TraceMarker.svelte';

  let { item }: { item: ToolItem } = $props();
  const { name, status, detail, args, images } = $derived(item);
  // What the call targets, so a line reads "Click element · button.buy" rather than just the verb.
  const target = $derived(args?.selector ?? args?.url ?? args?.text ?? args?.query ?? args?.expression);

  const lineStatus = $derived(status === 'error' ? 'error' : undefined);
</script>

{#snippet line(spacer = false)}
  <Trace.Line
    status={lineStatus}
    class="w-fit min-h-7 gap-1.5 py-1 text-meta text-muted-foreground"
  >
    {#if spacer}<span class="size-3.5 shrink-0" aria-hidden="true"></span>{/if}
    <TraceMarker {status} icon={PAGE_TOOL_ICONS[name]} />
    <Trace.Title>{t(PAGE_TOOL_LABELS[name])}</Trace.Title>
    {#if target}<Trace.Description class="max-w-40 truncate font-code text-muted-foreground">{target}</Trace.Description>{/if}
  </Trace.Line>
{/snippet}

<Trace.Root>
  {#if detail}
    <Trace.Collapsible>
      <Trace.CollapsibleTrigger class="-mx-2 w-fit max-w-full flex-row-reverse gap-1.5 rounded-lg! px-2 hover:bg-subtle focus-visible:ring-3! focus-visible:ring-ring! [&_[data-slot=trace-icon]]:size-3.5 [&_[data-slot=trace-icon]_svg]:size-3.5!">{@render line()}</Trace.CollapsibleTrigger>
      <Trace.CollapsibleContent class="mt-1.5 mr-0 mb-1 ml-0 flex flex-col gap-1.5 border-l-0 pr-0 pl-0">
        <OutputBlock code={detail} />
      </Trace.CollapsibleContent>
    </Trace.Collapsible>
  {:else}
    {@render line(true)}
  {/if}
</Trace.Root>
{#if images?.length}
  <div class="mb-1 ml-5 flex gap-2">
    {#each images as src (src)}
      <img {src} alt={t('Screenshot of the shared page')} class="max-h-32 max-w-full rounded-md border border-border object-cover object-top" />
    {/each}
  </div>
{/if}
