<script lang="ts">
  import { t } from '../i18n.svelte';
  import Check from '@lucide/svelte/icons/check';
  import Copy from '@lucide/svelte/icons/copy';
  import { Button } from '@/lib/components/ui/button';
  import * as Message from '@/lib/components/ui/message';
  import type { AssistantItem } from '../host.svelte';
  import Markdown from './Markdown.svelte';

  let { item, streaming = false }: { item: AssistantItem; streaming?: boolean } = $props();

  let copied = $state(false);
  async function copy() {
    await navigator.clipboard.writeText(item.text);
    copied = true;
    setTimeout(() => (copied = false), 1500);
  }
</script>

<Message.Root>
  <Message.Content class="group/reply">
    <Markdown content={item.text} class="text-base" />
    {#if !streaming}
      <Button
        variant="ghost"
        size="icon"
        class="size-6 w-fit text-muted-foreground opacity-0 transition-opacity group-hover/reply:opacity-100 focus-visible:opacity-100"
        aria-label={t('Copy reply')}
        title={t('Copy reply')}
        onclick={copy}
      >
        {#if copied}<Check />{:else}<Copy />{/if}
      </Button>
    {/if}
  </Message.Content>
</Message.Root>
