<script lang="ts">
  import { t } from '../i18n.svelte';
  import * as Trace from '@/lib/components/ui/trace';
  import type { ThinkingItem } from '../host.svelte';
  import { spanLabel } from '../turns';
  import Markdown from './Markdown.svelte';
  import { THINKING_ICON } from '../tool-display';
  import TraceMarker from './TraceMarker.svelte';
  import TypingDots from './TypingDots.svelte';

  let { item }: { item: ThinkingItem } = $props();

  const running = $derived(item.endedAt === undefined);
  const title = $derived.by(() => {
    if (item.endedAt === undefined) return t('Thinking');
    const span = spanLabel(item.startedAt, item.endedAt);
    return span ? t('Thought for {span}', { span }) : t('Thought');
  });
</script>

<Trace.Root>
  <Trace.Collapsible>
    <Trace.CollapsibleTrigger class="-mx-2 w-fit max-w-full flex-row-reverse gap-1.5 rounded-lg! px-2 hover:bg-subtle focus-visible:ring-3! focus-visible:ring-ring! [&_[data-slot=trace-icon]]:size-3.5 [&_[data-slot=trace-icon]_svg]:size-3.5!">
      <Trace.Line
        status={running ? 'running' : undefined}
        class="w-fit min-h-7 gap-1.5 py-1 text-meta text-muted-foreground"
      >
        <TraceMarker status={running ? 'running' : 'done'} icon={THINKING_ICON} />
        <Trace.Title>{title}</Trace.Title>
        {#if running}<TypingDots />{/if}
      </Trace.Line>
    </Trace.CollapsibleTrigger>
    <Trace.CollapsibleContent class="mt-1.5 mr-0 mb-1 ml-0 border-l-0 pr-0 pl-0">
      <div class="max-h-48 overflow-y-auto text-sm"><Markdown content={item.text} /></div>
    </Trace.CollapsibleContent>
  </Trace.Collapsible>
</Trace.Root>
