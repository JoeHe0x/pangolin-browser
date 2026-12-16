<script lang="ts">
  import type { Component } from 'svelte';
  import * as MessageScroller from '@/lib/components/ui/message-scroller';
  import type { ChatMessage } from '../host.svelte';
  import type { Turn } from '../turns';
  import McpCall from './McpCall.svelte';
  import AssistantMessage from './AssistantMessage.svelte';
  import Thinking from './Thinking.svelte';
  import ToolCall from './ToolCall.svelte';
  import TurnStatus from './TurnStatus.svelte';
  import UserMessage from './UserMessage.svelte';

  let { turn, onedit, onretry }: { turn: Turn; onedit?: (text: string) => void; onretry?: () => void } = $props();

  // One row component per transcript item kind; each takes the item as its only prop.
  const rows = { user: UserMessage, assistant: AssistantMessage, thinking: Thinking, tool: ToolCall, mcp: McpCall };

  let expanded = $state(false);
  // Thinking and tool steps fold under the status line, live or settled; only the replies stay in view.
  const shown = $derived(expanded ? turn.items : turn.items.filter((m) => m.role === 'assistant'));
  const lastIndex = $derived(turn.items.length - 1);
</script>

<MessageScroller.Item scrollAnchor class="message-in">
  <UserMessage item={turn.user} {onedit} />
</MessageScroller.Item>
<MessageScroller.Item class="message-in">
  <TurnStatus user={turn.user} items={turn.items} live={turn.live} {expanded} ontoggle={() => (expanded = !expanded)} {onretry} />
</MessageScroller.Item>
{#each shown as m (m)}
  {@const Row = rows[m.role as Exclude<ChatMessage['role'], 'user'>] as Component<{ item: ChatMessage; streaming?: boolean }>}
  <!-- Expanded steps read as one list hanging off the status line, not separate messages. -->
  <MessageScroller.Item class={m.role === 'assistant' ? 'message-in' : 'message-in -my-2 ml-1.5 border-l border-border pl-3'}>
    <Row item={m} streaming={turn.live && m === turn.items[lastIndex]} />
  </MessageScroller.Item>
{/each}
