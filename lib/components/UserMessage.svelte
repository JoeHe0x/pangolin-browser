<script lang="ts">
  import { t } from '../i18n.svelte';
  import Crosshair from '@lucide/svelte/icons/crosshair';
  import FileText from '@lucide/svelte/icons/file-text';
  import Globe from '@lucide/svelte/icons/globe';
  import Paperclip from '@lucide/svelte/icons/paperclip';
  import Pencil from '@lucide/svelte/icons/pencil';
  import { Button } from '@/lib/components/ui/button';
  import * as Message from '@/lib/components/ui/message';
  import { Textarea } from '@/lib/components/ui/textarea';
  import type { UserItem } from '../host.svelte';

  /** `onedit` is absent while the chat cannot be rewound (a run is open). */
  let { item, onedit }: { item: UserItem; onedit?: (text: string) => void } = $props();

  let editing = $state(false);
  let draft = $state('');
  let rewinding = $state(false);
  let rewindToken = 0;
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  function start() {
    rewindToken++;
    rewinding = false;
    draft = item.text;
    editing = true;
  }

  function save() {
    if (rewinding) return;
    const text = draft.trim();
    editing = false;
    if (text && text !== item.text) onedit?.(text);
  }

  /** Esc un-types the edit back to the original, letter by letter (DawnUI Inline Edit). */
  async function cancel() {
    if (rewinding) return;
    const original = item.text;
    if (draft === original) {
      editing = false;
      return;
    }
    let prefix = 0;
    while (prefix < draft.length && prefix < original.length && draft[prefix] === original[prefix]) prefix++;
    const steps = draft.length - prefix + (original.length - prefix);
    if (steps > 600) {
      editing = false;
      return;
    }
    const token = ++rewindToken;
    const delay = steps > 0 ? Math.min(24, 400 / steps) : 0;
    rewinding = true;
    while (draft.length > prefix && token === rewindToken) {
      draft = draft.slice(0, -1);
      await wait(delay);
    }
    while (draft.length < original.length && token === rewindToken) {
      draft = original.slice(0, draft.length + 1);
      await wait(delay);
    }
    if (token !== rewindToken) return;
    rewinding = false;
    draft = original;
    editing = false;
  }

  function onkeydown(e: KeyboardEvent) {
    if (rewinding) {
      if (e.key === 'Enter' || e.key === 'Escape') e.preventDefault();
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      save();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      void cancel();
    }
  }
</script>

<Message.Root align="end">
  <Message.Content class="group/user items-end">
    {#if item.elements?.length || item.attachments?.length || item.sharedTab}
      <div class="flex max-w-full flex-wrap justify-end gap-1.5">
        {#if item.sharedTab}
          <span class="flex h-6 max-w-full items-center gap-1 rounded-full border bg-background px-2 text-xs text-muted-foreground" title={item.sharedTab.url}>
            <Globe class="size-3.5 shrink-0" />
            <span class="truncate">{item.sharedTab.name}</span>
          </span>
        {/if}
        {#each item.elements ?? [] as el, i (i)}
          {#if el.visual && el.preview}
            <img class="max-h-20 max-w-48 rounded-lg border bg-background object-contain" src={el.preview} alt={el.text} title={el.text || t('Selected element')} />
          {:else}
            <span class="flex h-6 max-w-full items-center gap-1 rounded-full border bg-background px-2 text-xs text-muted-foreground" title={el.text}>
              <Crosshair class="size-3.5 shrink-0" />
              <span class="truncate">{el.text || t('Selected element')}</span>
            </span>
          {/if}
        {/each}
        {#each item.attachments ?? [] as a (a.id)}
          {#if a.kind === 'image'}
            <img class="size-16 rounded-lg object-cover" src={a.preview} alt={a.name} title={a.name} />
          {:else}
            <span class="flex h-6 max-w-full items-center gap-1 rounded-full border bg-background px-2 text-xs text-muted-foreground" title={a.kind === 'tab' ? a.url : a.name}>
              {#if a.kind === 'tab'}<Globe class="size-3.5 shrink-0" />{:else}<FileText class="size-3.5 shrink-0" />{/if}
              <span class="truncate">{a.name}</span>
            </span>
          {/if}
        {/each}
      </div>
    {:else if item.extras}
      <p class="flex items-center gap-1 text-xs text-muted-foreground"><Paperclip class="size-3.5" /> {t(item.extras > 1 ? '{n} attachments' : '{n} attachment', { n: item.extras })}</p>
    {/if}
    {#if editing}
      <div class="flex w-full flex-col items-end gap-2">
        <Textarea
          class="field-sizing-content max-h-40 min-h-10 w-full {rewinding ? 'text-muted-foreground' : ''}"
          bind:value={draft}
          readonly={rewinding}
          {onkeydown}
        />
        <div class="flex gap-2">
          <Button variant="ghost" size="sm" disabled={rewinding} onclick={() => void cancel()}>{t('Cancel')}</Button>
          <Button size="sm" disabled={rewinding} onclick={save}>{t('Resend')}</Button>
        </div>
      </div>
    {:else}
      <p class="w-fit max-w-4/5 rounded-2xl rounded-br-md bg-user-bubble px-3.5 py-2 text-base whitespace-pre-wrap">{item.text}</p>
      <!-- Reserve the edit button's row while a run is open, so enabling edit at the end does not shift the reply below. -->
      <div class="flex h-6 items-center">
        {#if onedit}
          <Button
            variant="ghost"
            size="icon"
            class="size-6 text-muted-foreground opacity-0 transition-opacity group-hover/user:opacity-100 focus-visible:opacity-100"
            aria-label={t('Edit and resend')}
            title={t('Edit and resend from here')}
            onclick={start}
          >
            <Pencil />
          </Button>
        {/if}
      </div>
    {/if}
  </Message.Content>
</Message.Root>
