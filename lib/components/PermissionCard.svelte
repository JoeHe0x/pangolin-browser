<script lang="ts">
  import { t } from '../i18n.svelte';
  import ShieldAlert from '@lucide/svelte/icons/shield-alert';
  import { Button } from '@/lib/components/ui/button';
  import * as CodeBlock from '@/lib/components/ui/code-block';
  import * as Item from '@/lib/components/ui/item';
  import type { PermissionPrompt } from '../host.svelte';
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
</script>

<Item.Root variant="outline" class="message-in border-warning/50 bg-card text-xs" role="alertdialog" aria-label={t('Permission request')}>
  <Item.Media variant="icon" class="rounded-full bg-warning/15 text-warning">
    {#if askEveryTime}<WarningIcon class="size-4" />{:else}<ShieldAlert />{/if}
  </Item.Media>
  <Item.Content class="min-w-0">
    <Item.Title class="block w-full line-clamp-none break-words">
      {t('Allow')} <code class="font-code break-all">{source.tool}</code>{#if source.server}{' ' + t('from') + ' '}<code class="font-code break-all">{source.server}</code>{/if}{t('?')}
    </Item.Title>
    <Item.Description class="line-clamp-none break-words">
      {t('Web page content can steer the agent. Allow this only if it matches what you asked for.')}
    </Item.Description>
  </Item.Content>
  {#if prompt.target !== undefined}
    <p class="w-full">
      {#if prompt.target}
        {t('Target:')} <code class="font-code">&lt;{prompt.target.tag}&gt;</code>
        {#if prompt.target.text}“{prompt.target.text}”{/if}
      {:else}
        {t('No element on the page matches this selector.')}
      {/if}
    </p>
  {/if}
  {#if source.server === 'browser' && source.tool === 'navigate' && typeof prompt.input.url === 'string'}
    <p class="w-full break-all">{t('Open:')} <code class="font-code">{prompt.input.url}</code></p>
  {/if}
  {#if hasInput}
    <CodeBlock.Root size="sm" class="w-full">
      <CodeBlock.Content wrap class="max-h-32" code={preview} />
    </CodeBlock.Root>
  {/if}
  <Item.Actions class="w-full flex-wrap justify-end">
    <Button variant="outline" onclick={() => onanswer(false)}>{t('Deny')}</Button>
    {#if !askEveryTime}
      <Button variant="secondary" title={t('Skip this confirmation for {tool} until you start a new chat', { tool: source.tool })} onclick={() => onanswer(true, true)}>
        {t('Allow for this chat')}
      </Button>
    {/if}
    <Button onclick={() => onanswer(true)}>{t('Allow once')}</Button>
  </Item.Actions>
</Item.Root>
