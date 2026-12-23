<script lang="ts">
  import { onMount } from 'svelte';
  import { t } from '../i18n.svelte';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import { Skeleton } from '@/lib/components/ui/skeleton';
  import type { HostConnection } from '../host.svelte';
  import type { PluginContents } from '../protocol';

  let { host, id }: { host: HostConnection; id: string } = $props();

  let contents = $state<PluginContents | null>(null);
  let error = $state<string | null>(null);

  // Loaded when the row is first expanded, so the list itself stays cheap.
  onMount(() => {
    host.readPlugin(id).then(
      (result) => (contents = result),
      (err) => (error = err instanceof Error ? err.message : String(err)),
    );
  });

  const groups = $derived(
    contents
      ? [
          { label: t('Skills'), items: contents.skills },
          { label: t('Commands'), items: contents.commands },
          { label: t('Agents'), items: contents.agents },
        ].filter((group) => group.items.length > 0)
      : [],
  );
  const empty = $derived(contents !== null && groups.length === 0 && contents.hooks.length === 0 && contents.mcp.length === 0);
</script>

{#if error}
  <p class="text-xs text-destructive" role="alert">{error}</p>
{:else if !contents}
  <div class="flex flex-col gap-2" role="status">
    <span class="sr-only">{t('Loading…')}</span>
    <Skeleton class="skeleton h-3 w-11/12 animate-none" />
    <Skeleton class="skeleton h-3 w-2/3 animate-none" />
  </div>
{:else}
  <div class="flex flex-col gap-3 text-xs">
    {#if contents.hooks.length}
      <div class="flex flex-col gap-1.5 rounded-md border border-destructive/40 bg-destructive/5 p-2" role="alert">
        <p class="flex items-start gap-1.5 font-medium text-destructive">
          <TriangleAlert class="mt-0.5 size-3.5 shrink-0" />
          <span>{t('Hooks run commands on your computer automatically when their event fires. Enable this plugin only if you trust it.')}</span>
        </p>
        <ul class="flex flex-col gap-1.5">
          {#each contents.hooks as hook, index (index)}
            <li class="min-w-0">
              <p class="text-destructive">{hook.event}{hook.matcher ? ` · ${hook.matcher}` : ''}</p>
              <p class="font-code break-all whitespace-pre-wrap text-foreground">{hook.action}</p>
            </li>
          {/each}
        </ul>
      </div>
    {/if}

    {#if contents.mcp.length}
      <div class="flex flex-col gap-1">
        <p class="text-muted-foreground">{t('MCP servers')}</p>
        <ul class="flex flex-col font-code text-foreground">
          {#each contents.mcp as server (server.name)}
            <li class="truncate">{server.name} <span class="text-muted-foreground">· {server.transport}</span></li>
          {/each}
        </ul>
        <p class="text-muted-foreground">{t('This plugin includes MCP servers; enabling it adds them to your session.')}</p>
      </div>
    {/if}

    {#each groups as group (group.label)}
      <div class="flex flex-col gap-1">
        <p class="text-muted-foreground">{group.label} · {group.items.length}</p>
        <ul class="flex flex-col font-code text-foreground">
          {#each group.items as item (item)}
            <li class="truncate">{item}</li>
          {/each}
        </ul>
      </div>
    {/each}

    {#if empty}
      <p class="text-muted-foreground">{t('This plugin has no skills, commands, agents, hooks or MCP servers.')}</p>
    {/if}
  </div>
{/if}
