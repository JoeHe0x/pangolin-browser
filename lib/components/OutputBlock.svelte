<script lang="ts">
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import * as CodeBlock from '@/lib/components/ui/code-block';
  import { t } from '../i18n.svelte';

  /** A tool's output: a short preview, with a toggle for the whole text. */
  let { code }: { code: string } = $props();

  const PREVIEW_LINES = 8;
  let full = $state(false);
  const long = $derived(code.split('\n').length > PREVIEW_LINES || code.length > 600);
</script>

<div class="show-more" data-open={full || undefined}>
  <CodeBlock.Root size="sm"><CodeBlock.Content wrap {code} /></CodeBlock.Root>
</div>
{#if long}
  <button
    type="button"
    class="flex w-fit items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
    aria-expanded={full}
    onclick={() => (full = !full)}
  >
    {full ? t('Show less') : t('Show full output')}
    <ChevronDown class="size-3.5 transition-transform duration-300 ease-spring {full ? 'rotate-180' : ''}" />
  </button>
{/if}
