<script lang="ts">
  import { t } from '../i18n.svelte';
  import type { McpTool, ToolRules } from '../protocol';
  import { toolState } from '../tool-permission';
  import * as Select from '@/lib/components/ui/select';
  import Hint from './Hint.svelte';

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

  // Tool descriptions are clipped to two lines; clicking one shows it in full.
  let expanded = $state<Record<string, boolean>>({});

  const modeItems = $derived([
    { value: 'default', label: t('Default') },
    { value: 'allow', label: t('Always allow') },
    { value: 'ask', label: t('Always ask') },
  ] satisfies { value: Mode; label: string }[]);
</script>

<ul class="flex flex-col gap-2">
  {#each tools as tool (tool.name)}
    {@const state = toolState(rules, server, tool.name)}
    <li class="min-w-0 text-xs">
      <div class="flex items-center gap-2">
        <Hint content={tool.name} class="min-w-0 flex-1">
          <span class="min-w-0 flex-1 truncate font-code text-foreground">{tool.name}</span>
        </Hint>
        {#if tool.readOnly}<span class="shrink-0 text-muted-foreground">{t('read-only')}</span>{/if}
        {#if tool.destructive}<span class="shrink-0 text-destructive">{t('destructive')}</span>{/if}
        {#if state.mode === 'deny'}
          <Hint content={t('Blocked by a deny rule in your Claude settings.')}>
            <span class="shrink-0 text-destructive">{t('Blocked')}</span>
          </Hint>
        {:else}
          {#key `${resetKey}:${state.mode}`}
            <Select.Root
              type="single"
              value={state.mode}
              items={modeItems}
              disabled={busy}
              onValueChange={(value) => onchange(tool, value as Mode)}
            >
              <Select.Trigger
                size="sm"
                class="shrink-0 text-xs"
                aria-label={t('Permission for {name}', { name: tool.name })}
              >
                <Select.Value />
              </Select.Trigger>
              <Select.Content side="bottom" align="end" class="min-w-32">
                {#each modeItems as item (item.value)}
                  <Select.Item value={item.value} label={item.label}>{item.label}</Select.Item>
                {/each}
              </Select.Content>
            </Select.Root>
          {/key}
        {/if}
      </div>
      {#if state.broad && state.mode !== 'default'}
        <p class="mt-0.5 text-muted-foreground">
          {state.mode === 'allow' ? t('Allowed by a server-wide rule in your Claude settings.') : t('Asks because of a server-wide rule in your Claude settings.')}
        </p>
      {/if}
      {#if tool.description}
        <button
          type="button"
          class="mt-0.5 block w-full rounded-sm text-left break-words whitespace-pre-wrap text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 {expanded[tool.name] ? '' : 'line-clamp-2'}"
          aria-expanded={expanded[tool.name] === true}
          onclick={() => (expanded[tool.name] = !expanded[tool.name])}
        >{tool.description}</button>
      {/if}
    </li>
  {/each}
</ul>
<p class="mt-2 text-xs leading-relaxed text-muted-foreground">
  {t('Default asks in this panel unless your Claude settings allow the tool. Always allow runs it without asking, so use it only for tools you trust.')}
</p>
