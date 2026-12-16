<script lang="ts">
  import { t } from '../i18n.svelte';
  import ArrowUp from '@lucide/svelte/icons/arrow-up';
  import SquareDashedMousePointer from '@lucide/svelte/icons/square-dashed-mouse-pointer';
  import Square from '@lucide/svelte/icons/square';
  import Paperclip from '@lucide/svelte/icons/paperclip';
  import X from '@lucide/svelte/icons/x';
  import type { Snippet } from 'svelte';
  import type { PickedElement } from '../element-picker';
  import { attachFile, attachTab, MAX_ATTACHMENTS, type Attachment } from '../attachments';
  import type { PageTab } from '../host.svelte';
  import type { CommandInfo } from '../protocol';
  import { isReadableUrl } from '../page-tools';
  import { Badge } from '@/lib/components/ui/badge';
  import { Button } from '@/lib/components/ui/button';
  import * as InputGroup from '@/lib/components/ui/input-group';
  import ComposerMenu, { type MenuItem } from './ComposerMenu.svelte';
  import ComposerPlus from './ComposerPlus.svelte';
  import SharedTabs, { type SharedTab } from './SharedTabs.svelte';

  let {
    busy,
    disabled,
    tab,
    sharing,
    picked,
    picking,
    onpick,
    onconfirmpick,
    onclearpicked,
    commands,
    onsend,
    onnew,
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
    onconfirmpick: () => void;
    onclearpicked: () => void;
    commands: CommandInfo[];
    onsend: (text: string, attachments: Attachment[]) => void;
    onnew: () => void;
    oncancel: () => void;
    onstopsharing: () => void;
    onshare: () => void;
    /** Controls on the left of the send button (model picker, later the element picker). */
    tools?: Snippet;
  } = $props();

  let draft = $state('');
  let attachments = $state<Attachment[]>([]);
  let attachError = $state<string | null>(null);
  let textarea = $state<HTMLTextAreaElement | null>(null);
  let fileInput = $state<HTMLInputElement | null>(null);
  let dragDepth = 0;
  let draggingFiles = $state(false);
  const canSend = $derived(!disabled && (draft.trim().length > 0 || attachments.length > 0));
  const sharedTabs = $derived.by((): SharedTab[] => {
    const rows: SharedTab[] = [];
    if (tab && isReadableUrl(tab.url) && sharing) {
      let name = tab.title.trim();
      if (!name) {
        try {
          const url = new URL(tab.url);
          name = url.host + (url.pathname === '/' ? '' : url.pathname);
        } catch {
          name = tab.url;
        }
      }
      rows.push({ id: 'current', name, url: tab.url, icon: tab.favIconUrl, loading: tab.loading, error: tab.error });
    }
    for (const a of attachments) {
      if (a.kind === 'tab') rows.push({ id: a.id, name: a.name, url: a.url, icon: a.icon, error: a.error });
    }
    return rows;
  });
  const canShare = $derived(Boolean(tab && isReadableUrl(tab.url) && !sharing));
  const hasTabError = $derived(sharedTabs.some((row) => row.error));
  const otherAttachments = $derived(attachments.filter((a) => a.kind !== 'tab'));
  const hasTop = $derived(Boolean(canShare || sharedTabs.length > 0 || picked || otherAttachments.length > 0 || attachError));

  // --- "/" commands and "@" tab mentions: a menu over the token before the caret ---
  const LOCAL_COMMANDS: CommandInfo[] = [{ name: 'new', description: t('Start a new chat'), argumentHint: '' }];
  let caret = $state(0);
  let active = $state(0);
  let dismissed = $state(false);
  let tabs = $state<{ id: number; title: string; url: string; favIconUrl?: string }[]>([]);

  const token = $derived.by(() => {
    const before = draft.slice(0, caret);
    const slash = /^\/(\S*)$/.exec(before);
    if (slash) return { kind: 'command' as const, query: slash[1]!, start: 0 };
    const at = /(?:^|\s)@(\S*)$/.exec(before);
    if (at) return { kind: 'tab' as const, query: at[1]!, start: caret - at[1]!.length - 1 };
    return null;
  });

  const options = $derived.by((): MenuItem[] => {
    if (!token || dismissed) return [];
    const q = token.query.toLowerCase();
    if (token.kind === 'command') {
      return [...LOCAL_COMMANDS, ...commands]
        .filter((c) => c.name.toLowerCase().startsWith(q))
        .slice(0, 8)
        .map((c) => ({
          key: c.name,
          label: `/${c.name}`,
          hint: c.argumentHint ? `${c.argumentHint} ${c.description}` : c.description,
          icon: c.name === 'new' ? ('new' as const) : ('command' as const),
        }));
    }
    return tabs
      .filter((t) => !attachments.some((a) => a.kind === 'tab' && a.url === t.url))
      .filter((t) => (t.title + ' ' + t.url).toLowerCase().includes(q))
      .slice(0, 8)
      .map((t) => ({ key: String(t.id), label: t.title || t.url, iconUrl: t.favIconUrl }));
  });

  $effect(() => {
    // Opening an "@" mention lists the window's readable tabs.
    if (token?.kind !== 'tab') return;
    void chrome.tabs.query({ currentWindow: true }).then((all) => {
      tabs = all.flatMap((t) =>
        t.id !== undefined && isReadableUrl(t.url) ? [{ id: t.id, title: t.title ?? '', url: t.url!, favIconUrl: t.favIconUrl }] : [],
      );
    });
  });

  $effect(() => {
    if (active >= options.length) active = 0;
  });

  function syncCaret() {
    caret = textarea?.selectionStart ?? draft.length;
  }

  function oninput() {
    dismissed = false;
    active = 0;
    syncCaret();
  }

  async function choose(index: number) {
    const item = options[index];
    if (!item || !token) return;
    const rest = draft.slice(caret);
    if (token.kind === 'command') {
      if (item.key === 'new') {
        draft = '';
        onnew();
      } else draft = `/${item.key} ${rest}`;
    } else {
      const tab = tabs.find((t) => String(t.id) === item.key);
      draft = draft.slice(0, token.start) + rest;
      if (tab) await add(attachTab(tab));
    }
    requestAnimationFrame(() => {
      textarea?.focus();
      caret = textarea?.selectionStart ?? 0;
    });
  }

  function useCommand(name: string) {
    const rest = draft.trimStart().replace(/^\/\S*\s*/, '');
    draft = rest ? `/${name} ${rest}` : `/${name} `;
    caret = draft.length;
    requestAnimationFrame(() => {
      textarea?.focus();
      textarea?.setSelectionRange(caret, caret);
    });
  }

  // --- attachments ---
  async function add(pending: Promise<Attachment>) {
    attachError = null;
    if (attachments.length >= MAX_ATTACHMENTS) {
      attachError = t('At most {max} attachments per message.', { max: MAX_ATTACHMENTS });
      return;
    }
    try {
      attachments.push(await pending);
    } catch (err) {
      attachError = err instanceof Error ? err.message : String(err);
    }
  }

  function addFiles(files: Iterable<File>) {
    for (const file of files) void add(attachFile(file));
  }

  function removeAttachment(id: string) {
    attachments = attachments.filter((x) => x.id !== id);
  }

  function fileLabel(name: string) {
    const dot = name.lastIndexOf('.');
    return (dot > 0 ? name.slice(dot + 1) : 'file').toUpperCase().slice(0, 5);
  }

  function formatSize(bytes: number) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;
  }

  function hasFiles(e: DragEvent) {
    return [...(e.dataTransfer?.types ?? [])].includes('Files');
  }

  function ondragenter(e: DragEvent) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth += 1;
    draggingFiles = true;
  }

  function ondragover(e: DragEvent) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
  }

  function ondragleave(e: DragEvent) {
    if (!hasFiles(e)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) draggingFiles = false;
  }

  function ondrop(e: DragEvent) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth = 0;
    draggingFiles = false;
    const files = [...(e.dataTransfer?.files ?? [])];
    if (files.length) addFiles(files);
  }

  function onpaste(e: ClipboardEvent) {
    const files = [...(e.clipboardData?.files ?? [])];
    if (files.length === 0) return;
    e.preventDefault();
    addFiles(files);
  }

  function submit() {
    if (!canSend) return;
    const text = draft.trim();
    const sent = $state.snapshot(attachments);
    if (text.startsWith('/') && sent.some((a) => a.kind === 'image')) {
      attachError = t('Images cannot be sent with a / command.');
      return;
    }
    draft = '';
    attachments = [];
    attachError = null;
    if (text === '/new') return onnew();
    onsend(text, sent);
  }

  function onkeydown(e: KeyboardEvent) {
    if (options.length > 0) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        active = (active + (e.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length;
        return;
      }
      if ((e.key === 'Enter' || e.key === 'Tab') && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        void choose(active);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        dismissed = true;
        return;
      }
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      submit();
    }
  }
