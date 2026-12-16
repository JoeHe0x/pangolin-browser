<script lang="ts">
  import { t } from '../i18n.svelte';
  import Camera from '@lucide/svelte/icons/camera';
  import FileText from '@lucide/svelte/icons/file-text';
  import ListChecks from '@lucide/svelte/icons/list-checks';
  import Mail from '@lucide/svelte/icons/mail';
  import MessageCircleQuestion from '@lucide/svelte/icons/message-circle-question';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import Video from '@lucide/svelte/icons/video';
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

  const ICONS: [RegExp, typeof Sparkles][] = [
    [/email|inbox|reply/i, Mail],
    [/video/i, Video],
    [/screenshot/i, Camera],
    [/key points|action items|setup steps/i, ListChecks],
    [/question/i, MessageCircleQuestion],
    [/summarize|explain/i, FileText],
  ];
  const iconFor = (text: string) => ICONS.find(([pattern]) => pattern.test(text))?.[1] ?? Sparkles;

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
  <div class="flex flex-col gap-2 px-2 pb-2.5">
    {#each shown as text, i (text)}
      {@const Icon = iconFor(text)}
      <div
        class="suggestion-in group/suggestion flex items-center gap-3 rounded-2xl border border-border/60 bg-card/60 p-1 pl-3 shadow-sm backdrop-blur-sm transition-all hover:-translate-y-px hover:border-ring/40 hover:bg-card hover:shadow-md"
        style="--i: {i}"
      >
        <span class="ai-gradient-fill flex size-7 shrink-0 items-center justify-center rounded-full text-white"><Icon class="size-3.5" /></span>
        <button type="button" class="min-w-0 flex-1 py-2 text-left text-sm leading-snug" {disabled} onclick={() => onpick(t(text))}>
          {t(text)}
        </button>
        <button
          type="button"
          class="flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground opacity-0 transition-opacity hover:bg-accent hover:text-foreground focus-visible:opacity-100 group-hover/suggestion:opacity-100"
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
        class="w-fit px-1 py-0.5 text-xs text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
        {disabled}
        onclick={() => (page = (page + 1) % pool.length)}
      >
        {t('Refresh suggestions')}
      </button>
    {/if}
  </div>
{/if}
