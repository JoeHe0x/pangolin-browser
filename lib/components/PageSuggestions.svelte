<script lang="ts">
  import { untrack } from 'svelte';
  import { t } from '../i18n.svelte';
  import X from '@lucide/svelte/icons/x';
  import type { PageTab } from '../host.svelte';
  import { isReadableUrl } from '../page-tools';

  let { tab, disabled, onpick, suggest }: { tab: PageTab | null; disabled: boolean; onpick: (text: string) => void; suggest: (tab: PageTab, avoid: string[]) => Promise<string[]> } = $props();

  let items = $state<string[]>([]);
  let loading = $state(false);

  // Ask again only when the page itself changes, not on every title or favicon update.
  const pageKey = $derived(!disabled && tab && !tab.error && isReadableUrl(tab.url) ? `${tab.id}\n${tab.url}` : null);
  let requested = 0;

  async function load(avoid: string[] = []) {
    const current = tab;
    if (!current) return;
    const mine = ++requested;
    loading = true;
    try {
      const next = await suggest($state.snapshot(current), avoid);
      // A refresh that finds nothing new keeps what is already shown.
      if (mine === requested && (next.length || !avoid.length)) items = next;
    } catch {
      if (mine === requested && !avoid.length) items = [];
    } finally {
      if (mine === requested) loading = false;
    }
  }

  $effect(() => {
    items = [];
    if (pageKey) untrack(() => void load());
    else requested++;
  });

  function dismiss(text: string) {
    items = items.filter((item) => item !== text);
  }
</script>

{#if items.length > 0}
  <ul class="flex flex-col px-3 pb-2.5" aria-label={t('Suggestions')}>
    {#each items as text, i (text)}
      <li class="suggestion-in group/suggestion flex items-center border-t border-border first:border-t-0" style="--i: {i}">
        <button
          type="button"
          class="flex min-w-0 flex-1 items-baseline gap-2.5 rounded-md py-2 text-left text-sm text-secondary-foreground transition-colors hover:text-foreground"
          {disabled}
          onclick={() => onpick(text)}
        >
          <span class="size-1.5 shrink-0 translate-y-px bg-border transition-colors group-hover/suggestion:bg-ai" aria-hidden="true"></span>
          <span class="min-w-0 flex-1">{text}</span>
        </button>
        <button
          type="button"
          class="flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity hover:text-foreground focus-visible:opacity-100 group-hover/suggestion:opacity-100"
          aria-label={t('Dismiss suggestion')}
          onclick={() => dismiss(text)}
        >
          <X class="size-3.5" />
        </button>
      </li>
    {/each}
    <li>
      <button
        type="button"
        class="py-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
        disabled={disabled || loading}
        onclick={() => load(items)}
      >
        {t('Refresh suggestions')}
      </button>
    </li>
  </ul>
{/if}
