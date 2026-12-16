<script lang="ts" module>
  export type MenuItem = { key: string; label: string; hint?: string; iconUrl?: string; icon?: 'command' | 'new' };
</script>

<script lang="ts">
  import Globe from '@lucide/svelte/icons/globe';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import SquarePen from '@lucide/svelte/icons/square-pen';

  let {
    items,
    active,
    onselect,
    onhover,
  }: { items: MenuItem[]; active: number; onselect: (index: number) => void; onhover: (index: number) => void } = $props();

  let list = $state<HTMLUListElement | null>(null);
  let broken = $state<string[]>([]);

  $effect(() => {
    if (active < 0) return;
    requestAnimationFrame(() => list?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }));
  });
</script>

<ul
  bind:this={list}
  role="listbox"
  class="popover-in absolute inset-x-0 bottom-full z-20 mb-2 max-h-80 origin-bottom overflow-y-auto rounded-2xl border border-border/60 bg-popover/90 p-1.5 text-popover-foreground shadow-xl backdrop-blur-md"
>
  {#each items as item, i (item.key)}
    <!-- mousedown, not click: the textarea must keep focus -->
    <li
      role="option"
      aria-selected={i === active}
      class="flex min-h-8 cursor-pointer items-center gap-2 rounded-xl px-2 py-1.5 text-sm text-foreground transition-colors {i === active ? 'bg-accent' : 'hover:bg-accent/60'}"
      onmousedown={(e) => {
        e.preventDefault();
        onselect(i);
      }}
      onmouseenter={() => onhover(i)}
    >
      {#if item.iconUrl && !broken.includes(item.iconUrl)}
        <img
          class="size-4 shrink-0 rounded-sm"
          src={item.iconUrl}
          alt=""
          onerror={() => (broken = [...broken, item.iconUrl!])}
        />
      {:else if item.icon}
        <span class="flex size-6 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          {#if item.icon === 'new'}
            <SquarePen class="size-3.5" strokeWidth={1.8} />
          {:else}
            <Sparkles class="size-3.5" strokeWidth={1.8} />
          {/if}
        </span>
      {:else}
        <Globe class="size-4 shrink-0 text-muted-foreground" strokeWidth={1.8} />
      {/if}
      <span class="min-w-0 flex-1 truncate font-medium">{item.label}</span>
      {#if item.hint}
        <span class="max-w-40 shrink-0 truncate text-xs text-muted-foreground">{item.hint}</span>
      {/if}
    </li>
  {/each}
</ul>
