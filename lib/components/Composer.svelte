<script lang="ts">
  import ArrowUp from '@lucide/svelte/icons/arrow-up';
  import SquareDashedMousePointer from '@lucide/svelte/icons/square-dashed-mouse-pointer';
  import Square from '@lucide/svelte/icons/square';
  import X from '@lucide/svelte/icons/x';
  import type { Snippet } from 'svelte';
  import type { PickedElement } from '../element-picker';
  import type { PageTab } from '../host.svelte';
  import { isReadableUrl } from '../page-tools';
  import { Badge } from '@/lib/components/ui/badge';
  import { Button } from '@/lib/components/ui/button';
  import * as InputGroup from '@/lib/components/ui/input-group';
  import TabChip from './TabChip.svelte';

  let {
    busy,
    disabled,
    tab,
    sharing,
    picked,
    picking,
    onpick,
    oncancelpick,
    onclearpicked,
    onsend,
    oncancel,
    onstopsharing,
    onshare,
    tools,
  }: {
    busy: boolean;
    disabled: boolean;
    tab: PageTab | null;
    sharing: boolean;
    picked: PickedElement | null;
    picking: boolean;
    onpick: () => void;
    oncancelpick: () => void;
    onclearpicked: () => void;
    onsend: (text: string) => void;
    oncancel: () => void;
    onstopsharing: () => void;
    onshare: () => void;
    /** Controls on the left of the send button (model picker, later the element picker). */
    tools?: Snippet;
  } = $props();

  let draft = $state('');
  const canSend = $derived(!disabled && draft.trim().length > 0);

  function submit() {
    if (!canSend) return;
    const text = draft.trim();
    draft = '';
    onsend(text);
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      submit();
    }
  }
</script>

<!-- The group would draw a dark 3px ring while typing; keep the quiet border instead. -->
<InputGroup.Root
  class="rounded-3xl bg-background shadow-lg dark:bg-card has-[[data-slot=input-group-control]:focus-visible]:[&:not(:has([popover]_[data-slot=input-group-control]:focus-visible))]:border-border has-[[data-slot=input-group-control]:focus-visible]:[&:not(:has([popover]_[data-slot=input-group-control]:focus-visible))]:ring-0"
>
  <InputGroup.Addon align="block-start" class="flex-col items-stretch">
    {#if tab}
      <TabChip {tab} {sharing} onstop={onstopsharing} {onshare} />
    {/if}
    {#if picked}
      <Badge variant="outline" class="h-10 w-full justify-start gap-2 pr-1.5 pl-3 text-sm font-normal" title={picked.text}>
        <SquareDashedMousePointer class="shrink-0 text-muted-foreground" />
        <span class="min-w-0 flex-1 truncate"><code class="font-code">{picked.tag}</code> {picked.text || picked.selector}</span>
        <Button variant="ghost" size="icon-xs" class="shrink-0 rounded-full text-muted-foreground" aria-label="Remove the selected element" onclick={onclearpicked}>
          <X />
        </Button>
      </Badge>
    {/if}
  </InputGroup.Addon>
  <InputGroup.Textarea
    class="field-sizing-content max-h-40 min-h-10 px-4 text-base"
    rows={1}
    bind:value={draft}
    placeholder={disabled ? 'Waiting for the host…' : busy ? 'Queue a message to run next…' : 'Ask your local agent…'}
    {onkeydown}
  />
  <InputGroup.Addon align="block-end" class="justify-between">
    <div class="flex items-center gap-1">
      {#if tab && isReadableUrl(tab.url)}
        <InputGroup.Button
          size="icon-sm"
          variant="secondary"
          class="size-10 rounded-full text-muted-foreground {picking ? 'bg-accent text-foreground' : ''}"
          aria-pressed={picking}
          aria-label={picking ? 'Cancel selecting an element' : 'Select an element on the page'}
          title={picking ? 'Click an element on the page. Esc to cancel.' : 'Select an element on the page'}
          onclick={picking ? oncancelpick : onpick}
        >
          <SquareDashedMousePointer />
        </InputGroup.Button>
      {/if}
    </div>
    <div class="flex min-w-0 items-center gap-1">
      {@render tools?.()}
    {#if busy && !draft.trim()}
      <InputGroup.Button size="icon-sm" variant="default" class="size-10 rounded-full" aria-label="Stop" title="Stop" onclick={oncancel}>
        <Square class="fill-current" />
      </InputGroup.Button>
    {:else}
      <!-- aria-disabled, not disabled: a disabled control inside the group would grey the whole composer. -->
      <InputGroup.Button size="icon-sm" variant="default" class="size-10 rounded-full aria-disabled:opacity-50" aria-label={busy ? 'Queue' : 'Send'} title={busy ? 'Queue for after this run' : 'Send'} aria-disabled={!canSend} onclick={submit}>
        <ArrowUp />
      </InputGroup.Button>
    {/if}
    </div>
  </InputGroup.Addon>
</InputGroup.Root>
