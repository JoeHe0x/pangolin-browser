<script lang="ts">
  import type { DiffLine } from '../diff';

  let { lines }: { lines: DiffLine[] } = $props();
  const added = $derived(lines.filter((l) => l.kind === 'add').length);
  const removed = $derived(lines.length - added);
</script>

<div class="overflow-hidden rounded-md border border-border font-code text-xs">
  <div class="flex gap-2 border-b border-border bg-muted/50 px-2 py-1 tabular-nums text-muted-foreground">
    <span class="text-success">+{added}</span>
    <span class="text-destructive">−{removed}</span>
  </div>
  <div class="max-h-48 overflow-auto">
    {#each lines as line, i (i)}
      <div class="flex whitespace-pre-wrap break-all px-2 {line.kind === 'add' ? 'bg-success/10 text-success' : 'bg-destructive/10 text-destructive'}">
        <span class="w-3 shrink-0 select-none">{line.kind === 'add' ? '+' : '−'}</span>
        <span class="min-w-0">{line.text || ' '}</span>
      </div>
    {/each}
  </div>
</div>
