<script lang="ts">
  import * as Message from '@/lib/components/ui/message';
  import type { UserItem } from '../host.svelte';

  let { item }: { item: UserItem } = $props();
</script>

<Message.Root align="end">
  <Message.Content class="items-end">
    {#if item.element}
      <p class="max-w-full truncate text-xs text-muted-foreground" title={item.element.selector}>
        <code class="font-code">{item.element.tag}</code> {item.element.text || item.element.selector}
      </p>
    {/if}
    <p class="w-fit max-w-4/5 rounded-2xl bg-user-bubble px-3 py-2 whitespace-pre-wrap">{item.text}</p>
  </Message.Content>
</Message.Root>
