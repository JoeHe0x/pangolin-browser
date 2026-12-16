<script lang="ts">
  import ShieldAlert from '@lucide/svelte/icons/shield-alert';
  import { Button } from '@/lib/components/ui/button';
  import * as CodeBlock from '@/lib/components/ui/code-block';
  import * as Item from '@/lib/components/ui/item';
  import type { PermissionPrompt } from '../host.svelte';

  let { prompt, onanswer }: { prompt: PermissionPrompt; onanswer: (allow: boolean, forChat?: boolean) => void } = $props();

  /** `mcp__<server>__<tool>` -> where the tool comes from; built-in tools have no server. */
  const source = $derived.by(() => {
    const m = /^mcp__(.+?)__(.+)$/.exec(prompt.tool);
    return m ? { server: m[1], tool: m[2] } : { server: null, tool: prompt.tool };
  });
  const hasInput = $derived(Object.keys(prompt.input).length > 0);
</script>

<Item.Root variant="outline" class="border-warning/50 bg-warning/10 text-xs" role="alertdialog" aria-label="Permission request">
  <Item.Media variant="icon" class="text-warning"><ShieldAlert /></Item.Media>
  <Item.Content>
    <Item.Title>
      Allow <code class="font-code">{source.tool}</code>{#if source.server}{' from '}<code class="font-code">{source.server}</code>{/if}?
    </Item.Title>
    <Item.Description>
      Web page content can steer the agent. Allow this only if it matches what you asked for.
    </Item.Description>
  </Item.Content>
  {#if prompt.target !== undefined}
    <p class="w-full">
      {#if prompt.target}
        Target: <code class="font-code">&lt;{prompt.target.tag}&gt;</code>
        {#if prompt.target.text}“{prompt.target.text}”{/if}
      {:else}
        No element on the page matches this selector.
      {/if}
    </p>
  {/if}
  {#if source.server === 'browser' && source.tool === 'navigate' && typeof prompt.input.url === 'string'}
    <p class="w-full break-all">Open: <code class="font-code">{prompt.input.url}</code></p>
  {/if}
  {#if hasInput}
    <CodeBlock.Root size="sm" class="w-full">
      <CodeBlock.Content wrap class="max-h-32" code={JSON.stringify(prompt.input, null, 2)} />
    </CodeBlock.Root>
  {/if}
  <Item.Actions class="w-full flex-wrap justify-end">
    <Button variant="outline" onclick={() => onanswer(false)}>Deny</Button>
    <Button variant="secondary" title="Skip this confirmation for {source.tool} until you start a new chat" onclick={() => onanswer(true, true)}>
      Allow for this chat
    </Button>
    <Button onclick={() => onanswer(true)}>Allow once</Button>
  </Item.Actions>
</Item.Root>
