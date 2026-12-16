<script lang="ts">
  import Brain from '@lucide/svelte/icons/brain';
  import * as Trace from '@/lib/components/ui/trace';
  import type { ThinkingItem } from '../host.svelte';
  import { spanLabel } from '../turns';
  import Markdown from './Markdown.svelte';

  let { item }: { item: ThinkingItem } = $props();

  const running = $derived(item.endedAt === undefined);
  const title = $derived.by(() => {
    if (item.endedAt === undefined) return 'Thinking…';
    const span = spanLabel(item.startedAt, item.endedAt);
    return span ? `Thought for ${span}` : 'Thought';
  });
</script>

<Trace.Root>
  <Trace.Collapsible>
    <Trace.CollapsibleTrigger>
      <Trace.Line status={running ? 'running' : undefined}>
        <Trace.Icon><Brain /></Trace.Icon>
        <Trace.Title>{title}</Trace.Title>
      </Trace.Line>
    </Trace.CollapsibleTrigger>
    <Trace.CollapsibleContent>
      <div class="max-h-48 overflow-y-auto text-sm"><Markdown content={item.text} /></div>
    </Trace.CollapsibleContent>
  </Trace.Collapsible>
</Trace.Root>
