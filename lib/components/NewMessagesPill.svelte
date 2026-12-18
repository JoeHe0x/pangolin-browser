<script lang="ts">
  import { t } from '../i18n.svelte';
  import ArrowDown from '@lucide/svelte/icons/arrow-down';
  import { useMessageScroller, useMessageScrollerScrollable } from '@/lib/components/ui/message-scroller';
  import Odometer from './Odometer.svelte';

  /** `version` changes whenever the transcript grows; `count` is the number of conversation turns. */
  let { version, count, session }: { version: string; count: number; session: string | null } = $props();

  const scroller = useMessageScroller();
  const scrollable = useMessageScrollerScrollable();

  // New content that arrived while the reader was scrolled up: autoScroll only follows at the end.
  let unseen = $state(false);
  let unseenCount = $state(0);
  let seenVersion: string | undefined;
  let seenCount = 0;
  let seenSession: string | null | undefined;
  $effect(() => {
    const sessionChanged = seenSession !== undefined && session !== seenSession;
    seenSession = session;
    if (sessionChanged) {
      seenVersion = version;
      seenCount = count;
      unseen = false;
      unseenCount = 0;
      return;
    }
    const changed = seenVersion !== undefined && version !== seenVersion;
    if (count < seenCount) {
      unseen = false;
      unseenCount = 0;
    } else if (changed && scrollable.end) {
      unseen = true;
      unseenCount += Math.max(0, count - seenCount);
      if (unseenCount === 0) unseenCount = 1;
    }
    seenVersion = version;
    seenCount = count;
  });
  $effect(() => {
    if (scrollable.end) return;
    unseen = false;
    unseenCount = 0;
  });

  function jump() {
    unseen = false;
    unseenCount = 0;
    scroller.scrollToEnd();
  }
</script>

{#if unseen}
  <button
    type="button"
    class="pill-in absolute inset-s-1/2 bottom-2 z-10 flex h-8 -translate-x-1/2 items-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-medium text-primary-foreground"
    onclick={jump}
  >
    <ArrowDown class="arrow-bob size-3.5" />
    <span class="inline-flex min-w-5 items-center justify-center rounded-full bg-primary-foreground/15 px-1 tabular-nums">
      <Odometer value={String(unseenCount)} />
    </span>
    {t('New messages')}
  </button>
{/if}
