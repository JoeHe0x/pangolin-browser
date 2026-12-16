<script lang="ts">
  import { t } from '../i18n.svelte';
  import Globe from '@lucide/svelte/icons/globe';
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import Plus from '@lucide/svelte/icons/plus';
  import X from '@lucide/svelte/icons/x';
  import { Badge } from '@/lib/components/ui/badge';
  import { Button } from '@/lib/components/ui/button';
  import type { PageTab } from '../host.svelte';
  import { isReadableUrl } from '../page-tools';

  let {
    tab,
    sharing,
    onstop,
    onshare,
  }: { tab: PageTab; sharing: boolean; onstop: () => void; onshare: () => void } = $props();

  const readable = $derived(isReadableUrl(tab.url));
  const label = $derived.by(() => {
    try {
      const u = new URL(tab.url);
      return u.host + (u.pathname === '/' ? '' : u.pathname);
    } catch {
      return tab.url;
    }
  });
  let brokenIcon = $state<string | null>(null);
  const icon = $derived(tab.favIconUrl && tab.favIconUrl !== brokenIcon ? tab.favIconUrl : null);
</script>

{#if readable && sharing}
  <Badge variant="outline" class="h-8 w-full justify-start gap-2 rounded-full bg-background pr-1.5 pl-3 text-sm font-normal" title={tab.url}>
    {#if tab.loading}
      <LoaderCircle class="size-4 shrink-0 animate-spin text-muted-foreground" />
    {:else if icon}
      <img class="size-4 shrink-0 rounded-sm" src={icon} alt="" onerror={() => (brokenIcon = icon)} />
    {:else}
      <Globe class="size-4 shrink-0 text-muted-foreground" />
    {/if}
    <span class="min-w-0 flex-1 truncate">{t('Sharing “{label}”', { label })}</span>
    <Button
      variant="ghost"
      size="icon-xs"
      class="shrink-0 rounded-full text-muted-foreground"
      aria-label={t('Stop sharing this page')}
      title={t('Stop sharing this page')}
      onclick={onstop}
    >
      <X />
    </Button>
  </Badge>
{:else if readable}
  <Button variant="outline" class="h-8 rounded-full border-dashed px-3 text-sm text-muted-foreground" onclick={onshare}>
    <Plus /> {t('Share this page')}
  </Button>
{/if}
