<script lang="ts">
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import { cn } from '@/lib/utils.js';
  import { modelBrand } from '../model-brand';

  let { ids, class: className }: { ids: (string | null | undefined)[]; class?: string } = $props();
  const svg = $derived(modelBrand(...ids));
</script>

{#if svg}
  <!-- Bundled logo files, not user or web content. -->
  <span class={cn('inline-flex size-4 shrink-0 items-center justify-center [&>svg]:size-full', className)} aria-hidden="true">{@html svg}</span>
{:else}
  <Sparkles class={cn('size-4 shrink-0 text-ai', className)} />
{/if}
