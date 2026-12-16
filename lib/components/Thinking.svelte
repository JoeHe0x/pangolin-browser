<script lang="ts">
  import { t } from '../i18n.svelte';
  import * as Trace from '@/lib/components/ui/trace';
  import type { ThinkingItem } from '../host.svelte';
  import { spanLabel } from '../turns';
  import Markdown from './Markdown.svelte';
  import { THINKING_ICON } from '../tool-display';
  import TraceMarker from './TraceMarker.svelte';

  let { item }: { item: ThinkingItem } = $props();

  const running = $derived(item.endedAt === undefined);
  const title = $derived.by(() => {
    if (item.endedAt === undefined) return t('Thinking…');
    const span = spanLabel(item.startedAt, item.endedAt);
    return span ? t('Thought for {span}', { span }) : t('Thought');
  });
</script>

<Trace.Root>
  <Trace.Collapsible>
    <Trace.CollapsibleTrigger class="max-w-full">
      <Trace.Line
        status={running ? 'running' : undefined}
        class="min-h-7.5 w-fit gap-1.5 rounded-sm border border-border bg-card/30 px-2 py-1 font-code text-xs text-secondary transition-colors hover:border-ring hover:bg-accent"
      >
        <TraceMarker status={running ? 'running' : 'done'} icon={THINKING_ICON} />
        <Trace.Title class="text-primary">{title}</Trace.Title>
      </Trace.Line>
    </Trace.CollapsibleTrigger>
    <Trace.CollapsibleContent class="mt-1.5 mr-0 mb-1 ml-0 border-l-0 pr-0 pl-0">
      <div class="max-h-48 overflow-y-auto text-sm"><Markdown content={item.text} /></div>
    </Trace.CollapsibleContent>
  </Trace.Collapsible>
</Trace.Root>
