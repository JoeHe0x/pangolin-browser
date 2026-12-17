<script lang="ts">
  import { t } from '../i18n.svelte';
  import Check from '@lucide/svelte/icons/check';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import Globe from '@lucide/svelte/icons/globe';
  import Plus from '@lucide/svelte/icons/plus';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import SquarePen from '@lucide/svelte/icons/square-pen';
  import { buttonVariants } from '@/lib/components/ui/button/button.svelte';
  import * as DropdownMenu from '@/lib/components/ui/dropdown-menu';
  import { cn } from '@/lib/utils.js';
  import type { Attachment } from '../attachments';
  import { isReadableUrl } from '../page-tools';
  import type { CommandInfo } from '../protocol';

  type WindowTab = { id: number; title: string; url: string; favIconUrl?: string; active: boolean };

  let {
    sharing,
    commands,
    attachments,
    onshare,
    onstopsharing,
    onattach,
    ondetach,
    oncommand,
    onnew,
  }: {
    sharing: boolean;
    commands: CommandInfo[];
    attachments: Attachment[];
    onshare: () => void;
    onstopsharing: () => void;
    onattach: (tab: { id: number; title: string; url: string; favIconUrl?: string }) => void;
    ondetach: (id: string) => void;
    oncommand: (name: string) => void;
    onnew: () => void;
  } = $props();

  let open = $state(false);
  let tabs = $state<WindowTab[]>([]);
  let showAllTabs = $state(false);
  let showAllCommands = $state(false);
  let brokenIcons = $state(new Set<string>());
  let request = 0;

  $effect(() => {
    if (!open) return;
    const id = ++request;
    showAllTabs = false;
    showAllCommands = false;
    void chrome.tabs
      .query({ currentWindow: true })
      .then((all) => {
        if (id !== request) return;
        tabs = all
          .flatMap((item) =>
            item.id !== undefined && isReadableUrl(item.url)
              ? [{ id: item.id, title: item.title ?? '', url: item.url!, favIconUrl: item.favIconUrl, active: item.active === true }]
              : [],
          )
          .sort((a, b) => Number(b.active) - Number(a.active));
      })
      .catch(() => {
        if (id === request) tabs = [];
      });
  });

  const visibleTabs = $derived(showAllTabs ? tabs : tabs.slice(0, 3));
  const visibleCommands = $derived(showAllCommands ? commands : commands.slice(0, 3));

  function label(item: WindowTab) {
    if (item.title) return item.title;
    try {
      const url = new URL(item.url);
      return url.host + (url.pathname === '/' ? '' : url.pathname);
    } catch {
      return item.url;
    }
  }

  function icon(item: WindowTab) {
    return item.favIconUrl && !brokenIcons.has(item.favIconUrl) ? item.favIconUrl : null;
  }

  function markBroken(src: string) {
    brokenIcons = new Set([...brokenIcons, src]);
  }

  function checked(item: WindowTab) {
    if (item.active) return sharing;
    return attachments.some((a) => a.kind === 'tab' && a.url === item.url);
  }

  function toggleTab(item: WindowTab) {
    if (item.active) {
      if (sharing) onstopsharing();
      else onshare();
      return;
    }
    const attached = attachments.find((a) => a.kind === 'tab' && a.url === item.url);
    if (attached) ondetach(attached.id);
    else onattach(item);
  }
</script>

<DropdownMenu.Root bind:open>
  <DropdownMenu.Trigger
    class={cn(buttonVariants({ variant: 'secondary', size: 'icon' }), 'rounded-full text-muted-foreground', open && 'text-foreground')}
    aria-label={t('More')}
    title={t('More')}
  >
    <Plus class="size-4.5 transition-transform {open ? 'rotate-45' : ''}" strokeWidth={2.4} />
  </DropdownMenu.Trigger>
  <DropdownMenu.Content side="top" align="start" sideOffset={8} collisionPadding={8} class="concertina w-72">
    {#each visibleTabs as item (item.id)}
      <DropdownMenu.Item class="gap-2 py-1.5" closeOnSelect={false} onSelect={() => toggleTab(item)} title={item.url}>
        {#if icon(item)}
          <img class="size-4 shrink-0 rounded-sm" src={icon(item)} alt="" onerror={() => markBroken(icon(item)!)} />
        {:else}
          <Globe class="text-muted-foreground" />
        {/if}
        <span class="min-w-0 flex-1 truncate">{label(item)}</span>
        {#if item.active}<span class="shrink-0 text-xs text-muted-foreground">{t('Current tab')}</span>{/if}
        {#if checked(item)}<Check class="text-muted-foreground" />{/if}
      </DropdownMenu.Item>
    {/each}
    {#if tabs.length > 3}
      <DropdownMenu.Item class="gap-2 py-1.5" closeOnSelect={false} onSelect={() => (showAllTabs = !showAllTabs)}>
        <Ellipsis class="text-muted-foreground" />
        <span class="min-w-0 flex-1 truncate">{showAllTabs ? t('Fewer tabs') : t('More tabs')}</span>
        <ChevronRight class="text-muted-foreground transition-transform {showAllTabs ? 'rotate-90' : ''}" />
      </DropdownMenu.Item>
    {/if}
    {#if commands.length > 0}
      <DropdownMenu.Separator />
      {#each visibleCommands as command (command.name)}
        <DropdownMenu.Item class="gap-2 py-1.5" onSelect={() => oncommand(command.name)} title={command.description}>
          <Sparkles class="text-muted-foreground" />
          <span class="min-w-0 flex-1 truncate">/{command.name}</span>
          {#if command.argumentHint}<span class="max-w-24 shrink-0 truncate text-xs text-muted-foreground">{command.argumentHint}</span>{/if}
        </DropdownMenu.Item>
      {/each}
      {#if commands.length > 3}
        <DropdownMenu.Item class="gap-2 py-1.5" closeOnSelect={false} onSelect={() => (showAllCommands = !showAllCommands)}>
          <Ellipsis class="text-muted-foreground" />
          <span class="min-w-0 flex-1 truncate">{showAllCommands ? t('Fewer commands') : t('More commands')}</span>
          <ChevronRight class="text-muted-foreground transition-transform {showAllCommands ? 'rotate-90' : ''}" />
        </DropdownMenu.Item>
      {/if}
    {/if}
    <DropdownMenu.Separator />
    <DropdownMenu.Item class="gap-2 py-1.5" onSelect={() => onnew()}>
      <SquarePen class="text-muted-foreground" />
      {t('New chat')}
    </DropdownMenu.Item>
  </DropdownMenu.Content>
</DropdownMenu.Root>
