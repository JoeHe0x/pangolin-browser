<script lang="ts">
  import { t } from '../i18n.svelte';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import Plus from '@lucide/svelte/icons/plus';
  import Search from '@lucide/svelte/icons/search';
  import CheckpointFlag from './CheckpointFlag.svelte';
  import RatchetGear from './RatchetGear.svelte';
  import { Badge } from '@/lib/components/ui/badge';
  import { Button } from '@/lib/components/ui/button';
  import * as Collapsible from '@/lib/components/ui/collapsible';
  import * as Dialog from '@/lib/components/ui/dialog';
  import * as Empty from '@/lib/components/ui/empty';
  import * as InputGroup from '@/lib/components/ui/input-group';
  import { Skeleton } from '@/lib/components/ui/skeleton';
  import { Spinner } from '@/lib/components/ui/spinner';
  import * as Tabs from '@/lib/components/ui/tabs';
  import type { HostConnection } from '../host.svelte';
  import { folderName } from '../project';
  import type { ConfigChange, ConfigPreview, ConfigScope, ConfigSnapshot, McpServerEntry, McpStatus, SkillDetail as SkillDetailData } from '../protocol';
  import ConfigRow, { type RowState } from './ConfigRow.svelte';
  import Hint from './Hint.svelte';
  import McpServerForm from './McpServerForm.svelte';
  import McpToolList from './McpToolList.svelte';
  import SkillAddForm from './SkillAddForm.svelte';
  import PluginDetail from './PluginDetail.svelte';
  import SkillDetail from './SkillDetail.svelte';
  import SkillEditForm from './SkillEditForm.svelte';

  let { host, onclose }: { host: HostConnection; onclose: () => void } = $props();

  // Shown on the empty state; fills the add form so the user only reviews and confirms.
  const MCP_PRESETS: McpServerEntry[] = [
    { name: 'playwright', scope: 'user', transport: 'stdio', command: 'npx', args: ['@playwright/mcp@latest'], enabled: true },
    { name: 'context7', scope: 'user', transport: 'http', url: 'https://mcp.context7.com/mcp', enabled: true },
  ];

  let tab = $state<'mcp' | 'skills' | 'plugins'>('mcp');
  let snapshot = $state<ConfigSnapshot | null>(null);
  let loading = $state(false);
  let loaded = $state(false);
  // Live connection state of the MCP servers; probed after the config loads because starting them takes seconds.
  let mcpStatus = $state<Record<string, McpStatus>>({});
  let probing = $state(false);
  let probeError = $state<string | null>(null);
  let busy = $state(false);
  let error = $state<string | null>(null);

  let serverFormOpen = $state(false);
  let editing = $state<McpServerEntry | null>(null);
  let formPreset = $state<McpServerEntry | null>(null);
  let query = $state('');
  let skillFormOpen = $state(false);
  let skillEditing = $state<SkillDetailData | null>(null);
  let skillEditOpen = $state(false);
  let detailVersion = $state(0); // bumps after a write so expanded skills reload their SKILL.md
  let formError = $state<string | null>(null);

  let pending = $state<{ change: ConfigChange; preview: ConfigPreview } | null>(null);
  let previewOpen = $state(false);
  let previewError = $state<string | null>(null);
  let toggleReset = $state(0);
  let justSaved = $state(false);
  let savedTimer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => () => clearTimeout(savedTimer));

  function messageOf(err: unknown) {
    return err instanceof Error ? err.message : String(err);
  }

  async function load() {
    loading = true;
    error = null;
    try {
      const next = await host.readConfig();
      // An older host has no plugin list; keep the rest of the page usable until the host is updated.
      snapshot = { ...next, plugins: next.plugins ?? [] };
      void probe();
    } catch (err) {
      error = messageOf(err);
    } finally {
      loading = false;
      loaded = true; // one attempt per visit; the error view offers a retry
    }
  }

  async function probe() {
    if (probing) return;
    probing = true;
    probeError = null;
    try {
      mcpStatus = Object.fromEntries((await host.readMcpStatus()).map((status) => [status.name, status]));
    } catch (err) {
      probeError = messageOf(err);
    } finally {
      probing = false;
    }
  }

  function rowState(server: McpServerEntry): { state: RowState; label?: string } {
    if (!server.enabled) return { state: 'off' };
    const status = mcpStatus[server.name];
    if (!status) return { state: probing ? 'pending' : 'ok' };
    switch (status.state) {
      case 'connected':
        return { state: 'ok' };
      case 'failed':
        return { state: 'error', label: t('Failed') };
      case 'needs-auth':
        return { state: 'warn', label: t('Needs sign-in') };
      case 'pending':
        return { state: 'pending' };
      default:
        return { state: 'off' };
    }
  }

  $effect(() => {
    if (host.status === 'ready' && !loaded && !loading) void load();
  });

  $effect(() => {
    if (!serverFormOpen && !skillFormOpen && !skillEditOpen && !busy) {
      editing = null;
      formPreset = null;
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
      skillEditOpen = false;
      detailVersion += 1;
      editing = null;
      formError = null;
      error = null;
      loaded = true;
      justSaved = true;
      clearTimeout(savedTimer);
      savedTimer = setTimeout(() => (justSaved = false), 2400);
      void probe();
    } catch (err) {
      previewError = messageOf(err);
      toggleReset += 1;
    } finally {
      busy = false;
    }
  }

  function addServer() {
    editing = null;
    formPreset = null;
    formError = null;
    serverFormOpen = true;
  }

  function editServer(server: McpServerEntry) {
    editing = server;
    formPreset = null;
    formError = null;
    serverFormOpen = true;
  }

  function openSkillForm() {
    formError = null;
    skillFormOpen = true;
  }

  function editSkill(detail: SkillDetailData) {
    skillEditing = detail;
    formError = null;
    skillEditOpen = true;
  }

  function openPreset(preset: McpServerEntry) {
    editing = null;
    formPreset = preset;
    formError = null;
    serverFormOpen = true;
  }

  function summarize(server: McpServerEntry) {
    return server.transport === 'stdio' ? [server.command ?? '', ...(server.args ?? [])].join(' ') : (server.url ?? '');
  }

  function keysOf(server: McpServerEntry) {
    const entries = server.transport === 'stdio' ? server.env : server.headers;
    const keys = (entries ?? []).map((entry) => entry.key).join(', ');
    if (!keys) return undefined;
    return server.transport === 'stdio' ? t('Env: {keys}', { keys }) : t('Headers: {keys}', { keys });
  }

  function scopeLabel(scope: ConfigScope) {
    return scope === 'user' ? t('User') : scope === 'project' ? t('Project') : t('Local');
  }

  function kindLabel(kind: string) {
    return kind === 'added' ? t('added') : kind === 'deleted' ? t('deleted') : kind === 'binary' ? t('binary') : t('modified');
  }

  const SCOPE_ORDER: ConfigScope[] = ['user', 'project', 'local'];

  function groupByScope<T extends { scope: ConfigScope }>(items: T[], text: (item: T) => string) {
    const needle = query.trim().toLowerCase();
    const shown = needle ? items.filter((item) => text(item).toLowerCase().includes(needle)) : items;
    return SCOPE_ORDER.map((scope) => ({ scope, items: shown.filter((item) => item.scope === scope) })).filter((group) => group.items.length > 0);
  }

  const mcpGroups = $derived(groupByScope(snapshot?.mcp ?? [], (server) => `${server.name} ${summarize(server)}`));
  const skillGroups = $derived(groupByScope(snapshot?.skills ?? [], (skill) => `${skill.name} ${skill.description}`));
  const pluginGroups = $derived(groupByScope(snapshot?.plugins ?? [], (plugin) => `${plugin.name} ${plugin.id} ${plugin.description}`));

  function describe(change: ConfigChange) {
    switch (change.kind) {
      case 'mcp_toggle':
        return change.enabled ? t('Enable MCP server “{name}”', { name: change.name }) : t('Disable MCP server “{name}”', { name: change.name });
      case 'skill_toggle':
        return change.enabled ? t('Enable skill “{name}”', { name: change.name }) : t('Disable skill “{name}”', { name: change.name });
      case 'plugin_toggle':
        return change.enabled ? t('Enable plugin “{name}”', { name: change.id }) : t('Disable plugin “{name}”', { name: change.id });
      case 'mcp_delete':
        return t('Delete MCP server “{name}”', { name: change.name });
      case 'mcp_tool_permission':
        return change.mode === 'allow'
          ? t('Always allow “{tool}” from “{name}”. It will run without asking.', { tool: change.tool, name: change.name })
          : change.mode === 'ask'
            ? t('Always ask before “{tool}” from “{name}” runs.', { tool: change.tool, name: change.name })
            : t('Use the default permission for “{tool}” from “{name}”.', { tool: change.tool, name: change.name });
      case 'skill_delete':
        return t('Delete skill “{name}”', { name: change.name });
      case 'mcp_upsert':
        return change.original ? t('Update MCP server “{name}”', { name: change.server.name }) : t('Add MCP server “{name}”', { name: change.server.name });
      case 'skill_add':
        return t('Add skill “{name}”', { name: change.name });
      case 'skill_save':
        return t('Update skill “{name}”', { name: change.name });
    }
  }

  /** Small changes (toggle, delete) keep the diff folded; adding or editing shows it open. */
  function diffOpenByDefault(change: ConfigChange) {
    return change.kind === 'mcp_upsert' || change.kind === 'skill_add' || change.kind === 'skill_save';
  }

  function diffCounts(hunks: ConfigPreview['files'][number]['hunks']) {
    let add = 0;
    let del = 0;
    for (const line of hunks.flat()) {
      if (line.type === 'add') add += 1;
      else if (line.type === 'del') del += 1;
    }
    return { add, del };
  }
</script>

<div class="app-surface flex h-screen flex-col font-ui">
  <header class="flex shrink-0 items-center gap-1 border-b border-border px-3 py-2.5">
    <Hint content={t('Back')}>
      <Button variant="ghost" size="icon" class="text-muted-foreground" aria-label={t('Back')} onclick={onclose}>
        <ArrowLeft />
      </Button>
    </Hint>
    <div class="min-w-0 flex-1">
      <h1 class="truncate text-base leading-tight font-medium">{t('Extensions')}</h1>
      <Hint content={host.project} class="w-full">
        <p class="truncate text-xs text-muted-foreground">
          {t('Project: {name}', { name: host.project ? folderName(host.project) : t('Home') })}
        </p>
      </Hint>
    </div>
    {#if justSaved}
      <span class="flex shrink-0 items-center gap-1 text-xs text-success" role="status">
        <CheckpointFlag state="saved" class="size-4" />{t('Saved')}
      </span>
    {/if}
    <Hint content={t('Refresh')}>
      <Button
        variant="ghost"
        size="icon"
        class="text-muted-foreground"
        aria-label={t('Refresh')}
        disabled={loading || probing || host.status !== 'ready'}
        onclick={load}
      >
        <RatchetGear spinning={loading || probing} class="size-4" />
      </Button>
    </Hint>
  </header>

  <Tabs.Root
    value={tab}
    onValueChange={(value) => (tab = value as typeof tab)}
    class="min-h-0 flex-1 gap-0"
  >
  <div class="flex shrink-0 flex-col gap-2 px-4 pb-2">
    <Tabs.List class="w-full">
      {#each [{ id: 'mcp', label: t('MCP servers'), count: snapshot?.mcp.length }, { id: 'skills', label: t('Skills'), count: snapshot?.skills.length }, { id: 'plugins', label: t('Plugins'), count: snapshot?.plugins.length }] as item (item.id)}
        <Tabs.Trigger value={item.id} class="px-3">
          {item.label}
          {#if item.count !== undefined}<span class="text-xs text-muted-foreground tabular-nums">{item.count}</span>{/if}
        </Tabs.Trigger>
      {/each}
    </Tabs.List>
    <div class="flex items-center gap-2">
      <InputGroup.Root class="h-8 min-w-0 flex-1">
        <InputGroup.Addon><Search /></InputGroup.Addon>
        <InputGroup.Input
          class="text-sm"
          bind:value={query}
          placeholder={tab === 'mcp' ? t('Search servers') : tab === 'skills' ? t('Search skills') : t('Search plugins')}
          aria-label={t('Search')}
        />
      </InputGroup.Root>
      {#if tab === 'mcp'}
        <Button size="sm" onclick={addServer} disabled={busy || !snapshot}><Plus /> {t('Add server')}</Button>
      {:else if tab === 'skills'}
        <Button size="sm" onclick={openSkillForm} disabled={busy || !snapshot}><Plus /> {t('Add skill')}</Button>
      {/if}
    </div>
  </div>

  <main class="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
    {#if host.status !== 'ready' && !snapshot}
      <p class="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
        {#if host.status === 'connecting'}<Spinner /> {t('Connecting to the local host…')}{:else}{t('The local host is not connected.')}{/if}
      </p>
    {:else if loading && !snapshot}
      <div class="flex flex-col gap-3" role="status">
        <span class="sr-only">{t('Loading configuration…')}</span>
        {#each Array(3) as _, i (i)}
          <div class="rounded-xl border border-border bg-card p-3">
            <div class="flex items-start gap-2">
              <Skeleton class="skeleton mt-1 size-2 shrink-0 animate-none rounded-full" />
              <div class="flex min-w-0 flex-1 flex-col gap-2">
                <Skeleton class="skeleton h-3.5 w-1/3 animate-none" />
                <Skeleton class="skeleton h-3 w-2/3 animate-none" />
              </div>
              <Skeleton class="skeleton h-4 w-8 shrink-0 animate-none rounded-full" />
            </div>
          </div>
        {/each}
      </div>
    {:else if error && !snapshot}
      <div class="rounded-xl border border-destructive/30 bg-card p-4 text-sm">
        <p class="text-destructive" role="alert">{error}</p>
        <Button variant="outline" size="sm" class="mt-3" onclick={load} disabled={loading}>{t('Try again')}</Button>
      </div>
    {:else if snapshot}
      {#if error}
        <p class="mb-3 rounded-lg border border-destructive/30 bg-card px-3 py-2 text-xs text-destructive" role="alert">{error}</p>
      {/if}

      {#if tab === 'mcp' && probeError}
        <p class="mb-3 rounded-lg border border-destructive/30 bg-card px-3 py-2 text-xs text-destructive" role="alert">
          {t('Could not check server connections: {error}', { error: probeError })}
        </p>
      {/if}

      <Tabs.Content value="mcp" class="outline-none">
        {#if snapshot.mcp.length === 0}
          <Empty.Root class="border border-dashed border-border bg-card">
            <Empty.Header>
              <Empty.Title>{t('No MCP servers configured yet.')}</Empty.Title>
              <Empty.Description>{t('Add one here, or configure it in Claude Code.')}</Empty.Description>
            </Empty.Header>
            <Empty.Content>
              <p class="text-xs text-muted-foreground">{t('Try an example')}</p>
              <div class="flex flex-wrap justify-center gap-2">
                {#each MCP_PRESETS as preset (preset.name)}
                  <Button variant="outline" size="sm" disabled={busy} onclick={() => openPreset(preset)}><Plus /> {preset.name}</Button>
                {/each}
              </div>
            </Empty.Content>
          </Empty.Root>
        {:else if mcpGroups.length === 0}
          <p class="py-10 text-center text-sm text-muted-foreground">{t('No matches.')}</p>
        {:else}
          <div class="flex flex-col gap-4">
            {#each mcpGroups as group (group.scope)}
              <section class="flex flex-col gap-1.5">
                <h2 class="px-1 text-xs font-medium text-muted-foreground">{scopeLabel(group.scope)} · {group.items.length}</h2>
                {#each group.items as server (server.scope + ':' + server.name)}
                  <ConfigRow
                    name={server.name}
                    enabled={server.enabled}
                    badge={server.transport === 'stdio' ? undefined : server.transport.toUpperCase()}
                    summary={summarize(server)}
                    mono
                    meta={keysOf(server)}
                    dotState={rowState(server).state}
                    stateLabel={rowState(server).label}
                    error={mcpStatus[server.name]?.state === 'failed' ? mcpStatus[server.name]?.error : undefined}
                    tools={server.enabled ? mcpStatus[server.name]?.tools : undefined}
                    {busy}
                    resetKey={toggleReset}
                    ontoggle={(enabled) => void propose({ kind: 'mcp_toggle', name: server.name, scope: server.scope, enabled })}
                    onedit={() => editServer(server)}
                    ondelete={() => void propose({ kind: 'mcp_delete', name: server.name, scope: server.scope })}
                  >
                    {#if server.enabled && mcpStatus[server.name]?.tools?.length}
                      <McpToolList
                        server={server.name}
                        tools={mcpStatus[server.name]?.tools ?? []}
                        rules={snapshot.toolRules}
                        {busy}
                        resetKey={toggleReset}
                        onchange={(tool, mode) => void propose({ kind: 'mcp_tool_permission', name: server.name, scope: server.scope, tool: tool.name, mode })}
                      />
                    {/if}
                  </ConfigRow>
                {/each}
              </section>
            {/each}
          </div>
        {/if}
      </Tabs.Content>
      <Tabs.Content value="skills" class="outline-none">
      {#if snapshot.skills.length === 0}
        <Empty.Root class="border border-dashed border-border bg-card">
          <Empty.Header>
            <Empty.Title>{t('No skills found yet.')}</Empty.Title>
            <Empty.Description>{t('Add one from a folder or a SKILL.md.')}</Empty.Description>
          </Empty.Header>
          <Empty.Content>
            <Button variant="outline" size="sm" disabled={busy} onclick={openSkillForm}><Plus /> {t('Add skill')}</Button>
          </Empty.Content>
        </Empty.Root>
      {:else if skillGroups.length === 0}
        <p class="py-10 text-center text-sm text-muted-foreground">{t('No matches.')}</p>
      {:else}
        <div class="flex flex-col gap-4">
          {#each skillGroups as group (group.scope)}
            <section class="flex flex-col gap-1.5">
              <h2 class="px-1 text-xs font-medium text-muted-foreground">{scopeLabel(group.scope)} · {group.items.length}</h2>
              {#each group.items as skill (skill.scope + ':' + skill.name)}
                <ConfigRow
                  name={skill.name}
                  enabled={skill.enabled}
                  summary={skill.description}
                  {busy}
                  resetKey={toggleReset}
                  ontoggle={(enabled) => void propose({ kind: 'skill_toggle', name: skill.name, scope: skill.scope, enabled })}
                  ondelete={() => void propose({ kind: 'skill_delete', name: skill.name, scope: skill.scope })}
                >
                  {#key detailVersion}
                    <SkillDetail {host} name={skill.name} scope={skill.scope} disabled={busy} onedit={editSkill} />
                  {/key}
                </ConfigRow>
              {/each}
            </section>
          {/each}
        </div>
      {/if}
      </Tabs.Content>
      <Tabs.Content value="plugins" class="outline-none">
      {#if snapshot.plugins.length === 0}
        <Empty.Root class="border border-dashed border-border bg-card">
          <Empty.Header>
            <Empty.Title>{t('No plugins installed.')}</Empty.Title>
            <Empty.Description>{t('Install plugins in Claude Code, then enable or disable them here.')}</Empty.Description>
          </Empty.Header>
        </Empty.Root>
      {:else if pluginGroups.length === 0}
        <p class="py-10 text-center text-sm text-muted-foreground">{t('No matches.')}</p>
      {:else}
        <div class="flex flex-col gap-4">
          {#each pluginGroups as group (group.scope)}
            <section class="flex flex-col gap-1.5">
              <h2 class="px-1 text-xs font-medium text-muted-foreground">{scopeLabel(group.scope)} · {group.items.length}</h2>
              {#each group.items as plugin (plugin.id)}
                <ConfigRow
                  name={plugin.name}
                  enabled={plugin.enabled}
                  badge={plugin.version || undefined}
                  summary={plugin.description}
                  meta={plugin.author ? `${plugin.id} · ${plugin.author}` : plugin.id}
                  {busy}
                  resetKey={toggleReset}
                  ontoggle={(enabled) => void propose({ kind: 'plugin_toggle', id: plugin.id, enabled })}
                >
                  <PluginDetail {host} id={plugin.id} />
                </ConfigRow>
              {/each}
            </section>
          {/each}
        </div>
      {/if}
      </Tabs.Content>
    {/if}
  </main>
  </Tabs.Root>

  <Dialog.Root bind:open={serverFormOpen}>
    <Dialog.Content class="max-h-dvh overflow-y-auto">
      <Dialog.Header>
        <Dialog.Title>{editing ? t('Edit MCP server') : t('Add MCP server')}</Dialog.Title>
        <Dialog.Description>{t('Saved to your Claude Code configuration after you review the diff.')}</Dialog.Description>
      </Dialog.Header>
      {#if serverFormOpen}
        {#key editing ? `${editing.name}:${editing.scope}` : (formPreset?.name ?? 'new')}
          <McpServerForm
            server={editing ?? undefined}
            preset={formPreset ?? undefined}
            error={formError}
            {busy}
            onreview={(change) => void propose(change, true)}
            ontest={(input, original) => host.testMcpServer(input, original)}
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

  <Dialog.Root bind:open={skillEditOpen}>
    <Dialog.Content class="max-h-dvh overflow-y-auto">
      <Dialog.Header>
        <Dialog.Title>{t('Edit skill')}</Dialog.Title>
        <Dialog.Description>{t('Saved to your Claude Code configuration after you review the diff.')}</Dialog.Description>
      </Dialog.Header>
      {#if skillEditOpen && skillEditing}
        <SkillEditForm
          skill={skillEditing}
          error={formError}
          {busy}
          onreview={(change) => void propose(change, true)}
          oncancel={() => (skillEditOpen = false)}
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
        <Dialog.Description>{pending ? describe(pending.change) : ''}</Dialog.Description>
      </Dialog.Header>
      {#if pending}
        <div class="flex max-h-96 flex-col gap-3 overflow-y-auto">
          {#each pending.preview.files as file (file.path)}
            {@const counts = diffCounts(file.hunks)}
            <Collapsible.Root open={diffOpenByDefault(pending.change)} class="group/diff min-w-0">
              <Collapsible.Trigger class="flex w-full items-center gap-1.5 rounded-md text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                <ChevronRight class="size-3 shrink-0 text-muted-foreground transition-transform group-data-[state=open]/diff:rotate-90" />
                <Hint content={file.path} class="min-w-0 flex-1">
                  <span class="min-w-0 flex-1 truncate font-code text-xs text-foreground">{file.path}</span>
                </Hint>
                {#if counts.add}<span class="shrink-0 font-code text-xs text-success">+{counts.add}</span>{/if}
                {#if counts.del}<span class="shrink-0 font-code text-xs text-destructive">-{counts.del}</span>{/if}
                <Badge variant="outline" class="shrink-0">{kindLabel(file.kind)}</Badge>
              </Collapsible.Trigger>
              <Collapsible.Content class="mt-1.5">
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
              </Collapsible.Content>
            </Collapsible.Root>
          {/each}
          {#if pending.preview.files.length === 0}
            <p class="text-xs text-muted-foreground">{t('No changes.')}</p>
          {/if}
        </div>
        {#if previewError}<p class="text-xs text-destructive" role="alert">{previewError}</p>{/if}
        <div class="flex items-center justify-end gap-2">
          <span class="mr-auto flex items-center gap-1.5 text-xs text-muted-foreground" role="status">
            <CheckpointFlag
              state={busy ? 'saving' : pending.preview.files.length === 0 ? 'saved' : 'dirty'}
              class="size-4"
            />
            {busy ? t('Applying…') : pending.preview.files.length === 0 ? t('No changes.') : t('Unsaved changes')}
          </span>
          <Button variant="ghost" size="sm" disabled={busy} onclick={cancelPreview}>{t('Cancel')}</Button>
          <Button size="sm" disabled={busy || pending.preview.files.length === 0} onclick={applyPending}>
            {busy ? t('Applying…') : t('Apply changes')}
          </Button>
        </div>
      {/if}
    </Dialog.Content>
  </Dialog.Root>
</div>
