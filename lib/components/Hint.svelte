<script lang="ts">
  import type { Snippet } from 'svelte';
  import * as Tooltip from '@/lib/components/ui/tooltip';
  import { cn } from '@/lib/utils.js';

  let {
    content,
    side = 'top',
    align = 'center',
    class: className,
    children,
  }: {
    content?: string | null;
    side?: 'top' | 'right' | 'bottom' | 'left';
    align?: 'start' | 'center' | 'end';
    class?: string;
    children?: Snippet;
  } = $props();
</script>

<Tooltip.Root disabled={!content}>
  <Tooltip.Trigger child={trigger} tabindex={-1} />
  <Tooltip.Content
    {side}
    {align}
    sideOffset={7}
    collisionPadding={8}
    arrowClasses="hidden"
    class="max-w-72 rounded-lg border border-border bg-popover px-2.5 py-1.5 text-left text-xs whitespace-pre-wrap break-words text-popover-foreground shadow-md"
  >
    {content}
  </Tooltip.Content>
</Tooltip.Root>

{#snippet trigger({ props }: { props: Record<string, unknown> })}
  {@const { tabindex: _tabindex, type: _type, disabled: _disabled, ...triggerProps } = props}
  <span {...triggerProps} class={cn('inline-flex min-w-0 max-w-full', className)}>
    {@render children?.()}
  </span>
{/snippet}
