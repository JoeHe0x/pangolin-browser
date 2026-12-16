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
  <ul class="flex flex-col px-3 pb-2.5" aria-label={t('Suggestions')}>
    {#each shown as text (text)}
      <li class="group/suggestion flex items-center border-t border-border first:border-t-0">
        <button
          type="button"
          class="flex min-w-0 flex-1 items-baseline gap-2.5 rounded-md py-2 text-left text-sm text-secondary-foreground transition-colors hover:text-foreground"
          {disabled}
          onclick={() => onpick(t(text))}
        >
          <span class="size-1.5 shrink-0 translate-y-px bg-border transition-colors group-hover/suggestion:bg-ai" aria-hidden="true"></span>
          <span class="min-w-0 flex-1">{t(text)}</span>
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
    {#if pool.length > 3}
      <li>
        <button
          type="button"
          class="py-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
          {disabled}
          onclick={() => (page = (page + 1) % pool.length)}
        >
          {t('Refresh suggestions')}
        </button>
      </li>
    {/if}
  </ul>
{/if}
