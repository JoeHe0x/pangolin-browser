<script lang="ts">
  import ArrowUpCircle from '@lucide/svelte/icons/circle-arrow-up';
  import Settings from '@lucide/svelte/icons/settings';
  import { onMount } from 'svelte';
  import SyncIcon from './SyncIcon.svelte';
  import * as DropdownMenu from '@/lib/components/ui/dropdown-menu';
  import * as Select from '@/lib/components/ui/select';
  import * as ToggleGroup from '@/lib/components/ui/toggle-group';
  import { getTabCleanup, setTabCleanup, type TabCleanup } from '../agent-tabs';
  import { appearance, setLanguage, setTheme, type Theme } from '../appearance.svelte';
  import type { HostConnection } from '../host.svelte';
  import { language, t, type Language } from '../i18n.svelte';
  import { getUiMode, queryBrowserTabs, setUiMode, type UiMode } from '../ui-mode';
  import { checkForUpdate, pendingUpdate, RELEASE_URL, UPDATE_KEY, type UpdateInfo } from '../update';
  import Hint from './Hint.svelte';

  let { host, open = $bindable(false) }: { host: HostConnection; open?: boolean } = $props();

  const statusDot = { connecting: 'bg-warning', ready: 'bg-success', disconnected: 'bg-destructive' } as const;
  const hint = $derived({
    connecting: t('Connecting to the local host…'),
    ready: t('Connected.'),
    disconnected: t('Not connected. Install the local host, then reload the extension.'),
  });
  const themes: [Theme, string][] = [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']];
  const modes: [UiMode, string][] = [['sidepanel', 'Side panel'], ['floating', 'Floating'], ['window', 'Standalone']];
  let uiMode = $state<UiMode>('sidepanel');
  void getUiMode().then((m) => (uiMode = m));
  // A picked mode opens right away (background.ts opens the floating and standalone windows). The side panel can only
  // open from this click's user gesture, so it is opened here, before the switch closes the window we are in.
  async function pickMode(mode: UiMode) {
    uiMode = mode;
    if (mode === 'sidepanel') {
      const [tab] = await queryBrowserTabs({ active: true });
      if (tab) {
        await chrome.sidePanel.setOptions({ path: 'sidepanel.html', enabled: true });
        await chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
      }
    }
    await setUiMode(mode);
  }
  const cleanups = $derived<{ value: TabCleanup; label: string }[]>([
    { value: 'off', label: t('Never') },
    { value: 'next', label: t('Next turn') },
    { value: '5', label: t('Idle 5 min') },
    { value: '30', label: t('Idle 30 min') },
  ]);
  let cleanup = $state<TabCleanup>('off');
  void getTabCleanup().then((v) => (cleanup = v));
  const languages: [Language, string][] = [['auto', 'Auto'], ['en', 'English'], ['zh', '中文']];

  // The floating window shows the update beside its version number instead.
  const inFloating = window.top !== window;
  let update = $state<string | undefined>();
  onMount(() => {
    void checkForUpdate(); // also in the floating iframe: its content script only reads the result
    if (inFloating) return;
    const read = (info: UpdateInfo | undefined) => (update = pendingUpdate(info));
    void chrome.storage.local.get(UPDATE_KEY).then((r) => read(r[UPDATE_KEY] as UpdateInfo | undefined));
    const onChanged = (c: Record<string, chrome.storage.StorageChange>) => {
      if (UPDATE_KEY in c) read(c[UPDATE_KEY].newValue as UpdateInfo | undefined);
    };
    chrome.storage.onChanged.addListener(onChanged);
    return () => chrome.storage.onChanged.removeListener(onChanged);
  });

  const account = $derived(host.info?.account);
  const version = $derived(host.info?.claudeCodeVersion);
  const source = $derived(host.info?.claudeCodeSource === 'local' ? t('Local') : t('Bundled'));

  function keepSelected(event: MouseEvent | KeyboardEvent, current: string, next: string) {
    if (current !== next) return;
    if (event instanceof KeyboardEvent && event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
  }
</script>

<DropdownMenu.Root bind:open>
  <Hint content={`${t('Host status and settings')}: ${hint[host.status]}`}>
    <DropdownMenu.Trigger
      class="relative flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
      aria-label={`${t('Host status and settings')}: ${hint[host.status]}${update ? `. ${t('Update available')}: v${update}` : ''}`}
    >
      <Settings class="size-4.5" strokeWidth={1.8} />
      {#if update}<span class="absolute right-1 top-1 size-2 rounded-full border border-background bg-primary"></span>{/if}
    </DropdownMenu.Trigger>
  </Hint>
  <DropdownMenu.Content align="start" sideOffset={4} collisionPadding={8} class="w-72 text-xs">
    {#if update}
      <a
        href={RELEASE_URL}
        target="_blank"
        rel="noopener noreferrer"
        class="mx-2 mt-1.5 mb-1 flex items-center gap-2 rounded-lg bg-primary/10 px-2.5 py-2 font-medium text-foreground outline-none hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ArrowUpCircle class="size-4 shrink-0" />
        {t('Update available')}: v{update}
      </a>
    {/if}
    <div class="flex items-start gap-2 px-2 py-1.5">
      {#if host.status === 'connecting'}
        <SyncIcon class="mt-0.5 size-4 shrink-0 text-warning" />
      {:else}
        <span class="mt-1 size-2 shrink-0 rounded-full {statusDot[host.status]}"></span>
      {/if}
      <p class="whitespace-pre-line">{hint[host.status]}</p>
    </div>
    {#if host.status === 'ready'}
      <div class="mx-2 mb-1.5 divide-y divide-border rounded-lg border border-border">
        <div class="flex items-center justify-between gap-3 px-2.5 py-2">
          <span class="text-muted-foreground">{t('Claude Code')}</span>
          <span class="font-code">{version ? `v${version}` : '—'}<span class="text-muted-foreground"> · {source}</span></span>
        </div>
        <div class="flex items-center justify-between gap-3 px-2.5 py-2">
          <span class="text-muted-foreground">{t('Account')}</span>
          <span class="flex items-center gap-1.5">
            <span class="size-1.5 rounded-full {account?.signedIn ? 'bg-success' : 'bg-warning'}"></span>
            {account?.signedIn ? (account.plan ?? t('Signed in')) : t('Not signed in')}
          </span>
        </div>
        <div class="flex items-center justify-between gap-3 px-2.5 py-2">
          <span class="text-muted-foreground">{t('Models')}</span>
          <span>{host.modelsError ? t('Failed to load') : t('{n} available', { n: host.models.length })}</span>
        </div>
      </div>
    {/if}
    <DropdownMenu.Separator />
    <div class="flex items-center justify-between gap-3 px-2 py-1.5">
      <span class="text-muted-foreground">{t('Theme')}</span>
      <ToggleGroup.Root
        type="single"
        value={appearance.theme}
        onValueChange={(value) => {
          if (value) setTheme(value as Theme);
        }}
        class="gap-0.5 rounded-lg bg-muted p-0.5"
        aria-label={t('Theme')}
      >
        {#each themes as [value, label] (value)}
          <ToggleGroup.Item
            value={value}
            size="sm"
            onclick={(event) => keepSelected(event, appearance.theme, value)}
            onkeydown={(event) => keepSelected(event, appearance.theme, value)}
            class="h-6 min-w-0 rounded-md px-2 text-xs data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-sm"
          >
            {t(label)}
          </ToggleGroup.Item>
        {/each}
      </ToggleGroup.Root>
    </div>
    <div class="flex items-center justify-between gap-3 px-2 py-1.5">
      <span class="text-muted-foreground">{t('Window')}</span>
      <ToggleGroup.Root
        type="single"
        value={uiMode}
        onValueChange={(value) => {
          if (value) void pickMode(value as UiMode);
        }}
        class="gap-0.5 rounded-lg bg-muted p-0.5"
        aria-label={t('Window')}
      >
        {#each modes as [value, label] (value)}
          <ToggleGroup.Item
            value={value}
            size="sm"
            onclick={(event) => keepSelected(event, uiMode, value)}
            onkeydown={(event) => keepSelected(event, uiMode, value)}
            class="h-6 min-w-0 rounded-md px-2 text-xs data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-sm"
          >
            {t(label)}
          </ToggleGroup.Item>
        {/each}
      </ToggleGroup.Root>
    </div>
    <div class="flex items-center justify-between gap-3 px-2 py-1.5">
      <span class="text-muted-foreground">{t('Auto-close tabs')}</span>
      <Select.Root
        type="single"
        value={cleanup}
        items={cleanups}
        onValueChange={(value) => {
          cleanup = value as TabCleanup;
          void setTabCleanup(cleanup);
        }}
      >
        <Select.Trigger size="sm" class="w-36 text-xs" aria-label={t('Auto-close tabs')}>
          <Select.Value />
        </Select.Trigger>
        <Select.Content>
          {#each cleanups as item (item.value)}
            <Select.Item value={item.value} label={item.label}>{item.label}</Select.Item>
          {/each}
        </Select.Content>
      </Select.Root>
    </div>
    <div class="flex items-center justify-between gap-3 px-2 py-1.5">
      <span class="text-muted-foreground">{t('Language')}</span>
      <ToggleGroup.Root
        type="single"
        value={language.value}
        onValueChange={(value) => {
          if (value) setLanguage(value as Language);
        }}
        class="gap-0.5 rounded-lg bg-muted p-0.5"
        aria-label={t('Language')}
      >
        {#each languages as [value, label] (value)}
          <ToggleGroup.Item
            value={value}
            size="sm"
            onclick={(event) => keepSelected(event, language.value, value)}
            onkeydown={(event) => keepSelected(event, language.value, value)}
            class="h-6 min-w-0 rounded-md px-2 text-xs data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-sm"
          >
            {value === 'auto' ? t(label) : label}
          </ToggleGroup.Item>
        {/each}
      </ToggleGroup.Root>
    </div>
  </DropdownMenu.Content>
</DropdownMenu.Root>
