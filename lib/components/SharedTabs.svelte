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
  const shown = $derived(expanded ? tabs : tabs.slice(0, 1));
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
    title={row.error ? t('This page is showing a browser error page. Reload it to read its content.') : row.url}
  >
    {#if row.loading}
      <LoaderCircle class="size-4 shrink-0 animate-spin text-muted-foreground" />
    {:else if row.error}
      <TriangleAlert class="size-4 shrink-0 text-destructive" />
    {:else if row.icon && !broken.includes(row.icon)}
      <img class="size-4 shrink-0 rounded-sm" src={row.icon} alt="" onerror={() => (broken = [...broken, row.icon!])} />
    {:else}
      <Globe class="size-4 shrink-0 text-muted-foreground" />
    {/if}
    <span class="min-w-0 flex-1 truncate">{t('Sharing “{label}”', { label: row.name })}</span>
    {#if i === 0 && tabs.length > 1}
      <button
        type="button"
        class="flex h-5 shrink-0 items-center rounded-full bg-muted px-2 text-xs text-secondary-foreground transition-colors hover:text-foreground"
        aria-expanded={expanded}
        aria-label={expanded ? t('Collapse shared tabs') : t('Show all shared tabs')}
        onclick={() => (expanded = !expanded)}
      >
        {expanded ? t('Collapse') : `+${tabs.length - 1}`}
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
