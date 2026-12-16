<script lang="ts">
  import { t } from '../i18n.svelte';
  import Check from '@lucide/svelte/icons/check';
  import Copy from '@lucide/svelte/icons/copy';
  import { Button } from '@/lib/components/ui/button';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import * as Message from '@/lib/components/ui/message';
  import type { AssistantItem } from '../host.svelte';
  import Markdown from './Markdown.svelte';

  /** `lead` marks the first reply of a turn, which carries the assistant's mark. */
  let { item, streaming = false, lead = false }: { item: AssistantItem; streaming?: boolean; lead?: boolean } = $props();

  let copied = $state(false);
  async function copy() {
    await navigator.clipboard.writeText(item.text);
    copied = true;
    setTimeout(() => (copied = false), 1500);
  }
</script>

<Message.Root>
  <Message.Content class="group/reply">
    {#if lead}
      <span class="ai-gradient-fill mb-1 flex size-6 items-center justify-center rounded-full text-white shadow-sm"><Sparkles class="size-3.5" /></span>
    {/if}
    <Markdown content={item.text} class="text-base" />
    {#if !streaming}
      <Button
        variant="ghost"
        size="icon"
        class="size-6 w-fit text-muted-foreground opacity-50 transition-opacity hover:opacity-100 focus-visible:opacity-100"
        aria-label={t('Copy reply')}
        title={t('Copy reply')}
        onclick={copy}
      >
        {#if copied}<Check />{:else}<Copy />{/if}
      </Button>
    {/if}
  </Message.Content>
</Message.Root>
