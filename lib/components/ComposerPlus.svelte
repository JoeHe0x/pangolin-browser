<script lang="ts">
  import { t } from '../i18n.svelte';
  import Box from '@lucide/svelte/icons/box';
  import Check from '@lucide/svelte/icons/check';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import Globe from '@lucide/svelte/icons/globe';
  import Plus from '@lucide/svelte/icons/plus';
  import SquarePen from '@lucide/svelte/icons/square-pen';
  import { buttonVariants } from '@/lib/components/ui/button/button.svelte';
  import * as DropdownMenu from '@/lib/components/ui/dropdown-menu';
  import { cn } from '@/lib/utils.js';
  import type { Attachment } from '../attachments';
  import { isReadableUrl } from '../page-tools';
  import { queryBrowserTabs } from '../ui-mode';
  import { commandKind, type CommandInfo, type CommandKind } from '../protocol';
  import Hint from './Hint.svelte';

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
  let showAllSkills = $state(false);
  let brokenIcons = $state(new Set<string>());
  let request = 0;

  $effect(() => {
    if (!open) return;
    const id = ++request;
    showAllTabs = false;
    showAllSkills = false;
    void queryBrowserTabs()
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
  const visibleSkills = $derived(showAllSkills ? commands : commands.slice(0, 3));
  const KIND_LABEL: Record<CommandKind, string> = {
    skill: 'Skill',
    mcp: 'MCP',
    plugin: 'Plugin',
    builtin: 'Built-in',
  };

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

  function kindLabel(command: CommandInfo) {
    return t(KIND_LABEL[commandKind(command)]);
  }
</script>

<DropdownMenu.Root bind:open>
  <Hint content={t('More')}>
    <DropdownMenu.Trigger
      class={cn(buttonVariants({ variant: 'secondary', size: 'icon' }), 'rounded-full text-muted-foreground', open && 'text-foreground')}
      aria-label={t('More')}
    >
      <Plus class="size-4.5 transition-transform {open ? 'rotate-45' : ''}" strokeWidth={2.4} />
    </DropdownMenu.Trigger>
  </Hint>
  <DropdownMenu.Content side="top" align="start" sideOffset={8} collisionPadding={8} class="concertina w-80">
    <DropdownMenu.Group>
      <DropdownMenu.GroupHeading>{t('Tabs')}</DropdownMenu.GroupHeading>
      {#each visibleTabs as item (item.id)}
        <DropdownMenu.Item class="gap-2 py-1.5" closeOnSelect={false} onSelect={() => toggleTab(item)}>
          {#if icon(item)}
            <img class="size-4 shrink-0 rounded-sm" src={icon(item)} alt="" onerror={() => markBroken(icon(item)!)} />
          {:else}
            <Globe class="text-muted-foreground" />
          {/if}
          <Hint content={item.url} class="min-w-0 flex-1">
            <span class="min-w-0 flex-1 truncate">{label(item)}</span>
          </Hint>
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
    </DropdownMenu.Group>
    {#if commands.length > 0}
      <DropdownMenu.Separator />
      <DropdownMenu.Group>
        <DropdownMenu.GroupHeading>{t('Skills')}</DropdownMenu.GroupHeading>
        {#each visibleSkills as command (command.name)}
          <DropdownMenu.Item
            class="min-h-12 items-start gap-2.5 px-2 py-2"
            onSelect={() => oncommand(command.name)}
          >
            <Box class="mt-0.5 size-4 shrink-0 text-muted-foreground" strokeWidth={1.8} />
            <span class="min-w-0 flex-1">
              <span class="flex min-w-0 items-center gap-2">
                <span class="truncate font-code text-sm font-medium">/{command.name}</span>
                <span class="ml-auto shrink-0 text-xs text-muted-foreground">{kindLabel(command)}</span>
              </span>
              <span class="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                {command.description || t('No description')}
              </span>
            </span>
          </DropdownMenu.Item>
        {/each}
        {#if commands.length > 3}
          <DropdownMenu.Item
            class="gap-2 py-1.5"
            closeOnSelect={false}
            onSelect={() => (showAllSkills = !showAllSkills)}
          >
            <Ellipsis class="text-muted-foreground" />
            <span class="min-w-0 flex-1 truncate">{showAllSkills ? t('Fewer skills') : t('More skills')}</span>
            <ChevronRight class="text-muted-foreground transition-transform {showAllSkills ? 'rotate-90' : ''}" />
          </DropdownMenu.Item>
        {/if}
      </DropdownMenu.Group>
    {/if}
    <DropdownMenu.Separator />
    <DropdownMenu.Item class="gap-2 py-1.5" onSelect={() => onnew()}>
      <SquarePen class="text-muted-foreground" />
      {t('New chat')}
    </DropdownMenu.Item>
  </DropdownMenu.Content>
</DropdownMenu.Root>
