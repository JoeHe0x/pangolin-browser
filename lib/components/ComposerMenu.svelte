<script lang="ts" module>
  /** The textarea points at these through aria-controls / aria-activedescendant. */
  export const MENU_ID = 'composer-menu';
  export const optionId = (i: number) => `${MENU_ID}-${i}`;

  export type MenuItem = {
    key: string;
    label: string;
    hint?: string;
    description?: string;
    meta?: string;
    iconUrl?: string;
    icon?: 'skill' | 'new';
  };
</script>

<script lang="ts">
  import Box from '@lucide/svelte/icons/box';
  import Globe from '@lucide/svelte/icons/globe';
  import SquarePen from '@lucide/svelte/icons/square-pen';
  import { t } from '../i18n.svelte';

  let {
    items,
    active,
    query = '',
    onselect,
    onhover,
  }: { items: MenuItem[]; active: number; query?: string; onselect: (index: number) => void; onhover: (index: number) => void } = $props();

  /** Split text around the typed query so the matching run can be marked. */
  function highlight(text: string, needle: string) {
    const q = needle.trim().toLowerCase();
    if (!q) return [{ text, hit: false }];
    const parts: { text: string; hit: boolean }[] = [];
    const lower = text.toLowerCase();
    let from = 0;
    for (let at = lower.indexOf(q); at !== -1; at = lower.indexOf(q, from)) {
      if (at > from) parts.push({ text: text.slice(from, at), hit: false });
      parts.push({ text: text.slice(at, at + q.length), hit: true });
      from = at + q.length;
    }
    if (from < text.length) parts.push({ text: text.slice(from), hit: false });
    return parts;
  }

  let list = $state<HTMLUListElement | null>(null);
  let broken = $state<string[]>([]);

  $effect(() => {
    if (active < 0) return;
    requestAnimationFrame(() => list?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }));
  });
</script>

<div
  class="popover-in absolute inset-x-0 bottom-full z-20 mb-2 flex max-h-80 origin-bottom flex-col overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-lg"
>
  <ul bind:this={list} id={MENU_ID} role="listbox" aria-label={t('Suggestions')} class="min-h-0 flex-1 overflow-y-auto p-1.5">
    {#each items as item, i (item.key)}
      <!-- mousedown, not click: the textarea must keep focus -->
      <li
        id={optionId(i)}
        role="option"
        aria-selected={i === active}
        class="flex min-h-8 cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-sm text-foreground transition-colors {i === active ? 'bg-accent' : 'hover:bg-accent/60'}"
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
              <Box class="size-3.5" strokeWidth={1.8} />
            {/if}
          </span>
        {:else}
          <Globe class="size-4 shrink-0 text-muted-foreground" strokeWidth={1.8} />
        {/if}
        <span class="min-w-0 flex-1">
          <span class="flex min-w-0 items-center gap-2">
            <span class="min-w-0 flex-1 truncate font-medium"
              >{#each highlight(item.label, query) as part, k (k)}{#if part.hit}<mark class="bg-transparent font-semibold text-ai">{part.text}</mark>{:else}{part.text}{/if}{/each}</span
            >
            {#if item.meta}<span class="shrink-0 text-xs text-muted-foreground">{item.meta}</span>{/if}
            {#if item.hint}
              <span class="max-w-40 shrink-0 truncate text-xs text-muted-foreground"
                >{#each highlight(item.hint, query) as part, k (k)}{#if part.hit}<mark class="bg-transparent font-semibold text-ai">{part.text}</mark>{:else}{part.text}{/if}{/each}</span
              >
            {/if}
          </span>
          {#if item.description}
            <span class="mt-0.5 block line-clamp-2 text-xs leading-relaxed text-muted-foreground">{item.description}</span>
          {/if}
        </span>
      </li>
    {/each}
  </ul>
  <div class="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-t border-border/70 px-2.5 py-1.5 text-xs text-muted-foreground/75" aria-hidden="true">
    <span class="inline-flex items-center gap-1">
      <kbd class="rounded border border-border/70 bg-muted/50 px-1 leading-4">↑</kbd>
      <kbd class="rounded border border-border/70 bg-muted/50 px-1 leading-4">↓</kbd>
      {t('Select')}
    </span>
    <span>·</span>
    <span class="inline-flex items-center gap-1">
      <kbd class="rounded border border-border/70 bg-muted/50 px-1 leading-4">Enter</kbd>
      {t('Run')}
    </span>
    <span>·</span>
    <span class="inline-flex items-center gap-1">
      <kbd class="rounded border border-border/70 bg-muted/50 px-1 leading-4">Esc</kbd>
      {t('Close')}
    </span>
  </div>
</div>
