<script lang="ts" module>
  export type SharedTab = { id: string; name: string; url: string; icon?: string; loading?: boolean; error?: boolean };
</script>

<script lang="ts">
  import { t } from '../i18n.svelte';
  import Globe from '@lucide/svelte/icons/globe';
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import Plus from '@lucide/svelte/icons/plus';
  import X from '@lucide/svelte/icons/x';
  import { Badge } from '@/lib/components/ui/badge';
  import { Button } from '@/lib/components/ui/button';
  import * as DropdownMenu from '@/lib/components/ui/dropdown-menu';

  let {
    tabs,
    canShare,
    onremove,
    onshare,
  }: {
    tabs: SharedTab[];
    canShare: boolean;
    onremove: (id: string) => void;
    onshare: () => void;
  } = $props();

  let expanded = $state(false);
  let broken = $state<string[]>([]);
  $effect(() => {
    if (tabs.length <= 1) expanded = false;
  });
  // Keep error rows visible even while the rest are collapsed.
  const collapsed = $derived(tabs.filter((row, i) => i === 0 || row.error));
  const shown = $derived(expanded ? tabs : collapsed);
  const hiddenCount = $derived(tabs.length - collapsed.length);
</script>

{#if canShare}
  <Button variant="outline" class="h-8 rounded-full border-dashed px-3 text-sm text-muted-foreground" onclick={onshare}>
    <Plus /> {t('Share this page')}
  </Button>
{/if}

{#each shown as row, i (row.id)}
  <Badge
    variant="outline"
    class="h-8 w-full justify-start gap-2 rounded-full bg-background pr-1.5 pl-3 text-sm font-normal {row.error ? 'border-destructive' : ''}"
    title={row.url}
  >
    {#if row.loading}
      <LoaderCircle class="size-4 shrink-0 animate-spin text-muted-foreground" />
      <span class="min-w-0 flex-1 truncate">{t('Sharing “{label}”', { label: row.name })}</span>
    {:else if row.error}
      <DropdownMenu.Root>
        <DropdownMenu.Trigger
          type="button"
          class="-mx-1 flex h-7 min-w-0 flex-1 items-center gap-2 rounded-full px-1 text-left text-sm text-foreground outline-none focus-visible:underline focus-visible:underline-offset-4"
        >
          <TriangleAlert class="size-4 shrink-0 text-destructive" />
          <span class="min-w-0 flex-1 truncate">{t('Sharing “{label}”', { label: row.name })}</span>
        </DropdownMenu.Trigger>
        <DropdownMenu.Content side="top" align="start" sideOffset={6} collisionPadding={8} class="w-64 p-2.5 text-xs leading-relaxed text-muted-foreground">
          {t('This page is showing a browser error page. Reload it to read its content.')}
        </DropdownMenu.Content>
      </DropdownMenu.Root>
    {:else}
      {#if row.icon && !broken.includes(row.icon)}
        <img class="size-4 shrink-0 rounded-sm" src={row.icon} alt="" onerror={() => (broken = [...broken, row.icon!])} />
      {:else}
        <Globe class="size-4 shrink-0 text-muted-foreground" />
      {/if}
      <span class="min-w-0 flex-1 truncate">{t('Sharing “{label}”', { label: row.name })}</span>
    {/if}
    {#if i === 0 && tabs.length > 1 && (expanded || hiddenCount > 0)}
      <button
        type="button"
        class="flex h-5 shrink-0 items-center rounded-full bg-muted px-2 text-xs text-secondary-foreground transition-colors hover:text-foreground"
        aria-expanded={expanded}
        aria-label={expanded ? t('Collapse shared tabs') : t('Show all shared tabs')}
        onclick={() => (expanded = !expanded)}
      >
        {expanded ? t('Collapse') : `+${hiddenCount}`}
      </button>
    {/if}
    <Button
      variant="ghost"
      size="icon-xs"
      class="shrink-0 rounded-full text-muted-foreground"
      aria-label={t('Stop sharing {name}', { name: row.name })}
      title={t('Stop sharing {name}', { name: row.name })}
      onclick={() => onremove(row.id)}
    >
      <X />
    </Button>
  </Badge>
{/each}
