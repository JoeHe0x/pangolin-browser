<script lang="ts">
  import { t } from '../i18n.svelte';
  import ArrowUp from '@lucide/svelte/icons/arrow-up';
  import SquareDashedMousePointer from '@lucide/svelte/icons/square-dashed-mouse-pointer';
  import Square from '@lucide/svelte/icons/square';
  import FileText from '@lucide/svelte/icons/file-text';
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
    oncancelpick,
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
    oncancelpick: () => void;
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
      rows.push({ id: 'current', name, url: tab.url, icon: tab.favIconUrl, loading: tab.loading });
    }
    for (const a of attachments) {
      if (a.kind === 'tab') rows.push({ id: a.id, name: a.name, url: a.url, icon: a.icon });
    }
    return rows;
  });
  const canShare = $derived(Boolean(tab && isReadableUrl(tab.url) && !sharing));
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

  function onpaste(e: ClipboardEvent) {
    const files = [...(e.clipboardData?.files ?? [])];
    if (files.length === 0) return;
    e.preventDefault();
    addFiles(files);
  }

  function ondrop(e: DragEvent) {
    if (!e.dataTransfer?.files.length) return;
    e.preventDefault();
    addFiles(e.dataTransfer.files);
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

<!-- The group would draw a dark 3px ring while typing; keep the quiet border instead. -->
<div class="relative" role="presentation" ondragover={(e) => e.preventDefault()} {ondrop}>
{#if options.length > 0}
  <ComposerMenu items={options} {active} onselect={(i) => void choose(i)} onhover={(i) => (active = i)} />
{/if}
<InputGroup.Root
  class="rounded-3xl border-composer-border bg-background px-3.5 py-2.5 dark:bg-background shadow-composer transition-shadow focus-within:shadow-composer-focus has-[[data-slot=input-group-control]:focus-visible]:[&:not(:has([popover]_[data-slot=input-group-control]:focus-visible))]:border-composer-border has-[[data-slot=input-group-control]:focus-visible]:[&:not(:has([popover]_[data-slot=input-group-control]:focus-visible))]:ring-0"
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
      <div class="flex flex-wrap gap-2">
        {#each otherAttachments as a (a.id)}
          <Badge variant="outline" class="h-8 max-w-full gap-1.5 bg-background pr-1 pl-2 text-sm font-normal" title={a.name}>
            {#if a.kind === 'image'}
              <img class="size-5 shrink-0 rounded-sm object-cover" src={a.preview} alt="" />
            {:else}
              <FileText class="size-4 shrink-0 text-muted-foreground" />
            {/if}
            <span class="min-w-0 truncate">{a.name}</span>
            <Button variant="ghost" size="icon-xs" class="shrink-0 rounded-full text-muted-foreground" aria-label={t('Remove {name}', { name: a.name })} onclick={() => (attachments = attachments.filter((x) => x.id !== a.id))}>
              <X />
            </Button>
          </Badge>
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
      <InputGroup.Button size="icon-sm" variant="secondary" class="rounded-full text-muted-foreground" aria-label={t('Attach files')} title={t('Attach images or text files')} onclick={() => fileInput?.click()}>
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
      {#if tab && isReadableUrl(tab.url)}
        <InputGroup.Button
          size="icon-sm"
          variant="ghost"
          class="rounded-full text-muted-foreground {picking ? 'bg-accent text-foreground' : ''}"
          aria-pressed={picking}
          aria-label={picking ? t('Cancel selecting an element') : t('Select an element on the page')}
          title={picking ? t('Click an element on the page. Esc to cancel.') : t('Select an element on the page')}
          onclick={picking ? oncancelpick : onpick}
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
