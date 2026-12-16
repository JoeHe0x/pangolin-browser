<script lang="ts">
  import { t } from '../i18n.svelte';
  import Brain from '@lucide/svelte/icons/brain';
  import * as Trace from '@/lib/components/ui/trace';
  import type { ThinkingItem } from '../host.svelte';
  import { spanLabel } from '../turns';
  import Markdown from './Markdown.svelte';
  import TraceMarker from './TraceMarker.svelte';

  let { item }: { item: ThinkingItem } = $props();

  const running = $derived(item.endedAt === undefined);
  const title = $derived.by(() => {
    if (item.endedAt === undefined) return t('Thinking…');
    const span = spanLabel(item.startedAt, item.endedAt);
    return span ? t('Thought for {span}', { span }) : t('Thought');
  });
</script>

<Trace.Root class="border-l-2 border-transparent pl-2.5 transition-colors {running ? 'border-ai/50' : ''}">
  <Trace.Collapsible>
    <Trace.CollapsibleTrigger>
      <Trace.Line status={running ? 'running' : undefined}>
        <Trace.Icon><Brain /></Trace.Icon>
        <Trace.Title>{title}</Trace.Title>
        <TraceMarker {running} />
      </Trace.Line>
    </Trace.CollapsibleTrigger>
    <Trace.CollapsibleContent class="ml-0 border-l-0 pl-2">
      <div class="max-h-48 overflow-y-auto text-sm"><Markdown content={item.text} /></div>
    </Trace.CollapsibleContent>
  </Trace.Collapsible>
</Trace.Root>
