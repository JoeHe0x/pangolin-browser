<script lang="ts">
  import { untrack } from 'svelte';
  import { t } from '../i18n.svelte';
  import Plus from '@lucide/svelte/icons/plus';
  import X from '@lucide/svelte/icons/x';
  import { Button } from '@/lib/components/ui/button';
  import { Input } from '@/lib/components/ui/input';
  import { Textarea } from '@/lib/components/ui/textarea';
  import type { ConfigChange, ConfigScope, ConfigValueEntry, McpServerEntry, McpServerInput, McpStatus, McpTransport } from '../protocol';
  import { Spinner } from '@/lib/components/ui/spinner';
  import FieldCheck from './FieldCheck.svelte';

  type Row = { key: string; value: string; originalKey?: string; hadValue: boolean };

  let {
    server,
    preset,
    error,
    busy,
    onreview,
    ontest,
    oncancel,
  }: {
    server?: McpServerEntry;
    /** Prefills a new server (not an edit); the diff still needs confirming. */
    preset?: McpServerEntry;
    error: string | null;
    busy: boolean;
    onreview: (change: ConfigChange) => void;
    /** Starts the server as typed (nothing is saved) and reports whether it connects. */
    ontest: (input: McpServerInput, original?: { name: string; scope: ConfigScope }) => Promise<McpStatus>;
    oncancel: () => void;
  } = $props();

  const TRANSPORTS: { value: McpTransport; label: string }[] = [
    { value: 'stdio', label: 'stdio' },
    { value: 'http', label: 'HTTP' },
    { value: 'sse', label: 'SSE' },
  ];

  const SECRET_KEY = /(api[-_]?key|access[-_]?key|private[-_]?key|secret|token|password|passwd|credential|authorization|auth|cookie|bearer)/i;
  function isSecretKey(key: string) {
    return SECRET_KEY.test(key) || /(^|[-_])key($|[-_])/i.test(key) || /key$/i.test(key);
  }

  function toRows(entries: ConfigValueEntry[] | undefined): Row[] {
    return (entries ?? []).map((entry) => ({
      key: entry.key,
      value: entry.secret ? '' : (entry.value ?? ''),
      originalKey: entry.key,
      hadValue: entry.secret ? Boolean(entry.hasValue) : false,
    }));
  }

  const initial = untrack(() => server ?? preset);
  let name = $state(initial?.name ?? '');
  let scope = $state<ConfigScope>(initial?.scope ?? 'user');
  let transport = $state<McpTransport>(initial?.transport ?? 'stdio');
  let command = $state(initial?.command ?? '');
  let argsText = $state((initial?.args ?? []).join('\n'));
  let url = $state(initial?.url ?? '');
  let envRows = $state<Row[]>(toRows(initial?.env));
  let headerRows = $state<Row[]>(toRows(initial?.headers));
  let localError = $state<string | null>(null);
  const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
  const nameState = $derived(!name.trim() ? 'idle' : NAME_RE.test(name.trim()) ? 'ok' : 'typing');
  const commandState = $derived(command.trim() ? 'ok' : 'idle');
  const urlValid = $derived.by(() => {
    try {
      const parsed = new URL(url.trim());
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  });
  const urlState = $derived(!url.trim() ? 'idle' : urlValid ? 'ok' : 'typing');
  let shake = $state<'name' | 'command' | 'url' | null>(null);
  let shakeTimer: ReturnType<typeof setTimeout> | undefined;
  function shakeField(field: 'name' | 'command' | 'url') {
    clearTimeout(shakeTimer);
    shake = null;
    requestAnimationFrame(() => {
      shake = field;
      shakeTimer = setTimeout(() => (shake = null), 450);
    });
  }

  function addRow(rows: Row[]) {
    return [...rows, { key: '', value: '', hadValue: false }];
  }

  function removeRow(rows: Row[], index: number) {
    return rows.filter((_, i) => i !== index);
  }

  function entriesOf(rows: Row[]): ConfigValueEntry[] {
    return rows
      .filter((row) => row.key.trim())
      .map((row) => {
        const key = row.key.trim();
        const secret = isSecretKey(key);
        const keep = secret && row.value === '' && row.hadValue && row.originalKey === key;
        return { key, secret, ...(keep ? { keep: true } : { value: row.value }) };
      });
  }

  function buildInput(): McpServerInput | null {
    localError = null;
    const trimmedName = name.trim();
    if (!trimmedName) {
      localError = t('Enter a server name.');
      shakeField('name');
      return null;
    }
    if (!NAME_RE.test(trimmedName)) {
      localError = t('Server names may contain letters, numbers, underscores and hyphens (max 64).');
      shakeField('name');
      return null;
    }
    const input: McpServerInput = {
      name: trimmedName,
      scope,
      transport,
      enabled: server?.enabled ?? true,
    };
    if (transport === 'stdio') {
      input.command = command.trim();
      input.args = argsText.split(/\r?\n/).filter((line) => line.length > 0);
      input.env = entriesOf(envRows);
      if (!input.command) {
        localError = t('A command is required for a standard MCP server.');
        shakeField('command');
        return null;
      }
    } else {
      input.url = url.trim();
      input.headers = entriesOf(headerRows);
      if (!urlValid) {
        localError = t('Enter a valid http(s) URL.');
        shakeField('url');
        return null;
      }
    }
    return input;
  }

  function review() {
    const input = buildInput();
    if (!input) return;
    onreview(server ? { kind: 'mcp_upsert', original: { name: server.name, scope: server.scope }, server: input } : { kind: 'mcp_upsert', server: input });
  }

  // A result only describes the form as it was when tested; any later edit hides it.
  let testing = $state(false);
  let test = $state<{ signature: string; status?: McpStatus; error?: string } | null>(null);
  const signature = $derived(JSON.stringify([name, transport, command, argsText, url, envRows, headerRows]));
  const shownTest = $derived(test && test.signature === signature ? test : null);

  async function runTest() {
    const input = buildInput();
    if (!input) return;
    const at = signature;
    testing = true;
    test = null;
    try {
      const status = await ontest(input, server ? { name: server.name, scope: server.scope } : undefined);
      test = { signature: at, status };
    } catch (err) {
      test = { signature: at, error: err instanceof Error ? err.message : String(err) };
    } finally {
      testing = false;
    }
  }
</script>

<div class="flex min-h-0 flex-col gap-3">
  <div class="flex flex-col gap-2 overflow-y-auto pr-0.5">
    <div class="grid grid-cols-2 gap-2">
      <label class="col-span-2 flex flex-col gap-1 text-xs text-muted-foreground">
        {t('Name')}
        <FieldCheck state={nameState} shake={shake === 'name'}>
          <Input bind:value={name} placeholder="my-server" class="h-8 text-sm" />
        </FieldCheck>
      </label>
      <label class="col-span-2 flex flex-col gap-1 text-xs text-muted-foreground">
        {t('Scope')}
        <select
          bind:value={scope}
          class="h-8 w-full rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
        >
          <option value="user">{t('User (all projects)')}</option>
          <option value="project">{t('Project (.mcp.json)')}</option>
          <option value="local">{t('Local (this project)')}</option>
        </select>
      </label>
      <div class="col-span-2 flex flex-col gap-1 text-xs text-muted-foreground">
        {t('Connection')}
        <div class="flex gap-1 rounded-lg bg-muted p-0.5" role="group" aria-label={t('Connection')}>
          {#each TRANSPORTS as option (option.value)}
            <button
              type="button"
              aria-pressed={transport === option.value}
              class="flex-1 rounded-md px-2 py-1 text-xs transition-colors {transport === option.value ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}"
              onclick={() => (transport = option.value)}
            >{option.label}</button>
          {/each}
        </div>
      </div>
    </div>

    {#if transport === 'stdio'}
      <label class="flex flex-col gap-1 text-xs text-muted-foreground">
        {t('Command')}
        <FieldCheck state={commandState} shake={shake === 'command'}>
          <Input bind:value={command} placeholder="npx" class="h-8 font-code text-sm" />
        </FieldCheck>
      </label>
      <label class="flex flex-col gap-1 text-xs text-muted-foreground">
        {t('Arguments (one per line)')}
        <Textarea bind:value={argsText} rows={3} class="min-h-16 font-code text-xs" placeholder={'-y\n@modelcontextprotocol/server-example'} />
      </label>
    {:else}
      <label class="flex flex-col gap-1 text-xs text-muted-foreground">
        {t('URL')}
        <FieldCheck state={urlState} shake={shake === 'url'}>
          <Input bind:value={url} placeholder="https://example.com/mcp" class="h-8 font-code text-sm" />
        </FieldCheck>
      </label>
    {/if}

    {#if transport === 'stdio'}
      <div class="flex flex-col gap-1.5">
        <div class="flex items-center justify-between text-xs text-muted-foreground">
          <span>{t('Environment variables')}</span>
          <Button variant="ghost" size="xs" onclick={() => (envRows = addRow(envRows))}><Plus /> {t('Add')}</Button>
        </div>
        {#each envRows as row, i (i)}
          <div class="flex items-center gap-1">
            <Input bind:value={row.key} placeholder="KEY" class="h-7 min-w-0 flex-1 font-code text-xs" aria-label={t('Variable name')} />
            <Input
              bind:value={row.value}
              type={isSecretKey(row.key) ? 'password' : 'text'}
              placeholder={isSecretKey(row.key) && row.hadValue && row.value === '' && row.originalKey === row.key.trim()
                ? t('•••••••• (unchanged)')
                : t('Value')}
              class="h-7 min-w-0 flex-1 text-xs"
              aria-label={t('Variable value')}
            />
            <Button variant="ghost" size="icon-xs" class="text-muted-foreground" aria-label={t('Remove')} onclick={() => (envRows = removeRow(envRows, i))}>
              <X />
            </Button>
          </div>
        {/each}
        {#if envRows.length === 0}
          <p class="text-xs text-muted-foreground">{t('No environment variables.')}</p>
        {/if}
      </div>
    {:else}
      <div class="flex flex-col gap-1.5">
        <div class="flex items-center justify-between text-xs text-muted-foreground">
          <span>{t('Headers')}</span>
          <Button variant="ghost" size="xs" onclick={() => (headerRows = addRow(headerRows))}><Plus /> {t('Add')}</Button>
        </div>
        {#each headerRows as row, i (i)}
          <div class="flex items-center gap-1">
            <Input bind:value={row.key} placeholder="Authorization" class="h-7 min-w-0 flex-1 font-code text-xs" aria-label={t('Header name')} />
            <Input
              bind:value={row.value}
              type={isSecretKey(row.key) ? 'password' : 'text'}
              placeholder={isSecretKey(row.key) && row.hadValue && row.value === '' && row.originalKey === row.key.trim()
                ? t('•••••••• (unchanged)')
                : t('Value')}
              class="h-7 min-w-0 flex-1 text-xs"
              aria-label={t('Header value')}
            />
            <Button variant="ghost" size="icon-xs" class="text-muted-foreground" aria-label={t('Remove')} onclick={() => (headerRows = removeRow(headerRows, i))}>
              <X />
            </Button>
          </div>
        {/each}
        {#if headerRows.length === 0}
          <p class="text-xs text-muted-foreground">{t('No headers.')}</p>
        {/if}
      </div>
    {/if}

    <p class="text-xs leading-relaxed text-muted-foreground">
      {t('Changes are written to your Claude Code config files after you review the diff. Secret values stay on this computer and are never shown again.')}
    </p>
    {#if localError ?? error}
      <p class="text-xs text-destructive" role="alert">{localError ?? error}</p>
    {/if}
  </div>

  {#if testing || shownTest}
    <div class="shrink-0 rounded-lg border border-border bg-card px-3 py-2 text-xs" aria-live="polite">
      {#if testing}
        <p class="flex items-center gap-2 text-muted-foreground"><Spinner /> {t('Starting the server…')}</p>
      {:else if shownTest?.status?.state === 'connected'}
        {@const tools = shownTest.status.tools ?? []}
        <p class="flex items-center gap-2 font-medium">
          <span class="size-2 shrink-0 rounded-full bg-success" aria-hidden="true"></span>
          {t('Connected')}
          {#if shownTest.status.serverInfo}
            <span class="min-w-0 truncate font-normal text-muted-foreground">{shownTest.status.serverInfo.name} {shownTest.status.serverInfo.version}</span>
          {/if}
        </p>
        <p class="mt-1 text-muted-foreground">{t('{count} tools', { count: tools.length })}</p>
        {#if tools.length}
          <ul class="mt-1.5 flex max-h-28 flex-col gap-0.5 overflow-y-auto font-code text-foreground">
            {#each tools as tool (tool.name)}<li class="truncate" title={tool.description}>{tool.name}</li>{/each}
          </ul>
        {/if}
      {:else if shownTest?.status?.state === 'needs-auth'}
        <p class="flex items-center gap-2 font-medium">
          <span class="size-2 shrink-0 rounded-full bg-warning" aria-hidden="true"></span>
          {t('Needs sign-in')}
        </p>
        <p class="mt-1 text-muted-foreground">{t('The server is reachable but asks you to sign in. Finish that in Claude Code (/mcp).')}</p>
      {:else}
        <p class="flex items-center gap-2 font-medium text-destructive">
          <span class="size-2 shrink-0 rounded-full bg-destructive" aria-hidden="true"></span>
          {t('Could not connect')}
        </p>
        {#if shownTest?.error ?? shownTest?.status?.error}
          <p class="mt-1 break-words whitespace-pre-wrap text-muted-foreground">{shownTest?.error ?? shownTest?.status?.error}</p>
        {/if}
        <p class="mt-1 text-muted-foreground">
          {transport === 'stdio' ? t('Check that the command is installed and on your PATH, and that the arguments are right.') : t('Check the URL and headers.')}
        </p>
      {/if}
    </div>
  {/if}

  <div class="flex shrink-0 items-center gap-2">
    <Button variant="outline" size="sm" onclick={runTest} disabled={busy || testing} title={transport === 'stdio' ? t('Starts this command on your computer to check it.') : undefined}>
      {testing ? t('Testing…') : t('Test connection')}
    </Button>
    <div class="ml-auto flex gap-2">
      <Button variant="ghost" size="sm" onclick={oncancel} disabled={busy}>{t('Cancel')}</Button>
      <Button size="sm" onclick={review} disabled={busy}>{busy ? t('Preparing diff…') : t('Review changes')}</Button>
    </div>
  </div>
</div>
