<script lang="ts">
  import { t } from '../i18n.svelte';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Plus from '@lucide/svelte/icons/plus';
  import RefreshCw from '@lucide/svelte/icons/refresh-cw';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import { Badge } from '@/lib/components/ui/badge';
  import { Button } from '@/lib/components/ui/button';
  import * as Dialog from '@/lib/components/ui/dialog';
  import { Spinner } from '@/lib/components/ui/spinner';
  import { Switch } from '@/lib/components/ui/switch';
  import type { HostConnection } from '../host.svelte';
  import type { ConfigChange, ConfigPreview, ConfigScope, ConfigSnapshot, McpServerEntry } from '../protocol';
  import McpServerForm from './McpServerForm.svelte';
  import SkillAddForm from './SkillAddForm.svelte';

  let { host, onclose }: { host: HostConnection; onclose: () => void } = $props();

  let tab = $state<'mcp' | 'skills'>('mcp');
  let snapshot = $state<ConfigSnapshot | null>(null);
  let loading = $state(false);
  let loaded = $state(false);
  let busy = $state(false);
  let error = $state<string | null>(null);

  let serverFormOpen = $state(false);
  let editing = $state<McpServerEntry | null>(null);
  let skillFormOpen = $state(false);
  let formError = $state<string | null>(null);

  let pending = $state<{ change: ConfigChange; preview: ConfigPreview } | null>(null);
  let previewOpen = $state(false);
  let previewError = $state<string | null>(null);
  let toggleReset = $state(0);

  function messageOf(err: unknown) {
    return err instanceof Error ? err.message : String(err);
  }

  async function load() {
    loading = true;
    error = null;
    try {
      snapshot = await host.readConfig();
    } catch (err) {
      error = messageOf(err);
    } finally {
      loading = false;
      loaded = true; // one attempt per visit; the error view offers a retry
    }
  }

  $effect(() => {
    if (host.status === 'ready' && !loaded && !loading) void load();
  });

  $effect(() => {
    if (!serverFormOpen && !skillFormOpen && !busy) {
      editing = null;
      formError = null;
    }
  });

  async function propose(change: ConfigChange, fromForm = false) {
    formError = null;
    previewError = null;
    if (!fromForm) error = null;
    busy = true;
    try {
      const preview = await host.previewConfig(change);
      pending = { change, preview };
      previewOpen = true;
    } catch (err) {
      const message = messageOf(err);
      if (fromForm) formError = message;
      else {
        error = message;
        toggleReset += 1;
      }
    } finally {
      busy = false;
    }
  }

  function cancelPreview() {
    previewOpen = false;
    pending = null;
    previewError = null;
    toggleReset += 1;
  }

  async function applyPending() {
    if (!pending) return;
    busy = true;
    previewError = null;
    try {
      snapshot = await host.applyConfig(pending.change, pending.preview.token);
      pending = null;
      previewOpen = false;
      serverFormOpen = false;
      skillFormOpen = false;
      editing = null;
      formError = null;
      error = null;
      loaded = true;
    } catch (err) {
      previewError = messageOf(err);
      toggleReset += 1;
    } finally {
      busy = false;
    }
  }

  function addServer() {
    editing = null;
    formError = null;
    serverFormOpen = true;
  }

  function editServer(server: McpServerEntry) {
    editing = server;
    formError = null;
    serverFormOpen = true;
  }

  function openSkillForm() {
    formError = null;
    skillFormOpen = true;
  }

  function summarize(server: McpServerEntry) {
    return server.transport === 'stdio' ? [server.command ?? '', ...(server.args ?? [])].join(' ') : (server.url ?? '');
  }

  function keysOf(server: McpServerEntry) {
    const entries = server.transport === 'stdio' ? server.env : server.headers;
    return (entries ?? []).map((entry) => entry.key).join(', ');
  }

  function scopeLabel(scope: ConfigScope) {
    return scope === 'user' ? t('User') : scope === 'project' ? t('Project') : t('Local');
  }

  function kindLabel(kind: string) {
    return kind === 'added' ? t('added') : kind === 'deleted' ? t('deleted') : kind === 'binary' ? t('binary') : t('modified');
  }
