<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import Copy from '@lucide/svelte/icons/copy';
  import Settings from '@lucide/svelte/icons/settings';
  import * as DropdownMenu from '@/lib/components/ui/dropdown-menu';
  import { appearance, setLanguage, setTheme, type Theme } from '../appearance.svelte';
  import type { HostConnection } from '../host.svelte';
  import { language, t, type Language } from '../i18n.svelte';

  let { host }: { host: HostConnection } = $props();

  const statusDot = { connecting: 'bg-warning', ready: 'bg-success', disconnected: 'bg-destructive' } as const;
  const hint = $derived({
    connecting: t('Connecting to the local host…'),
    ready: t('Connected.'),
    disconnected: t('Not connected. Run `npm run host:install`, then reload the extension.'),
  });
  const themes: [Theme, string][] = [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']];
  const languages: [Language, string][] = [['auto', 'Auto'], ['en', 'English'], ['zh', '中文']];

  let copied = $state(false);
  async function copy() {
    await navigator.clipboard.writeText(host.diagnostics());
    copied = true;
    setTimeout(() => (copied = false), 1500);
  }
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger class="relative flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground" aria-label={t('Host status and settings')} title={t('Host status and settings')}>
    <Settings class="size-4.5" strokeWidth={1.8} />
    <span class="absolute top-1.5 right-1.5 size-2 rounded-full ring-2 ring-background {statusDot[host.status]}"></span>
  </DropdownMenu.Trigger>
  <DropdownMenu.Content align="start" sideOffset={4} collisionPadding={8} class="w-72 text-xs">
    <p class="px-2 py-1.5 whitespace-pre-line text-muted-foreground">{hint[host.status]}</p>
    <pre class="px-2 pb-1.5 font-code leading-relaxed whitespace-pre-wrap">{host.diagnostics()}</pre>
    <DropdownMenu.Item class="gap-2" closeOnSelect={false} onSelect={copy}>
      {#if copied}<Check />{:else}<Copy />{/if} {t('Copy diagnostics')}
    </DropdownMenu.Item>
    <DropdownMenu.Separator />
    <DropdownMenu.Label>{t('Theme')}</DropdownMenu.Label>
    <DropdownMenu.RadioGroup value={appearance.theme} onValueChange={(v) => setTheme(v as Theme)}>
      {#each themes as [value, label] (value)}
        <DropdownMenu.RadioItem {value}>{t(label)}</DropdownMenu.RadioItem>
      {/each}
    </DropdownMenu.RadioGroup>
    <DropdownMenu.Separator />
    <DropdownMenu.Label>{t('Language')}</DropdownMenu.Label>
    <DropdownMenu.RadioGroup value={language.value} onValueChange={(v) => setLanguage(v as Language)}>
      {#each languages as [value, label] (value)}
        <DropdownMenu.RadioItem {value}>{value === 'auto' ? t(label) : label}</DropdownMenu.RadioItem>
      {/each}
    </DropdownMenu.RadioGroup>
  </DropdownMenu.Content>
</DropdownMenu.Root>
