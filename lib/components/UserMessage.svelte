<script lang="ts">
  import Pencil from '@lucide/svelte/icons/pencil';
  import { Button } from '@/lib/components/ui/button';
  import * as Message from '@/lib/components/ui/message';
  import { Textarea } from '@/lib/components/ui/textarea';
  import type { UserItem } from '../host.svelte';

  /** `onedit` is absent while the chat cannot be rewound (a run is open). */
  let { item, onedit }: { item: UserItem; onedit?: (text: string) => void } = $props();

  let editing = $state(false);
  let draft = $state('');

  function start() {
    draft = item.text;
    editing = true;
  }

  function save() {
    const text = draft.trim();
    editing = false;
    if (text && text !== item.text) onedit?.(text);
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      save();
    } else if (e.key === 'Escape') editing = false;
  }
</script>

<Message.Root align="end">
  <Message.Content class="group/user items-end">
    {#if item.element}
      <p class="max-w-full truncate text-xs text-muted-foreground" title={item.element.selector}>
        <code class="font-code">{item.element.tag}</code> {item.element.text || item.element.selector}
      </p>
    {/if}
    {#if editing}
      <div class="flex w-full flex-col items-end gap-2">
        <Textarea class="field-sizing-content max-h-40 min-h-10 w-full" bind:value={draft} {onkeydown} />
        <div class="flex gap-2">
          <Button variant="ghost" size="sm" onclick={() => (editing = false)}>Cancel</Button>
          <Button size="sm" onclick={save}>Resend</Button>
        </div>
      </div>
    {:else}
      <p class="w-fit max-w-4/5 rounded-2xl bg-user-bubble px-3 py-2 whitespace-pre-wrap">{item.text}</p>
      {#if onedit}
        <Button
          variant="ghost"
          size="icon"
          class="size-6 text-muted-foreground opacity-0 transition-opacity group-hover/user:opacity-100 focus-visible:opacity-100"
          aria-label="Edit and resend"
          title="Edit and resend from here"
          onclick={start}
        >
          <Pencil />
        </Button>
      {/if}
    {/if}
  </Message.Content>
</Message.Root>
