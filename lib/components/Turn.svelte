<script lang="ts">
  import * as MessageScroller from '@/lib/components/ui/message-scroller';
  import type { ChatMessage } from '../host.svelte';
  import type { Turn } from '../turns';
  import ActivityRun from './ActivityRun.svelte';
  import AssistantMessage from './AssistantMessage.svelte';
  import TurnStatus from './TurnStatus.svelte';
  import UserMessage from './UserMessage.svelte';

  let { turn, waiting = false, onedit, onretry }: { turn: Turn; waiting?: boolean; onedit?: (text: string) => void; onretry?: () => void } = $props();

  type Segment = { kind: 'reply'; item: ChatMessage } | { kind: 'run'; items: ChatMessage[] };
  // Replies stay in order; each stretch of thinking and tool steps between them folds into one run.
  const segments = $derived.by(() => {
    const out: Segment[] = [];
    for (const m of turn.items) {
      const last = out.at(-1);
      if (m.role === 'assistant') out.push({ kind: 'reply', item: m });
      else if (last?.kind === 'run') last.items.push(m);
      else out.push({ kind: 'run', items: [m] });
    }
    return out;
  });
  // Only the final reply of a finished turn gets a copy button; earlier ones are just lead-ins to tool steps.
  const lastReply = $derived(segments.findLastIndex((s) => s.kind === 'reply'));
</script>

<MessageScroller.Item scrollAnchor class="message-in">
  <UserMessage item={turn.user} {onedit} />
</MessageScroller.Item>
{#each segments as seg, i (seg.kind === 'reply' ? seg.item : seg.items[0])}
  <MessageScroller.Item class="message-in">
    {#if seg.kind === 'reply'}
      <AssistantMessage
        item={seg.item as Extract<ChatMessage, { role: 'assistant' }>}
        copyable={!turn.live && i === lastReply}
      />
    {:else}
      <ActivityRun items={seg.items} live={turn.live && i === segments.length - 1} />
    {/if}
  </MessageScroller.Item>
{/each}
<MessageScroller.Item class="message-in">
  <TurnStatus user={turn.user} items={turn.items} live={turn.live} {waiting} {onretry} />
</MessageScroller.Item>
