<script lang="ts">
  import type { Component } from 'svelte';
  import { cn } from '@/lib/utils.js';

  let { status = 'done', icon: Icon }: { status?: 'running' | 'done' | 'error'; icon?: Component<{ class?: string }> } = $props();
  const dot = $derived(status === 'running' ? 'bg-warning animate-pulse' : status === 'error' ? 'bg-destructive' : 'bg-success');
  const tone = $derived(status === 'running' ? 'text-warning animate-pulse' : status === 'error' ? 'text-destructive' : 'text-muted-foreground');
</script>

{#if Icon}
  <Icon class={cn('size-3.5 shrink-0', tone)} />
{:else}
  <span class="size-1.5 shrink-0 rounded-full {dot}" aria-hidden="true"></span>
{/if}
