<script lang="ts">
  import * as CodeBlock from '@/lib/components/ui/code-block';
  import { t } from '../i18n.svelte';

  /** A tool's output: a short preview, with a toggle for the whole text. */
  let { code }: { code: string } = $props();

  const PREVIEW_LINES = 8;
  let full = $state(false);
  const long = $derived(code.split('\n').length > PREVIEW_LINES || code.length > 600);
</script>

<CodeBlock.Root size="sm"><CodeBlock.Content wrap class={full ? 'max-h-96' : 'max-h-32'} {code} /></CodeBlock.Root>
{#if long}
  <button type="button" class="w-fit text-xs text-muted-foreground hover:text-foreground" onclick={() => (full = !full)}>
    {full ? t('Show less') : t('Show full output')}
  </button>
{/if}
