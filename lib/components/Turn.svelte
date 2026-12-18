<script lang="ts">
  import * as MessageScroller from '@/lib/components/ui/message-scroller';
  import type { ChatMessage } from '../host.svelte';
  import type { Turn } from '../turns';
  import ActivityRun from './ActivityRun.svelte';
  import AssistantMessage from './AssistantMessage.svelte';
  import TurnStatus from './TurnStatus.svelte';
  import UserMessage from './UserMessage.svelte';

  let { turn, waiting = false, onedit, onretry, viewport = null }: { turn: Turn; waiting?: boolean; onedit?: (text: string) => void; onretry?: () => void; viewport?: HTMLElement | null } = $props();

  const scroller = MessageScroller.useMessageScroller();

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
  // Keep the live turn out of content-visibility's skippable set: streaming growth would otherwise
  // toggle its layout placeholder and make the bottom jump while autoScroll chases it.
  const itemStyle = $derived(turn.live ? 'content-visibility: visible' : undefined);

  // The primitive coalesces its resize handling into the next frame, which lets one painted frame
  // show the grown answer above the old bottom before it snaps down. Follow the end in the same task
  // as the update instead, deciding from the viewport geometry before this update grows it.
  let follow = false;
  $effect.pre(() => {
    if (!turn.live) return;
    for (const m of turn.items) if ('text' in m) void m.text;
    follow = !!viewport && viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight <= 8;
  });

  // A partial closing fence (one or two backticks) is parsed as a code line for one frame, so the
  // answer briefly grows and then shrinks. At the bottom that clamp yanks the whole viewport, which
  // reads as flicker. Fill the shrink with a tail reserve, and release it as the content grows back.
  let tail = $state<HTMLElement | null>(null);
  let stableHeight = 0;
  let reserve = 0;
  let width = 0;
  $effect(() => {
    if (!turn.live) {
      if (reserve > 0) {
        reserve = 0;
        if (tail) tail.style.height = '0px';
      }
      return;
    }
    for (const m of turn.items) if ('text' in m) void m.text;
    if (viewport && tail) {
      // A width change reflows the answer, so the old baseline no longer applies.
      if (viewport.clientWidth !== width) {
        width = viewport.clientWidth;
        stableHeight = 0;
        reserve = 0;
        tail.style.height = '0px';
      }
      const natural = viewport.scrollHeight - reserve;
      if (natural > stableHeight) stableHeight = natural;
      const next = Math.max(0, stableHeight - natural);
      if (next !== reserve) {
        reserve = next;
        tail.style.height = `${next}px`;
      }
    }
    if (follow && viewport) scroller.scrollToEnd();
  });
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

<!-- Keep autoScroll following the live end while replies stream; anchoring the prompt would hold the viewport. -->
<MessageScroller.Item style={itemStyle}>
  <UserMessage item={turn.user} {onedit} />
</MessageScroller.Item>
{#each blocks as block (block.key)}
  {#if block.kind === 'answer'}
    <MessageScroller.Item style={itemStyle}>
      <AssistantMessage
        item={block.segment.item as Extract<ChatMessage, { role: 'assistant' }>}
        copyable={!turn.live}
      />
    </MessageScroller.Item>
  {:else}
    <MessageScroller.Item style={itemStyle}>
      <div class={block.segments.some((s) => s.kind === 'run') ? 'flex flex-col gap-2 rounded-xl border border-border/60 bg-card/50 p-2.5' : 'flex flex-col gap-2'}>
        {#each block.segments as seg (keyOf(seg))}
          <div>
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
<MessageScroller.Item style={itemStyle}>
  <TurnStatus user={turn.user} items={turn.items} live={turn.live} {waiting} {onretry} />
  <div bind:this={tail} class="shrink-0" aria-hidden="true"></div>
</MessageScroller.Item>
