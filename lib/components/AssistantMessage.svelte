<script lang="ts">
  import { t } from '../i18n.svelte';
  import Check from '@lucide/svelte/icons/check';
  import Copy from '@lucide/svelte/icons/copy';
  import { Button } from '@/lib/components/ui/button';
  import * as Message from '@/lib/components/ui/message';
  import type { AssistantItem } from '../host.svelte';
  import Hint from './Hint.svelte';
  import Markdown from './Markdown.svelte';

  let { item, copyable = false, muted = false }: { item: AssistantItem; copyable?: boolean; muted?: boolean } = $props();

  let copied = $state(false);
  async function copy() {
    await navigator.clipboard.writeText(item.text);
    copied = true;
    setTimeout(() => (copied = false), 1500);
  }
</script>

<Message.Root>
  <Message.Content class="group/reply">
    <Markdown content={item.text} class={muted ? 'text-sm text-muted-foreground' : 'text-base'} />
    {#if copyable}
      <span class="relative inline-flex">
        <Hint content={copied ? t('Copied') : t('Copy reply')}>
          <Button
            variant="ghost"
            size="icon"
            class="size-6 w-fit text-muted-foreground opacity-80 transition-opacity hover:opacity-100 focus-visible:opacity-100"
            aria-label={copied ? t('Copied') : t('Copy reply')}
            onclick={copy}
          >
            <span class="roll-swap" data-done={copied || undefined} aria-hidden="true">
              <Copy /><Check />
            </span>
          </Button>
        </Hint>
        {#if copied}<span class="copy-tip" role="status">{t('Copied')}</span>{/if}
      </span>
    {/if}
  </Message.Content>
</Message.Root>
