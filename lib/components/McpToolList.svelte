<script lang="ts">
  import { t } from '../i18n.svelte';
  import type { McpTool, ToolRules } from '../protocol';
  import { toolState } from '../tool-permission';

  type Mode = 'default' | 'allow' | 'ask';

  let {
    server,
    tools,
    rules,
    busy,
    resetKey,
    onchange,
  }: {
    server: string;
    tools: McpTool[];
    rules: ToolRules;
    busy: boolean;
    /** Changes when a pending change is cancelled, so each select returns to the saved rule. */
    resetKey: number;
    onchange: (tool: McpTool, mode: Mode) => void;
  } = $props();
</script>

<ul class="flex flex-col gap-2">
  {#each tools as tool (tool.name)}
    {@const state = toolState(rules, server, tool.name)}
    <li class="min-w-0 text-xs">
      <div class="flex items-center gap-2">
        <span class="min-w-0 flex-1 truncate font-code text-foreground" title={tool.name}>{tool.name}</span>
        {#if tool.readOnly}<span class="shrink-0 text-muted-foreground">{t('read-only')}</span>{/if}
        {#if tool.destructive}<span class="shrink-0 text-destructive">{t('destructive')}</span>{/if}
        {#if state.mode === 'deny'}
          <span class="shrink-0 text-destructive" title={t('Blocked by a deny rule in your Claude settings.')}>{t('Blocked')}</span>
        {:else}
          {#key `${resetKey}:${state.mode}`}
            <select
              class="h-6 shrink-0 rounded-md border border-input bg-transparent px-1 text-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
              aria-label={t('Permission for {name}', { name: tool.name })}
              disabled={busy}
              value={state.mode}
              onchange={(event) => onchange(tool, event.currentTarget.value as Mode)}
            >
              <option value="default">{t('Default')}</option>
              <option value="allow">{t('Always allow')}</option>
              <option value="ask">{t('Always ask')}</option>
            </select>
          {/key}
        {/if}
      </div>
      {#if state.broad && state.mode !== 'default'}
        <p class="mt-0.5 text-muted-foreground">
          {state.mode === 'allow' ? t('Allowed by a server-wide rule in your Claude settings.') : t('Asks because of a server-wide rule in your Claude settings.')}
        </p>
      {/if}
      {#if tool.description}<p class="mt-0.5 line-clamp-2 text-muted-foreground">{tool.description}</p>{/if}
    </li>
  {/each}
</ul>
<p class="mt-2 text-xs leading-relaxed text-muted-foreground">
  {t('Default asks in this panel unless your Claude settings allow the tool. Always allow runs it without asking, so use it only for tools you trust.')}
</p>
