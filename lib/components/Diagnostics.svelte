<script lang="ts">
  import Settings from '@lucide/svelte/icons/settings';
  import SyncIcon from './SyncIcon.svelte';
  import * as DropdownMenu from '@/lib/components/ui/dropdown-menu';
  import * as ToggleGroup from '@/lib/components/ui/toggle-group';
  import { appearance, setLanguage, setTheme, type Theme } from '../appearance.svelte';
  import type { HostConnection } from '../host.svelte';
  import { language, t, type Language } from '../i18n.svelte';
  import { getUiMode, queryBrowserTabs, setUiMode, TOGGLE_FLOATING, type UiMode } from '../ui-mode';
  import Hint from './Hint.svelte';

  let { host }: { host: HostConnection } = $props();

  const statusDot = { connecting: 'bg-warning', ready: 'bg-success', disconnected: 'bg-destructive' } as const;
  const hint = $derived({
    connecting: t('Connecting to the local host…'),
    ready: t('Connected.'),
    disconnected: t('Not connected. Install the local host, then reload the extension.'),
  });
  const themes: [Theme, string][] = [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']];
  const modes: [UiMode, string][] = [['sidepanel', 'Side panel'], ['floating', 'Floating'], ['window', 'Standalone']];
  // The standalone window also stands in for the floating one on pages that can't show it (new tab, chrome://, the
  // Web Store): it shows what it is, not the floating mode behind it.
  const standalone = window.top === window && location.hash === '#window';
  let uiMode = $state<UiMode>('sidepanel');
  void getUiMode().then((m) => (uiMode = standalone ? 'window' : m));
  // A picked mode opens right away (background.ts opens the floating and standalone windows). The side panel can only
  // open from this click's user gesture, so it is opened here, before the switch closes the window we are in.
  async function pickMode(mode: UiMode) {
    uiMode = mode;
    if (standalone && mode === (await getUiMode())) {
      // Floating picked in the window standing in for it: nothing to switch, so hand over to the page in front.
      const [tab] = await queryBrowserTabs({ active: true });
      if (tab?.id !== undefined) await chrome.tabs.sendMessage(tab.id, { type: TOGGLE_FLOATING, open: true }, { frameId: 0 }).catch(() => {});
      window.close();
      return;
    }
    if (mode === 'sidepanel') {
      const [tab] = await queryBrowserTabs({ active: true });
      if (tab) {
        await chrome.sidePanel.setOptions({ path: 'sidepanel.html', enabled: true });
        await chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
      }
    }
    await setUiMode(mode);
  }
  const languages: [Language, string][] = [['auto', 'Auto'], ['en', 'English'], ['zh', '中文']];

  const account = $derived(host.info?.account);
  const version = $derived(host.info?.claudeCodeVersion);
  const source = $derived(host.info?.claudeCodeSource === 'local' ? t('Local') : t('Bundled'));

  function keepSelected(event: MouseEvent | KeyboardEvent, current: string, next: string) {
    if (current !== next) return;
    if (event instanceof KeyboardEvent && event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
  }
</script>

<DropdownMenu.Root>
  <Hint content={`${t('Host status and settings')}: ${hint[host.status]}`}>
    <DropdownMenu.Trigger
      class="relative flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
      aria-label={`${t('Host status and settings')}: ${hint[host.status]}`}
    >
      <Settings class="size-4.5" strokeWidth={1.8} />
    </DropdownMenu.Trigger>
  </Hint>
  <DropdownMenu.Content align="start" sideOffset={4} collisionPadding={8} class="w-72 text-xs">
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