</script>

<div class="app-surface flex h-screen flex-col font-ui">
  <header class="flex shrink-0 items-center gap-1 px-3 py-2.5">
    <Button variant="ghost" size="icon" class="text-muted-foreground" aria-label={t('Back')} title={t('Back')} onclick={onclose}>
      <ArrowLeft />
    </Button>
    <h1 class="min-w-0 flex-1 truncate text-base font-medium">{t('Skills & MCP')}</h1>
    <Button
      variant="ghost"
      size="icon"
      class="text-muted-foreground"
      aria-label={t('Refresh')}
      title={t('Refresh')}
      disabled={loading || host.status !== 'ready'}
      onclick={load}
    >
      <RefreshCw class={loading ? 'animate-spin' : ''} />
    </Button>
  </header>

  <div class="flex shrink-0 gap-1 px-4 pb-2">
    <Button variant={tab === 'mcp' ? 'secondary' : 'ghost'} size="sm" class="flex-1" onclick={() => (tab = 'mcp')}>
      {t('MCP servers')}
      {#if snapshot}<span class="text-muted-foreground">{snapshot.mcp.length}</span>{/if}
    </Button>
    <Button variant={tab === 'skills' ? 'secondary' : 'ghost'} size="sm" class="flex-1" onclick={() => (tab = 'skills')}>
      {t('Skills')}
      {#if snapshot}<span class="text-muted-foreground">{snapshot.skills.length}</span>{/if}
    </Button>
  </div>

  <main class="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
    {#if host.status !== 'ready' && !snapshot}
      <p class="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
        {#if host.status === 'connecting'}<Spinner /> {t('Connecting to the local host…')}{:else}{t('The local host is not connected.')}{/if}
      </p>
    {:else if loading && !snapshot}
      <p class="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground"><Spinner /> {t('Loading configuration…')}</p>
    {:else if error && !snapshot}
      <div class="rounded-xl border border-destructive/30 bg-card p-4 text-sm">
        <p class="text-destructive" role="alert">{error}</p>
        <Button variant="outline" size="sm" class="mt-3" onclick={load} disabled={loading}>{t('Try again')}</Button>
      </div>
    {:else if snapshot}
      {#if error}
        <p class="mb-3 rounded-lg border border-destructive/30 bg-card px-3 py-2 text-xs text-destructive" role="alert">{error}</p>
      {/if}

      {#if tab === 'mcp'}
        <div class="mb-3 flex items-center justify-between gap-2">
          <p class="min-w-0 text-xs text-muted-foreground">{t('Servers available to the local agent.')}</p>
          <Button size="sm" onclick={addServer} disabled={busy}><Plus /> {t('Add server')}</Button>
        </div>
        {#if snapshot.mcp.length === 0}
          <div class="rounded-xl border border-dashed border-border bg-card p-5 text-center">
            <p class="text-sm text-muted-foreground">{t('No MCP servers configured yet.')}</p>
            <p class="mt-1 text-xs text-muted-foreground">{t('Add one here, or configure it in Claude Code.')}</p>
          </div>
        {:else}
          <div class="flex flex-col gap-2">
            {#each snapshot.mcp as server (server.scope + ':' + server.name)}
              <div class="rounded-xl border border-border bg-card p-3">
                <div class="flex items-start gap-2">
                  <div class="min-w-0 flex-1">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span class="truncate text-sm font-medium">{server.name}</span>
                      <Badge variant="outline">{scopeLabel(server.scope)}</Badge>
                      {#if server.transport !== 'stdio'}<Badge variant="secondary">{server.transport.toUpperCase()}</Badge>{/if}
                      {#if !server.enabled}<Badge variant="secondary">{t('Disabled')}</Badge>{/if}
                    </div>
                    <p class="mt-1 truncate font-code text-xs text-muted-foreground" title={summarize(server)}>{summarize(server)}</p>
                    {#if keysOf(server)}
                      <p class="mt-1 truncate text-xs text-muted-foreground" title={keysOf(server)}>
                        {server.transport === 'stdio' ? t('Env: {keys}', { keys: keysOf(server) }) : t('Headers: {keys}', { keys: keysOf(server) })}
                      </p>
                    {/if}
                  </div>
                  {#key `${toggleReset}:${server.scope}:${server.name}:${server.enabled}`}
                    <Switch
                      checked={server.enabled}
                      disabled={busy}
                      aria-label={server.enabled ? t('Disable {name}', { name: server.name }) : t('Enable {name}', { name: server.name })}
                      onCheckedChange={(checked) => void propose({ kind: 'mcp_toggle', name: server.name, scope: server.scope, enabled: checked })}
                    />
                  {/key}
                </div>
                <div class="mt-2 flex justify-end gap-1">
                  <Button variant="ghost" size="xs" class="text-muted-foreground" disabled={busy} onclick={() => editServer(server)}>
                    <Pencil class="size-3" /> {t('Edit')}
                  </Button>
                  <Button
                    variant="ghost"
                    size="xs"
                    class="text-muted-foreground hover:text-destructive"
                    disabled={busy}
                    onclick={() => void propose({ kind: 'mcp_delete', name: server.name, scope: server.scope })}
                  >
                    <Trash2 class="size-3" /> {t('Delete')}
                  </Button>
                </div>
              </div>
            {/each}
          </div>
        {/if}
      {:else}
        <div class="mb-3 flex items-center justify-between gap-2">
          <p class="min-w-0 text-xs text-muted-foreground">{t('Skills Claude Code can use in this project.')}</p>
          <Button size="sm" onclick={openSkillForm} disabled={busy}><Plus /> {t('Add skill')}</Button>
        </div>
        {#if snapshot.skills.length === 0}
          <div class="rounded-xl border border-dashed border-border bg-card p-5 text-center">
            <p class="text-sm text-muted-foreground">{t('No skills found yet.')}</p>
            <p class="mt-1 text-xs text-muted-foreground">{t('Add one from a folder or a SKILL.md.')}</p>
          </div>
        {:else}
          <div class="flex flex-col gap-2">
            {#each snapshot.skills as skill (skill.scope + ':' + skill.name)}
              <div class="rounded-xl border border-border bg-card p-3">
                <div class="flex items-start gap-2">
                  <div class="min-w-0 flex-1">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <Sparkles class="size-3.5 shrink-0 text-muted-foreground" />
                      <span class="truncate text-sm font-medium">{skill.name}</span>
                      <Badge variant="outline">{scopeLabel(skill.scope)}</Badge>
                      {#if !skill.enabled}<Badge variant="secondary">{t('Disabled')}</Badge>{/if}
                    </div>
                    <p class="mt-1 text-xs leading-relaxed text-muted-foreground {skill.description ? '' : 'italic'}">
                      {skill.description || t('No description')}
                    </p>
                  </div>
                  {#key `${toggleReset}:${skill.scope}:${skill.name}:${skill.enabled}`}
                    <Switch
                      checked={skill.enabled}
                      disabled={busy}
                      aria-label={skill.enabled ? t('Disable {name}', { name: skill.name }) : t('Enable {name}', { name: skill.name })}
                      onCheckedChange={(checked) => void propose({ kind: 'skill_toggle', name: skill.name, scope: skill.scope, enabled: checked })}
                    />
                  {/key}
                </div>
                <div class="mt-2 flex justify-end">
                  <Button
                    variant="ghost"
                    size="xs"
                    class="text-muted-foreground hover:text-destructive"
                    disabled={busy}
                    onclick={() => void propose({ kind: 'skill_delete', name: skill.name, scope: skill.scope })}
                  >
                    <Trash2 class="size-3" /> {t('Delete')}
                  </Button>
                </div>
              </div>
            {/each}
          </div>
        {/if}
      {/if}
    {/if}
  </main>

  <Dialog.Root bind:open={serverFormOpen}>
    <Dialog.Content class="max-h-dvh overflow-y-auto">
      <Dialog.Header>
        <Dialog.Title>{editing ? t('Edit MCP server') : t('Add MCP server')}</Dialog.Title>
        <Dialog.Description>{t('Saved to your Claude Code configuration after you review the diff.')}</Dialog.Description>
      </Dialog.Header>
      {#if serverFormOpen}
        {#key editing ? `${editing.name}:${editing.scope}` : 'new'}
          <McpServerForm
            server={editing ?? undefined}
            error={formError}
            {busy}
            onreview={(change) => void propose(change, true)}
            oncancel={() => (serverFormOpen = false)}
          />
        {/key}
      {/if}
    </Dialog.Content>
  </Dialog.Root>

  <Dialog.Root bind:open={skillFormOpen}>
    <Dialog.Content class="max-h-dvh overflow-y-auto">
      <Dialog.Header>
        <Dialog.Title>{t('Add skill')}</Dialog.Title>
        <Dialog.Description>{t('Install a skill from SKILL.md or a folder.')}</Dialog.Description>
      </Dialog.Header>
      {#if skillFormOpen}
        <SkillAddForm
          error={formError}
          {busy}
          onreview={(change) => void propose(change, true)}
          oncancel={() => (skillFormOpen = false)}
        />
      {/if}
    </Dialog.Content>
  </Dialog.Root>

  <Dialog.Root
    bind:open={previewOpen}
    onOpenChange={(open) => {
      if (!open && !busy) cancelPreview();
    }}
  >
    <Dialog.Content class="max-h-dvh overflow-y-auto" showCloseButton={false}>
      <Dialog.Header>
        <Dialog.Title>{t('Confirm changes')}</Dialog.Title>
        <Dialog.Description>{t('These files in your Claude Code configuration will change.')}</Dialog.Description>
      </Dialog.Header>
      {#if pending}
        <div class="flex max-h-96 flex-col gap-3 overflow-y-auto">
          {#each pending.preview.files as file (file.path)}
            <div class="min-w-0">
              <div class="mb-1 flex items-center gap-1.5">
                <span class="min-w-0 flex-1 truncate font-code text-xs text-foreground" title={file.path}>{file.path}</span>
                <Badge variant="outline" class="shrink-0">{kindLabel(file.kind)}</Badge>
              </div>
              {#each file.hunks as hunk, hunkIndex (hunkIndex)}
                {#if hunkIndex > 0}<div class="my-1 border-t border-border"></div>{/if}
                <div class="overflow-x-auto rounded-md border border-border bg-background py-1 font-code text-xs leading-relaxed">
                  {#each hunk as line, lineIndex (lineIndex)}
                    <div
                      class="flex min-w-max whitespace-pre {line.type === 'add'
                        ? 'bg-success/10 text-success'
                        : line.type === 'del'
                          ? 'bg-destructive/10 text-destructive'
                          : 'text-muted-foreground'}"
                    >
                      <span class="w-5 shrink-0 text-center select-none opacity-60" aria-hidden="true">
                        {line.type === 'add' ? '+' : line.type === 'del' ? '-' : ' '}
                      </span>
                      <span class="pr-2">{line.text}</span>
                    </div>
                  {/each}
                </div>
              {/each}
              {#if file.note}<p class="mt-1 text-xs text-muted-foreground">{file.note}</p>{/if}
            </div>
          {/each}
          {#if pending.preview.files.length === 0}
            <p class="text-xs text-muted-foreground">{t('No changes.')}</p>
          {/if}
        </div>
        {#if previewError}<p class="text-xs text-destructive" role="alert">{previewError}</p>{/if}
        <div class="flex justify-end gap-2">
          <Button variant="ghost" size="sm" disabled={busy} onclick={cancelPreview}>{t('Cancel')}</Button>
          <Button size="sm" disabled={busy || pending.preview.files.length === 0} onclick={applyPending}>
            {busy ? t('Applying…') : t('Apply changes')}
          </Button>
        </div>
      {/if}
    </Dialog.Content>
  </Dialog.Root>
</div>
