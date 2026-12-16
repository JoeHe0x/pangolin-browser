<script lang="ts">
  import { t } from '../i18n.svelte';
  import X from '@lucide/svelte/icons/x';
  import type { PageTab } from '../host.svelte';
  import { isReadableUrl } from '../page-tools';

  let { tab, disabled, onpick }: { tab: PageTab | null; disabled: boolean; onpick: (text: string) => void } = $props();

  const GENERIC = ['Summarize this page', 'List the key points as bullets', 'Ask a question about this page', 'Take a screenshot and describe what you see'];
  const BY_HOST: [RegExp, string[]][] = [
    [/^(mail\.google\.com|outlook\.(live|office)\.com)$/, ['Draft a reply to this email', 'Summarize the unread emails', 'Find action items in this inbox', 'Ask a question about this page']],
    [/(^|\.)(youtube\.com|bilibili\.com)$/, ['Summarize this video', 'List the key points as bullets', 'Ask a question about this page', 'Take a screenshot and describe what you see']],
    [/^github\.com$/, ['Explain this repository', 'Summarize this page', 'Find setup steps in this README', 'Ask a question about this page']],
  ];

  function textsFor(url: string): string[] {
    try {
      const { hostname } = new URL(url);
      return BY_HOST.find(([pattern]) => pattern.test(hostname))?.[1] ?? GENERIC;
    } catch {
      return GENERIC;
    }
  }

  let dismissed = $state(new Set<string>());
  let page = $state(0);
  let lastUrl = $state<string | null>(null);
  $effect(() => {
    const url = tab?.url ?? null;
    if (url === lastUrl) return;
    lastUrl = url;
    dismissed = new Set();
    page = 0;
  });

  const pool = $derived(tab && isReadableUrl(tab.url) ? textsFor(tab.url).filter((text) => !dismissed.has(text)) : []);
  const shown = $derived(pool.length <= 3 ? pool : Array.from({ length: 3 }, (_, i) => pool[(page + i) % pool.length]!));

  function dismiss(text: string) {
    dismissed = new Set([...dismissed, text]);
  }
</script>

{#if shown.length > 0}
  <div class="flex flex-col items-start gap-2 px-3.5 pb-1.5">
    {#each shown as text, i (text)}
      <div class="suggestion-in group/suggestion flex max-w-full items-center rounded-full border border-border bg-background transition-colors hover:bg-accent" style="--i: {i}">
        <button type="button" class="min-w-0 truncate py-2 pr-1 pl-3.5 text-left text-sm" {disabled} onclick={() => onpick(t(text))}>
          {t(text)}
        </button>
        <button
          type="button"
          class="mr-1.5 flex size-6 shrink-0 items-center justify-center rounded-full text-muted-foreground opacity-0 transition-opacity hover:bg-accent hover:text-foreground focus-visible:opacity-100 group-hover/suggestion:opacity-100"
          aria-label={t('Dismiss suggestion')}
          onclick={() => dismiss(text)}
        >
          <X class="size-3.5" />
        </button>
      </div>
    {/each}
    {#if pool.length > 3}
      <button
        type="button"
        class="px-0.5 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
        {disabled}
        onclick={() => (page = (page + 1) % pool.length)}
      >
        {t('Refresh suggestions')}
      </button>
    {/if}
  </div>
{/if}
