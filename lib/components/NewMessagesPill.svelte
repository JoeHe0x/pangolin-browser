<script lang="ts">
  import { t } from '../i18n.svelte';
  import ArrowDown from '@lucide/svelte/icons/arrow-down';
  import { useMessageScroller, useMessageScrollerScrollable } from '@/lib/components/ui/message-scroller';

  /** Changes whenever the transcript grows. */
  let { version }: { version: string } = $props();

  const scroller = useMessageScroller();
  const scrollable = useMessageScrollerScrollable();

  // New content that arrived while the reader was scrolled up: autoScroll only follows at the end.
  let unseen = $state(false);
  let seenVersion: string | undefined;
  $effect(() => {
    const changed = seenVersion !== undefined && version !== seenVersion;
    seenVersion = version;
    if (changed && scrollable.end) unseen = true;
  });
  $effect(() => {
    if (!scrollable.end) unseen = false;
  });
</script>

{#if unseen}
  <button
    type="button"
    class="absolute inset-s-1/2 bottom-14 flex -translate-x-1/2 items-center gap-1 rounded-full border border-border bg-primary px-3 py-1 text-xs text-primary-foreground shadow-md"
    onclick={() => scroller.scrollToEnd()}
  >
    <ArrowDown class="size-3.5" /> {t('New messages')}
  </button>
{/if}
