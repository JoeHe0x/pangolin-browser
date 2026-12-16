<script lang="ts">
  import { t } from '../i18n.svelte';
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import Camera from '@lucide/svelte/icons/camera';
  import FileText from '@lucide/svelte/icons/file-text';
  import Globe from '@lucide/svelte/icons/globe';
  import ListChecks from '@lucide/svelte/icons/list-checks';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import * as Empty from '@/lib/components/ui/empty';
  import * as Item from '@/lib/components/ui/item';
  import * as Kbd from '@/lib/components/ui/kbd';
  import type { PageTab } from '../host.svelte';
  import { isReadableUrl } from '../page-tools';

  let { disabled, tab = null, onpick }: { disabled: boolean; tab?: PageTab | null; onpick: (text: string) => void } = $props();

  const pageLabel = $derived(tab && isReadableUrl(tab.url) ? tab.title || tab.url : null);

  const suggestions = [
    { text: 'Summarize this page', icon: FileText },
    { text: 'List the key points as bullets', icon: ListChecks },
    { text: 'Take a screenshot and describe what you see', icon: Camera },
  ];
</script>

<Empty.Root class="border-0">
  <Empty.Header>
    <Empty.Media variant="icon" class="size-10 rounded-xl bg-ai/10 text-ai"><Sparkles /></Empty.Media>
    <Empty.Title class="text-2xl tracking-tight">Pangolin</Empty.Title>
    <Empty.Description>{t('Your local Claude Code, in the browser.')}</Empty.Description>
    {#if pageLabel}
      <p class="flex h-7 max-w-full items-center gap-1.5 rounded-full border bg-card px-3 text-xs text-muted-foreground">
        <Globe class="size-3.5 shrink-0" />
        <span class="min-w-0 truncate" title={tab?.url}>{pageLabel}</span>
      </p>
    {/if}
  </Empty.Header>
  <Item.Group class="w-full gap-2">
    {#each suggestions as { text, icon: Icon } (text)}
      <Item.Root variant="outline" size="sm" class="bg-card text-left transition-colors hover:border-ai/40" onclick={() => onpick(t(text))}>
        {#snippet child({ props })}
          <button {...props} {disabled} class="{props.class} cursor-pointer disabled:opacity-40">
            <Item.Media variant="icon" class="size-7 rounded-md bg-muted text-muted-foreground transition-colors group-hover/item:bg-ai/10 group-hover/item:text-ai"><Icon /></Item.Media>
            <Item.Content><Item.Title class="font-normal">{t(text)}</Item.Title></Item.Content>
            <ArrowRight class="size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover/item:opacity-100" />
          </button>
        {/snippet}
      </Item.Root>
    {/each}
  </Item.Group>
  <div class="flex items-center justify-center gap-4 text-xs text-muted-foreground">
    <span class="flex items-center gap-1.5"><Kbd.Kbd>@</Kbd.Kbd>{t('Reference a tab')}</span>
    <span class="flex items-center gap-1.5"><Kbd.Kbd>/</Kbd.Kbd>{t('Run a command')}</span>
  </div>
</Empty.Root>
