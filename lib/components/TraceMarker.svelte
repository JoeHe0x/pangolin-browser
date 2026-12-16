<script lang="ts">
  let { status = 'done' }: { status?: 'running' | 'done' | 'error' } = $props();
  const dot = $derived(status === 'running' ? 'bg-warning animate-pulse' : status === 'error' ? 'bg-destructive' : 'bg-success');
</script>

<span class="size-1.5 shrink-0 rounded-full {dot}" aria-hidden="true"></span>
