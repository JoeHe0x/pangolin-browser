<script lang="ts">
  let { running = false }: { running?: boolean } = $props();
</script>

{#if running}
  <span class="relative flex size-1.5 shrink-0" aria-hidden="true">
    <span class="absolute inline-flex size-full animate-pulse rounded-full bg-ai/50"></span>
    <span class="relative inline-flex size-1.5 rounded-full bg-ai"></span>
  </span>
{/if}
