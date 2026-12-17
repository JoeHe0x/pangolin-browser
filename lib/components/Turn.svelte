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
  type ReplySegment = Extract<Segment, { kind: 'reply' }>;
  type Block = { kind: 'process'; key: ChatMessage; segments: Segment[] } | { kind: 'answer'; key: ChatMessage; segment: ReplySegment };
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
  // While a run is open, a reply before the newest tool step is only process narration.
  const answerReply = $derived(turn.live && segments.at(-1)?.kind !== 'reply' ? -1 : lastReply);
  const keyOf = (seg: Segment) => (seg.kind === 'reply' ? seg.item : seg.items[0]!);
  // The final reply is the answer; everything else sits in the process timeline above it.
  const blocks = $derived.by(() => {
    const out: Block[] = [];
    segments.forEach((seg, i) => {
      if (i === answerReply && seg.kind === 'reply') {
        out.push({ kind: 'answer', key: keyOf(seg), segment: seg });
        return;
      }
      const last = out.at(-1);
      if (last?.kind === 'process') last.segments.push(seg);
      else out.push({ kind: 'process', key: keyOf(seg), segments: [seg] });
    });
    return out;
  });
</script>

<MessageScroller.Item scrollAnchor class="message-in">
  <UserMessage item={turn.user} {onedit} />
</MessageScroller.Item>
{#each blocks as block (block.key)}
  {#if block.kind === 'answer'}
    <MessageScroller.Item class="message-in">
      <AssistantMessage
        item={block.segment.item as Extract<ChatMessage, { role: 'assistant' }>}
        copyable={!turn.live}
      />
    </MessageScroller.Item>
  {:else}
    <MessageScroller.Item>
      <div class={block.segments.some((s) => s.kind === 'run') ? 'flex flex-col gap-2 rounded-xl border border-border/60 bg-card/50 p-2.5' : 'flex flex-col gap-2'}>
        {#each block.segments as seg (keyOf(seg))}
          <div class="message-in">
            {#if seg.kind === 'reply'}
              <AssistantMessage
                item={seg.item as Extract<ChatMessage, { role: 'assistant' }>}
                muted
              />
            {:else}
              <ActivityRun items={seg.items} live={turn.live && seg === segments.at(-1)} />
            {/if}
          </div>
        {/each}
      </div>
    </MessageScroller.Item>
  {/if}
{/each}
<MessageScroller.Item class="message-in">
  <TurnStatus user={turn.user} items={turn.items} live={turn.live} {waiting} {onretry} />
</MessageScroller.Item>
