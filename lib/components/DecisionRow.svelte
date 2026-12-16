<script lang="ts">
  import ShieldCheck from '@lucide/svelte/icons/shield-check';
  import ShieldX from '@lucide/svelte/icons/shield-x';
  import { t } from '../i18n.svelte';
  import type { DecisionItem } from '../host.svelte';

  let { item }: { item: DecisionItem } = $props();
  const tool = $derived(/^mcp__.+?__(.+)$/.exec(item.tool)?.[1] ?? item.tool);
</script>

<div class="flex w-fit items-center gap-2 py-1 text-xs text-muted-foreground">
  {#if item.allow}<ShieldCheck class="size-3.5 shrink-0" />{:else}<ShieldX class="size-3.5 shrink-0 text-destructive" />{/if}
  <span>{item.allow ? (item.forChat ? t('Allowed for this chat') : t('Allowed')) : t('Denied')}</span>
  <span class="min-w-0 truncate font-code text-foreground">{tool}</span>
</div>
