<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import Copy from '@lucide/svelte/icons/copy';
  import Settings from '@lucide/svelte/icons/settings';
  import Odometer from './Odometer.svelte';
  import SyncIcon from './SyncIcon.svelte';
  import * as DropdownMenu from '@/lib/components/ui/dropdown-menu';
  import { appearance, setLanguage, setTheme, type Theme } from '../appearance.svelte';
  import type { HostConnection } from '../host.svelte';
  import { language, t, type Language } from '../i18n.svelte';
  import { getUiMode, setUiMode, type UiMode } from '../ui-mode';

  let { host }: { host: HostConnection } = $props();
  const embedded = window.top !== window;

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

  /** `Key: value` lines of the diagnostics text, as rows; the copy button still copies the plain text. */
  const rows = $derived(
    host
      .diagnostics()
      .split('\n')
      .map((line) => {
        const at = line.indexOf(': ');
        const key = at < 0 ? '' : line.slice(0, at);
        const value = at < 0 ? line : line.slice(at + 2);
        return { key, value, parts: value.split(/(\d+)/) };
      }),
  );

  let copied = $state(false);
  async function copy() {
    await navigator.clipboard.writeText(host.diagnostics());
    copied = true;
    setTimeout(() => (copied = false), 1500);
  }
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger
    class="relative flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
    aria-label={`${t('Host status and settings')}: ${hint[host.status]}`}
    title={`${t('Host status and settings')}: ${hint[host.status]}`}
  >
    <Settings class="size-4.5" strokeWidth={1.8} />
    {#if !embedded}
      <span class="absolute right-1.5 bottom-1.5 size-2 rounded-full ring-2 ring-background {statusDot[host.status]}" aria-hidden="true"></span>
    {/if}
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
    <dl class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 px-2 pb-1.5">
      {#each rows as row, i (i)}
        {#if row.key}
          <dt class="text-muted-foreground">{row.key}</dt>
          <dd class="min-w-0 break-words text-right font-code">
            {#each row.parts as part}{#if /^\d+$/.test(part)}<Odometer value={part} />{:else}{part}{/if}{/each}
          </dd>
        {:else}
          <dd class="col-span-2 break-words font-code">
            {#each row.parts as part}{#if /^\d+$/.test(part)}<Odometer value={part} />{:else}{part}{/if}{/each}
          </dd>
        {/if}
      {/each}
    </dl>
    <DropdownMenu.Item class="gap-2" closeOnSelect={false} onSelect={copy}>
      <span class="sr-only">{copied ? t('Copied') : t('Copy diagnostics')}</span>
      <span class="roll-swap" data-done={copied || undefined} aria-hidden="true"><Copy /><Check /></span>
      <span class="roll-swap" data-done={copied || undefined} aria-hidden="true">
        <span>{t('Copy diagnostics')}</span><span>{t('Copied')}</span>
      </span>
    </DropdownMenu.Item>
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
