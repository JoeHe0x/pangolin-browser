<script lang="ts">
  import { t } from '../i18n.svelte';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import ChevronUp from '@lucide/svelte/icons/chevron-up';
  import X from '@lucide/svelte/icons/x';
  import { Button } from '@/lib/components/ui/button';
  import { Input } from '@/lib/components/ui/input';

  const MAX_MATCHES = 500;

  /** `root` is the transcript; `viewport` is the scroll box; `version` changes while it streams so the matches follow. */
  let {
    root,
    viewport,
    version,
    onclose,
  }: { root: HTMLElement | null; viewport: HTMLElement | null; version: string; onclose: () => void } = $props();

  let query = $state('');
  let input = $state<HTMLInputElement | null>(null);
  let ranges = $state.raw<Range[]>([]);
  let index = $state(0);
  let markers = $state.raw<{ index: number; percent: number }[]>([]);

  $effect(() => input?.focus());

  function collect(): Range[] {
    const needle = query.toLowerCase();
    if (!root || !needle) return [];
    const found: Range[] = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node && found.length < MAX_MATCHES; node = walker.nextNode()) {
      const text = node.textContent!.toLowerCase();
      for (let at = text.indexOf(needle); at !== -1 && found.length < MAX_MATCHES; at = text.indexOf(needle, at + needle.length)) {
        const range = new Range();
        range.setStart(node, at);
        range.setEnd(node, at + needle.length);
        found.push(range);
      }
    }
    return found;
  }

  // Search again when the query or the transcript changes, keeping the current match where possible.
  $effect(() => {
    void version;
    ranges = collect();
    index = Math.min(index, Math.max(0, ranges.length - 1));
  });

  function measure() {
    if (!viewport || ranges.length === 0) {
      markers = [];
      return;
    }
    const box = viewport.getBoundingClientRect();
    const height = Math.max(viewport.scrollHeight, box.height, 1);
    markers = ranges.map((range, i) => {
      const rect = range.getBoundingClientRect();
      const y = rect.top - box.top + viewport.scrollTop + Math.min(rect.height, 24) / 2;
      return { index: i, percent: Math.max(0, Math.min(100, (y / height) * 100)) };
    });
  }

  $effect(() => {
    void ranges;
    void viewport;
    const frame = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(frame);
  });

  $effect(() => {
    if (!viewport) return;
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    const observer = new ResizeObserver(update);
    observer.observe(viewport);
    update();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  });

  // Paint with the CSS Custom Highlight API, so the transcript's DOM is left alone.
  $effect(() => {
    CSS.highlights.set('find', new Highlight(...ranges));
    const current = ranges[index];
    if (current) CSS.highlights.set('find-current', new Highlight(current));
    else CSS.highlights.delete('find-current');
  });
  $effect(() => () => {
    CSS.highlights.delete('find');
    CSS.highlights.delete('find-current');
  });

  function reveal() {
    ranges[index]?.startContainer.parentElement?.scrollIntoView({ block: 'center' });
  }

  function step(delta: number) {
    if (ranges.length === 0) return;
    index = (index + delta + ranges.length) % ranges.length;
    reveal();
  }

  function jumpAt(event: MouseEvent) {
    if (markers.length === 0) return;
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const at = ((event.clientY - box.top) / Math.max(box.height, 1)) * 100;
    let best = markers[0]!;
    for (const marker of markers) {
      if (Math.abs(marker.percent - at) < Math.abs(best.percent - at)) best = marker;
    }
    index = best.index;
    reveal();
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      step(e.shiftKey ? -1 : 1);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onclose();
    }
  }
</script>

<div class="absolute inset-x-3 top-2 z-10 flex items-center gap-1 rounded-full border bg-popover p-1 pl-3 shadow-lg" role="search">
  <Input
    bind:ref={input}
    bind:value={query}
    class="h-8 min-w-0 flex-1 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
    placeholder={t('Find in chat')}
    aria-label={t('Find in chat')}
    oninput={() => {
      index = 0;
      ranges = collect();
      reveal();
    }}
    {onkeydown}
  />
  <span class="shrink-0 text-xs text-muted-foreground tabular-nums">
    {query ? (ranges.length ? `${index + 1}/${ranges.length}` : t('No results')) : ''}
  </span>
  <Button variant="ghost" size="icon-xs" class="rounded-full" aria-label={t('Previous match')} onclick={() => step(-1)}><ChevronUp /></Button>
  <Button variant="ghost" size="icon-xs" class="rounded-full" aria-label={t('Next match')} onclick={() => step(1)}><ChevronDown /></Button>
  <Button variant="ghost" size="icon-xs" class="rounded-full" aria-label={t('Close find')} onclick={onclose}><X /></Button>
</div>

{#if query && markers.length > 0}
  <button
    type="button"
    class="absolute top-12 right-1.5 bottom-4 z-10 w-3 cursor-pointer border-0 bg-transparent p-0"
    aria-label={t('Find matches')}
    title={t('Jump to a match')}
    onclick={jumpAt}
  >
    <span class="absolute inset-y-0 left-1/2 w-1 -translate-x-1/2 rounded-full bg-border/35"></span>
    {#each markers as marker (marker.index)}
      <span
        class="absolute left-1/2 -translate-x-1/2 rounded-full {marker.index === index ? 'h-1 w-3 bg-ai' : 'h-0.5 w-2 bg-muted-foreground/55'}"
        style="top: {marker.percent}%"
      ></span>
    {/each}
  </button>
{/if}
