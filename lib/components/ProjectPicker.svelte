<script lang="ts">
  import { t } from '../i18n.svelte';
  import Check from '@lucide/svelte/icons/check';
  import Folder from '@lucide/svelte/icons/folder';
  import FolderOpen from '@lucide/svelte/icons/folder-open';
  import House from '@lucide/svelte/icons/house';
  import { Button } from '@/lib/components/ui/button';
  import * as DropdownMenu from '@/lib/components/ui/dropdown-menu';
  import { folderName as nameOf } from '../project';

  let {
    project,
    recent,
    onchoose,
    onpick,
  }: {
    project: string | null;
    recent: string[];
    onchoose: (cwd: string | null) => void;
    onpick: () => Promise<string | null>;
  } = $props();

  let open = $state(false);
  let error = $state<string | null>(null);
  let picking = $state(false);

  async function choose() {
    error = null;
    picking = true;
    try {
      const path = await onpick();
      if (path) {
        onchoose(path);
        open = false; // the item keeps the menu open while the dialog is up; close it once a folder is chosen
      }
    } catch (err) {
      error = err instanceof Error ? err.message : String(err);
    } finally {
      picking = false;
    }
  }
</script>

<DropdownMenu.Root bind:open onOpenChange={(isOpen) => isOpen && (error = null)}>
  <DropdownMenu.Trigger>
    {#snippet child({ props })}
      <Button {...props} variant="ghost" size="sm" class="mr-auto max-w-48 min-w-0 gap-1.5 px-2 text-muted-foreground" title={project ?? t('Home folder')} aria-label={t('Project folder')}>
        {#if project}<Folder />{:else}<House />{/if}
        <span class="truncate">{project ? nameOf(project) : t('Home')}</span>
      </Button>
    {/snippet}
  </DropdownMenu.Trigger>
  <DropdownMenu.Content align="start" sideOffset={4} collisionPadding={8} class="max-h-80 w-72 text-xs">
    <DropdownMenu.Item class="gap-2 py-1.5" onSelect={() => onchoose(null)}>
      <House class="size-3.5 shrink-0" />
      <span class="min-w-0 flex-1 truncate">{t('Home folder')}</span>
      {#if !project}<Check class="size-3.5 shrink-0" />{/if}
    </DropdownMenu.Item>
    {#each recent as path (path)}
      <DropdownMenu.Item class="gap-2 py-1.5" onSelect={() => onchoose(path)}>
        <Folder class="size-3.5 shrink-0" />
        <span class="min-w-0 flex-1">
          <span class="block truncate">{nameOf(path)}</span>
          <span class="block truncate text-muted-foreground">{path}</span>
        </span>
        {#if path === project}<Check class="size-3.5 shrink-0" />{/if}
      </DropdownMenu.Item>
    {/each}
    <DropdownMenu.Separator />
    <DropdownMenu.Item class="gap-2 py-1.5" closeOnSelect={false} disabled={picking} onSelect={choose}>
      <FolderOpen class="size-3.5 shrink-0" />
      {picking ? t('Waiting for the folder dialog…') : t('Choose folder…')}
    </DropdownMenu.Item>
    {#if error}<p class="px-2 py-1 text-destructive" role="alert">{error}</p>{/if}
    <p class="px-2 py-1.5 leading-relaxed text-muted-foreground">
      {t('Starts a new chat in that folder. Claude Code loads the folder’s own MCP servers, skills and hooks, so only choose folders you trust.')}
    </p>
  </DropdownMenu.Content>
</DropdownMenu.Root>