</script>

<svelte:window {ondragenter} {ondragover} {ondragleave} {ondrop} />

<!-- The group would draw a dark 3px ring while typing; keep the quiet border instead. -->
<div class="relative" role="presentation">
{#if options.length > 0}
  <ComposerMenu items={options} {active} onselect={(i) => void choose(i)} onhover={(i) => (active = i)} />
{/if}
<InputGroup.Root
  class="rounded-3xl border-composer-border px-3.5 py-2.5 transition-shadow has-[[data-slot=input-group-control]:focus-visible]:[&:not(:has([popover]_[data-slot=input-group-control]:focus-visible))]:border-composer-border has-[[data-slot=input-group-control]:focus-visible]:[&:not(:has([popover]_[data-slot=input-group-control]:focus-visible))]:ring-0 {draggingFiles ? 'bg-subtle shadow-composer-focus' : 'bg-background shadow-composer dark:bg-background focus-within:shadow-composer-focus'}"
>
  {#if hasTop}
  <InputGroup.Addon align="block-start" class="flex-col items-stretch gap-2 p-0 pb-2">
    <SharedTabs
      tabs={sharedTabs}
      {canShare}
      onremove={(id) => {
        if (id === 'current') onstopsharing();
        else attachments = attachments.filter((x) => x.id !== id);
      }}
      {onshare}
    />
    {#if hasTabError}
      <p class="px-1 text-xs text-destructive" role="status">{t('This page is showing a browser error page. Reload it to read its content.')}</p>
    {/if}
    {#if picked}
      <Badge
        variant="outline"
        class={picked.preview
          ? 'h-auto min-h-12 w-full justify-start gap-2.5 rounded-xl bg-background p-1 pr-1.5 text-sm font-normal'
          : 'h-8 w-full justify-start gap-2 rounded-full bg-background pr-1.5 pl-3 text-sm font-normal'}
        title={picked.text}
      >
        {#if picked.preview}
          <img class="max-h-10 max-w-24 shrink-0 rounded-lg object-contain" src={picked.preview} alt="" />
        {:else}
          <SquareDashedMousePointer class="size-4 shrink-0 text-muted-foreground" />
        {/if}
        <span class="min-w-0 flex-1 truncate"><code class="font-code">{picked.tag}</code> {picked.text || picked.selector}</span>
        <Button variant="ghost" size="icon-xs" class="shrink-0 rounded-full text-muted-foreground" aria-label={t('Remove the selected element')} onclick={onclearpicked}>
          <X />
        </Button>
      </Badge>
    {/if}
    {#if otherAttachments.length > 0}
      <div class="flex flex-wrap items-start gap-1.5">
        {#each otherAttachments as a (a.id)}
          {#if a.kind === 'image'}
            <div class="relative size-13 shrink-0 overflow-hidden rounded-sm border border-border bg-card" title={a.name}>
              <img class="size-full object-cover" src={a.preview} alt={a.name} />
              <Button
                variant="ghost"
                size="icon-xs"
                class="absolute top-0.5 right-0.5 size-4.5 rounded-full border border-border bg-card p-0 text-muted-foreground"
                aria-label={t('Remove {name}', { name: a.name })}
                onclick={() => removeAttachment(a.id)}
              >
                <X class="size-2.5" />
              </Button>
            </div>
          {:else}
            <div class="flex h-13 w-42 max-w-full min-w-0 items-stretch overflow-hidden rounded-sm border border-border bg-card" title={a.name}>
              <span class="grid w-11 shrink-0 place-items-center bg-muted text-xs font-semibold tracking-wide text-muted-foreground" aria-hidden="true">{fileLabel(a.name)}</span>
              <span class="flex min-w-0 flex-1 flex-col justify-center px-2">
                <span class="truncate text-xs leading-snug font-medium">{a.name}</span>
                <span class="truncate text-xs leading-snug text-muted-foreground">{formatSize(a.size)}</span>
              </span>
              <Button
                variant="ghost"
                size="icon-xs"
                class="mr-1 shrink-0 self-center rounded-full text-muted-foreground"
                aria-label={t('Remove {name}', { name: a.name })}
                onclick={() => removeAttachment(a.id)}
              >
                <X />
              </Button>
            </div>
          {/if}
        {/each}
      </div>
    {/if}
    {#if attachError}
      <p class="px-1 text-xs text-destructive" role="alert">{attachError}</p>
    {/if}
  </InputGroup.Addon>
  {/if}
  <InputGroup.Textarea
    class="field-sizing-content max-h-30 min-h-5 p-0 text-sm leading-normal"
    rows={1}
    bind:value={draft}
    bind:ref={textarea}
    placeholder={disabled ? t('Waiting for the host…') : busy ? t('Queue a message to run next…') : t('Ask your local agent…')}
    {onkeydown}
    {oninput}
    {onpaste}
    onkeyup={syncCaret}
    onclick={syncCaret}
  />
  <InputGroup.Addon align="block-end" class="justify-between p-0 pt-1.5">
    <div class="flex items-center gap-0.5">
      <ComposerPlus
        {sharing}
        {commands}
        {attachments}
        onshare={onshare}
        onstopsharing={onstopsharing}
        onattach={(item) => void add(attachTab(item))}
        ondetach={(id) => (attachments = attachments.filter((x) => x.id !== id))}
        oncommand={useCommand}
        onnew={() => {
          draft = '';
          attachments = [];
          attachError = null;
          onnew();
        }}
      />
      <InputGroup.Button size="icon-sm" variant="ghost" class="rounded-full text-muted-foreground" aria-label={t('Attach files')} title={t('Attach images or text files')} onclick={() => fileInput?.click()}>
        <Paperclip class="size-4.5" strokeWidth={1.8} />
      </InputGroup.Button>
      <input
        bind:this={fileInput}
        type="file"
        multiple
        hidden
        onchange={(e) => {
          addFiles(e.currentTarget.files ?? []);
          e.currentTarget.value = '';
        }}
      />
      {#if tab && isReadableUrl(tab.url) && !tab.error}
        <InputGroup.Button
          size="icon-sm"
          variant="ghost"
          class="rounded-full text-muted-foreground {picking ? 'bg-accent text-foreground' : ''}"
          aria-pressed={picking}
          aria-label={picking ? t('Confirm selection') : t('Select an element on the page')}
          title={picking ? t('Press Enter to confirm or Esc to cancel') : t('Select an element on the page')}
          onclick={picking ? onconfirmpick : onpick}
        >
          <SquareDashedMousePointer class="size-4.5" strokeWidth={1.8} />
        </InputGroup.Button>
      {/if}
    </div>
    <div class="flex min-w-0 items-center gap-1">
      {@render tools?.()}
    {#if busy && !canSend}
      <InputGroup.Button size="icon-sm" variant="default" class="size-7.5 rounded-full p-0" aria-label={t('Stop')} title={t('Stop')} onclick={oncancel}>
        <Square class="size-4 fill-current" />
      </InputGroup.Button>
    {:else}
      <!-- aria-disabled, not disabled: a disabled control inside the group would grey the whole composer. -->
      <InputGroup.Button
        size="icon-sm"
        variant="default"
        class="size-7.5 rounded-full p-0 hover:-translate-y-px active:translate-y-0 active:scale-96 aria-disabled:pointer-events-none aria-disabled:bg-send-standby aria-disabled:text-send-standby-mark"
        aria-label={busy ? t('Queue') : t('Send')}
        title={busy ? t('Queue for after this run') : t('Send')}
        aria-disabled={!canSend}
        onclick={submit}
      >
        <ArrowUp class="size-4.5" strokeWidth={1.8} />
      </InputGroup.Button>
    {/if}
    </div>
  </InputGroup.Addon>
</InputGroup.Root>
</div>
