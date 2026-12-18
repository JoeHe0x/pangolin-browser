<script lang="ts">
  import Settings from '@lucide/svelte/icons/settings';
  import SyncIcon from './SyncIcon.svelte';
  import * as DropdownMenu from '@/lib/components/ui/dropdown-menu';
  import { appearance, setLanguage, setTheme, type Theme } from '../appearance.svelte';
  import type { HostConnection } from '../host.svelte';
  import { language, t, type Language } from '../i18n.svelte';
  import { getUiMode, setUiMode, type UiMode } from '../ui-mode';

  let { host }: { host: HostConnection } = $props();

  const statusDot = { connecting: 'bg-warning', ready: 'bg-success', disconnected: 'bg-destructive' } as const;
  const hint = $derived({
    connecting: t('Connecting to the local host…'),
    ready: t('Connected.'),
    disconnected: t('Not connected. Install the local host, then reload the extension.'),
  });
  const themes: [Theme, string][] = [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']];
  const modes: [UiMode, string][] = [['sidepanel', 'Side panel'], ['floating', 'Floating']];
  let uiMode = $state<UiMode>('sidepanel');
  void getUiMode().then((m) => (uiMode = m));
  const languages: [Language, string][] = [['auto', 'Auto'], ['en', 'English'], ['zh', '中文']];

  const account = $derived(host.info?.account);
  const version = $derived(host.info?.claudeCodeVersion);
  const source = $derived(host.info?.claudeCodeSource === 'local' ? t('Local') : t('Bundled'));
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger
    class="relative flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
    aria-label={`${t('Host status and settings')}: ${hint[host.status]}`}
    title={`${t('Host status and settings')}: ${hint[host.status]}`}
  >
    <Settings class="size-4.5" strokeWidth={1.8} />
  </DropdownMenu.Trigger>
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
      <div class="flex gap-0.5 rounded-lg bg-muted p-0.5" role="group" aria-label={t('Theme')}>
        {#each themes as [value, label] (value)}
          <button
            type="button"
            aria-pressed={appearance.theme === value}
            class="rounded-md px-2 py-1 transition-colors {appearance.theme === value ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}"
            onclick={() => setTheme(value)}
          >{t(label)}</button>
        {/each}
      </div>
    </div>
    <div class="flex items-center justify-between gap-3 px-2 py-1.5">
      <span class="text-muted-foreground">{t('Window')}</span>
      <div class="flex gap-0.5 rounded-lg bg-muted p-0.5" role="group" aria-label={t('Window')}>
        {#each modes as [value, label] (value)}
          <button
            type="button"
            aria-pressed={uiMode === value}
            class="rounded-md px-2 py-1 transition-colors {uiMode === value ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}"
            onclick={() => { uiMode = value; void setUiMode(value); }}
          >{t(label)}</button>
        {/each}
      </div>
    </div>
    <div class="flex items-center justify-between gap-3 px-2 py-1.5">
      <span class="text-muted-foreground">{t('Language')}</span>
      <div class="flex gap-0.5 rounded-lg bg-muted p-0.5" role="group" aria-label={t('Language')}>
        {#each languages as [value, label] (value)}
          <button
            type="button"
            aria-pressed={language.value === value}
            class="rounded-md px-2 py-1 transition-colors {language.value === value ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}"
            onclick={() => setLanguage(value)}
          >{value === 'auto' ? t(label) : label}</button>
        {/each}
      </div>
    </div>
  </DropdownMenu.Content>
</DropdownMenu.Root>
