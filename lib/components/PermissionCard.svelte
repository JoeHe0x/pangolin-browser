<script lang="ts">
  import { t } from '../i18n.svelte';
  import ShieldAlert from '@lucide/svelte/icons/shield-alert';
  import { Button } from '@/lib/components/ui/button';
  import * as CodeBlock from '@/lib/components/ui/code-block';
  import * as Item from '@/lib/components/ui/item';
  import type { PermissionPrompt } from '../host.svelte';
  import Hint from './Hint.svelte';
  import WarningIcon from './WarningIcon.svelte';

  let { prompt, onanswer }: { prompt: PermissionPrompt; onanswer: (allow: boolean, forChat?: boolean) => void } = $props();

  /** `mcp__<server>__<tool>` -> where the tool comes from; built-in tools have no server. */
  const source = $derived.by(() => {
    const m = /^mcp__(.+?)__(.+)$/.exec(prompt.tool);
    return m ? { server: m[1], tool: m[2]! } : { server: null, tool: prompt.tool };
  });
  const hasInput = $derived(Object.keys(prompt.input).length > 0);
  /** A shell command reads better as itself than as JSON. */
  const preview = $derived.by(() => {
    const { command, expression } = prompt.input;
    return typeof command === 'string' ? command : typeof expression === 'string' ? expression : JSON.stringify(prompt.input, null, 2);
  });
  /** `evaluate` runs code in the page, and tools named by an explicit ask rule in Claude's settings, are asked every time. */
  const askEveryTime = $derived((source.server === 'browser' && source.tool === 'evaluate') || Boolean(prompt.askRule));

  // The agent is blocked until this is answered, so move focus to the card. Focus the card, not a button: a stray Enter
  // or Space from typing in the composer must not answer it. Tab then reaches the first action.
  let card = $state<HTMLElement | null>(null);
  $effect(() => card?.focus());
</script>

<Item.Root
  variant="outline"
  class="message-in overflow-hidden border-warning/50 bg-card p-0 text-xs"
  bind:ref={card}
  tabindex={-1}
  role="alertdialog"
  aria-label={t('Permission request')}
>
  <div class="flex w-full items-start gap-2.5 border-b border-warning/20 bg-warning/5 px-3 py-2.5">
    <span class="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-warning/15 text-warning">
      {#if askEveryTime}<WarningIcon class="size-4" />{:else}<ShieldAlert class="size-4" />{/if}
    </span>
    <div class="min-w-0 flex-1">
      <Item.Title class="block w-full text-sm line-clamp-none break-words">
        {t('Allow')}
        <code class="font-code break-all">{source.tool}</code>{#if source.server}{' ' + t('from') + ' '}<code class="font-code break-all">{source.server}</code>{/if}{t('?')}
      </Item.Title>
      <Item.Description class="mt-0.5 text-xs line-clamp-none break-words">
        {t('Web page content can steer the agent. Allow this only if it matches what you asked for.')}
      </Item.Description>
    </div>
  </div>
  <div class="flex w-full flex-col gap-2 px-3 py-2.5">
    {#if prompt.target !== undefined}
      <p>
        {#if prompt.target}
          {t('Target:')} <code class="font-code">&lt;{prompt.target.tag}&gt;</code>
          {#if prompt.target.text}“{prompt.target.text}”{/if}
        {:else}
          {t('No element on the page matches this selector.')}
        {/if}
      </p>
    {/if}
    {#if source.server === 'browser' && source.tool === 'navigate' && typeof prompt.input.url === 'string'}
      <p class="break-all">{t('Open:')} <code class="font-code">{prompt.input.url}</code></p>
    {/if}
    {#if hasInput}
      <CodeBlock.Root size="sm" class="w-full border-border/70 bg-background/70 shadow-none">
        <CodeBlock.Content wrap class="max-h-32" code={preview} />
      </CodeBlock.Root>
    {/if}
  </div>
  <Item.Actions class="w-full flex-wrap justify-end border-t border-border/70 px-3 py-2">
    <Button variant="outline" onclick={() => onanswer(false)}>{t('Deny')}</Button>
    {#if !askEveryTime}
      <Hint content={t('Skip this confirmation for {tool} until you start a new chat', { tool: source.tool })}>
        <Button variant="secondary" onclick={() => onanswer(true, true)}>
          {t('Allow for this chat')}
        </Button>
      </Hint>
    {/if}
    <Button class="min-w-20" onclick={() => onanswer(true)}>{t('Allow once')}</Button>
  </Item.Actions>
</Item.Root>
