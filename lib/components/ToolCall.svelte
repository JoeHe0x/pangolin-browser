<script lang="ts">
  import Camera from '@lucide/svelte/icons/camera';
  import FileText from '@lucide/svelte/icons/file-text';
  import Compass from '@lucide/svelte/icons/compass';
  import ListChecks from '@lucide/svelte/icons/list-checks';
  import Keyboard from '@lucide/svelte/icons/keyboard';
  import MousePointerClick from '@lucide/svelte/icons/mouse-pointer-click';
  import { t } from '../i18n.svelte';
  import * as CodeBlock from '@/lib/components/ui/code-block';
  import * as Trace from '@/lib/components/ui/trace';
  import type { ToolItem } from '../host.svelte';
  import TraceMarker from './TraceMarker.svelte';

  let { item }: { item: ToolItem } = $props();
  const { name, status, detail, args } = $derived(item);
  // What the call targets, so a line reads "Click element · button.buy" rather than just the verb.
  const target = $derived(args?.selector ?? args?.url ?? args?.text);

  const meta = {
    get_page: { label: 'Read page', icon: FileText },
    screenshot: { label: 'Take screenshot', icon: Camera },
    click: { label: 'Click element', icon: MousePointerClick },
    type: { label: 'Type text', icon: Keyboard },
    select: { label: 'Choose option', icon: ListChecks },
    navigate: { label: 'Open page', icon: Compass },
  } as const;
  const Icon = $derived(meta[name].icon);
  const lineStatus = $derived(status === 'done' ? undefined : status);
  const running = $derived(status === 'running');
</script>

<Trace.Root class="border-l-2 border-transparent pl-2.5 transition-colors {running ? 'border-ai/50' : ''}">
  {#if detail}
    <Trace.Collapsible>
      <Trace.CollapsibleTrigger>
        <Trace.Line status={lineStatus}>
          <Trace.Icon><Icon /></Trace.Icon>
          <Trace.Title>{t(meta[name].label)}</Trace.Title>
          {#if target}<Trace.Description class="max-w-40 truncate">{target}</Trace.Description>{/if}
          <TraceMarker {running} />
        </Trace.Line>
      </Trace.CollapsibleTrigger>
      <Trace.CollapsibleContent class="ml-0 border-l-0 pl-2">
        <CodeBlock.Root size="sm">
          <CodeBlock.Content wrap class="max-h-48" code={detail.slice(0, 2000)} />
        </CodeBlock.Root>
      </Trace.CollapsibleContent>
    </Trace.Collapsible>
  {:else}
    <Trace.Line status={lineStatus}>
      <Trace.Icon><Icon /></Trace.Icon>
      <Trace.Title>{t(meta[name].label)}</Trace.Title>
          {#if target}<Trace.Description class="max-w-40 truncate">{target}</Trace.Description>{/if}
      <TraceMarker {running} />
    </Trace.Line>
  {/if}
</Trace.Root>
