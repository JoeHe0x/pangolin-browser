<script lang="ts" module>
  export type MenuItem = { key: string; label: string; hint?: string };
</script>

<script lang="ts">
  let { items, active, onselect }: { items: MenuItem[]; active: number; onselect: (index: number) => void } = $props();
</script>

<ul role="listbox" class="absolute inset-x-0 bottom-full z-10 mb-2 max-h-56 overflow-y-auto rounded-2xl border bg-popover p-1 text-sm text-popover-foreground shadow-lg">
  {#each items as item, i (item.key)}
    <!-- mousedown, not click: the textarea must keep focus -->
    <li
      role="option"
      aria-selected={i === active}
      class="flex cursor-pointer items-baseline gap-2 rounded-xl px-3 py-1.5 {i === active ? 'bg-accent text-accent-foreground' : ''}"
      onmousedown={(e) => {
        e.preventDefault();
        onselect(i);
      }}
    >
      <span class="shrink-0 font-medium">{item.label}</span>
      {#if item.hint}<span class="min-w-0 truncate text-muted-foreground">{item.hint}</span>{/if}
    </li>
  {/each}
</ul>
