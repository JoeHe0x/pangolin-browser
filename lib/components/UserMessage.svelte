<script lang="ts">
  import { t } from '../i18n.svelte';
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

  function start() {
    draft = item.text;
    editing = true;
  }

  function save() {
    const text = draft.trim();
    editing = false;
    if (text && text !== item.text) onedit?.(text);
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      save();
    } else if (e.key === 'Escape') editing = false;
  }
</script>

<Message.Root align="end">
  <Message.Content class="group/user items-end">
    {#if item.element}
      <p class="max-w-full truncate text-xs text-muted-foreground" title={item.element.selector}>
        <code class="font-code">{item.element.tag}</code> {item.element.text || item.element.selector}
      </p>
    {/if}
    {#if item.attachments?.length}
      <div class="flex max-w-full flex-wrap justify-end gap-1.5">
        {#each item.attachments as a (a.id)}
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
        <Textarea class="field-sizing-content max-h-40 min-h-10 w-full" bind:value={draft} {onkeydown} />
        <div class="flex gap-2">
          <Button variant="ghost" size="sm" onclick={() => (editing = false)}>{t('Cancel')}</Button>
          <Button size="sm" onclick={save}>{t('Resend')}</Button>
        </div>
      </div>
    {:else}
      <p class="w-fit max-w-4/5 rounded-3xl rounded-br-lg bg-user-bubble px-4 py-2.5 text-base whitespace-pre-wrap shadow-sm">{item.text}</p>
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
    {/if}
  </Message.Content>
</Message.Root>
