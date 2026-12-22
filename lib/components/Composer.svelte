<script lang="ts">
  import { t } from '../i18n.svelte';
  import ArrowUp from '@lucide/svelte/icons/arrow-up';
  import Box from '@lucide/svelte/icons/box';
  import SquareDashedMousePointer from '@lucide/svelte/icons/square-dashed-mouse-pointer';
  import Square from '@lucide/svelte/icons/square';
  import FileText from '@lucide/svelte/icons/file-text';
  import Paperclip from '@lucide/svelte/icons/paperclip';
  import Send from '@lucide/svelte/icons/send';
  import Upload from '@lucide/svelte/icons/upload';
  import Check from '@lucide/svelte/icons/check';
  import X from '@lucide/svelte/icons/x';
  import type { Snippet } from 'svelte';
  import type { PickedElement } from '../element-picker';
  import { attachFile, attachTab, MAX_ATTACHMENTS, type Attachment } from '../attachments';
  import type { PageTab } from '../host.svelte';
  import { commandKind, type CommandInfo, type CommandKind, type ContextUsage } from '../protocol';
  import { isReadableUrl } from '../page-tools';
  import { queryBrowserTabs } from '../ui-mode';
  import { chipOut } from '../motion';
  import * as AttachmentUI from '@/lib/components/ui/attachment';
  import { Badge } from '@/lib/components/ui/badge';
  import { Button } from '@/lib/components/ui/button';
  import * as InputGroup from '@/lib/components/ui/input-group';
  import ComposerMenu, { MENU_ID, optionId, type MenuItem } from './ComposerMenu.svelte';
  import ComposerPlus from './ComposerPlus.svelte';
  import ContextRing from './ContextRing.svelte';
  import Hint from './Hint.svelte';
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
    contextUsage,
    onsend,
    onnew,
    oncancel,
    onstopsharing,
    onshare,
    tools,
    leftTools,
  }: {
    busy: boolean;
    disabled: boolean;
    tab: PageTab | null;
    sharing: boolean;
    picked: PickedElement[];
    picking: boolean;
    onpick: () => void;
    oncancelpick: () => void;
    onclearpicked: (index: number) => void;
    commands: CommandInfo[];
    contextUsage: ContextUsage | null;
    onsend: (text: string, attachments: Attachment[]) => void;
    onnew: () => void;
    oncancel: () => void;
    onstopsharing: () => void;
    onshare: () => void;
    /** Controls on the left of the send button (model picker, later the element picker). */
    tools?: Snippet;
    /** Controls in the bottom-left row after the attach and pick buttons (permission mode). */
    leftTools?: Snippet;
  } = $props();

  let draft = $state('');
  let attachments = $state<Attachment[]>([]);
  let pendingAttachments = 0;
  let attachError = $state<string | null>(null);
  let textarea = $state<HTMLTextAreaElement | null>(null);
  let fileInput = $state<HTMLInputElement | null>(null);
  let dragDepth = 0;
  let draggingFiles = $state(false);
  let draggingOver = $state(false);
  let dropped = $state(false);
  let overDepth = 0;
  let doneTimer: ReturnType<typeof setTimeout> | undefined;
  let plane = $state(0);
  let planeTimer: ReturnType<typeof setTimeout> | undefined;
  let selectedCommand = $state<CommandInfo | null>(null);
  const canSend = $derived(!disabled && (draft.trim().length > 0 || attachments.length > 0 || selectedCommand !== null));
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
      rows.push({ id: 'current', name, url: tab.url, icon: tab.favIconUrl, error: tab.error });
    }
    for (const a of attachments) {
      if (a.kind === 'tab') rows.push({ id: a.id, name: a.name, url: a.url, icon: a.icon, error: a.error });
    }
    return rows;
  });
  const canShare = $derived(Boolean(tab && isReadableUrl(tab.url) && !sharing));
  const otherAttachments = $derived(attachments.filter((a) => a.kind !== 'tab'));
  const hasTop = $derived(
    Boolean(selectedCommand || canShare || sharedTabs.length > 0 || picked.length > 0 || otherAttachments.length > 0 || attachError),
  );

  // --- "/" commands and "@" tab mentions: a menu over the token before the caret ---
  const LOCAL_COMMANDS: CommandInfo[] = [{ name: 'new', description: t('Start a new chat'), argumentHint: '' }];
  const KIND_LABEL: Record<CommandKind, string> = {
    skill: 'Skill',
    mcp: 'MCP',
    plugin: 'Plugin',
    builtin: 'Built-in',
  };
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
          description: c.description,
          meta: c.name === 'new' ? undefined : kindLabel(c),
          icon: c.name === 'new' ? ('new' as const) : ('skill' as const),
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
    void queryBrowserTabs().then((all) => {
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

  function kindLabel(command: CommandInfo) {
    return t(KIND_LABEL[commandKind(command)]);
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
        reset();
        onnew();
      } else {
        const command = commands.find((c) => c.name === item.key);
        if (command) {
          selectedCommand = command;
          draft = rest.trimStart();
          caret = draft.length;
        }
      }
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
    const command = commands.find((c) => c.name === name);
    if (!command) return;
    const rest = draft.trimStart().replace(/^\/\S*\s*/, '');
    selectedCommand = command;
    draft = rest;
    caret = draft.length;
    requestAnimationFrame(() => {
      textarea?.focus();
      textarea?.setSelectionRange(draft.length, draft.length);
    });
  }

  /** Empty the draft and attachments; the panel header's New chat calls this too. */
  export function reset() {
    draft = '';
    selectedCommand = null;
    attachments = [];
    attachError = null;
  }

  /** Move keyboard focus into the message input. */
  export function focus() {
    textarea?.focus({ preventScroll: true });
  }

  // --- the draft is shared by every chat window (each tab's floating window is its own page) ---
  // Session storage lives in memory and is gone when the browser closes. `by` skips our own echoes, which could
  // arrive after newer keystrokes; `draftSynced` keeps a draft taken from another window from being written back.
  const DRAFT_KEY = 'pangolin.draft';
  type SharedDraft = { by: string; text: string; command: CommandInfo | null };
  const draftWriter = crypto.randomUUID();
  const draftKey = (text: string, command: CommandInfo | null) => JSON.stringify([text, command?.name ?? null]);
  let draftReady = false;
  let draftSynced = draftKey('', null);

  function takeDraft(value: SharedDraft | undefined) {
    if (!value || value.by === draftWriter) return;
    draftSynced = draftKey(value.text, value.command);
    draft = value.text;
    selectedCommand = value.command;
  }

  $effect(() => {
    const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'session' && DRAFT_KEY in changes) takeDraft(changes[DRAFT_KEY]?.newValue as SharedDraft | undefined);
    };
    chrome.storage.onChanged.addListener(onChanged);
    void chrome.storage.session.get(DRAFT_KEY).then((r) => {
      takeDraft(r[DRAFT_KEY] as SharedDraft | undefined);
      draftReady = true;
    });
    return () => chrome.storage.onChanged.removeListener(onChanged);
  });

  $effect(() => {
    const value: SharedDraft = { by: draftWriter, text: draft, command: $state.snapshot(selectedCommand) };
    const key = draftKey(value.text, value.command);
    if (!draftReady || key === draftSynced) return;
    const timer = setTimeout(() => {
      draftSynced = key;
      if (chrome.runtime?.id) void chrome.storage.session.set({ [DRAFT_KEY]: value });
    }, 100);
    return () => clearTimeout(timer);
  });

  // --- attachments ---
  // The notice is advice, not a state: let it go away on its own.
  $effect(() => {
    if (!attachError) return;
    const timer = setTimeout(() => (attachError = null), 8000);
    return () => clearTimeout(timer);
  });

  async function add(pending: Promise<Attachment>) {
    attachError = null;
    if (attachments.length + pendingAttachments >= MAX_ATTACHMENTS) {
      attachError = t('At most {max} attachments per message.', { max: MAX_ATTACHMENTS });
      return;
    }
    pendingAttachments += 1;
    try {
      attachments.push(await pending);
    } catch (err) {
      attachError = err instanceof Error ? err.message : String(err);
    } finally {
      pendingAttachments -= 1;
    }
  }

  function addFiles(files: Iterable<File>) {
    for (const file of files) void add(attachFile(file));
  }

  function removeAttachment(id: string) {
    attachments = attachments.filter((x) => x.id !== id);
  }

  /** Launch the paper plane once the message is on its way (DawnUI Paper Plane). */
  function launchPlane() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    clearTimeout(planeTimer);
    plane += 1;
    planeTimer = setTimeout(() => (plane = 0), 640);
  }

  $effect(() => () => {
    clearTimeout(planeTimer);
    clearTimeout(doneTimer);
  });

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
    if (dropped) {
      dropped = false;
      clearTimeout(doneTimer);
    }
  }

  function ondragover(e: DragEvent) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
  }

  function ondragleave() {
    if (dragDepth === 0) return;
    dragDepth -= 1;
    if (dragDepth === 0) {
      draggingFiles = false;
      draggingOver = false;
      overDepth = 0;
    }
  }

  function ondrop(e: DragEvent) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth = 0;
    draggingFiles = false;
    draggingOver = false;
    overDepth = 0;
    const files = [...(e.dataTransfer?.files ?? [])];
    if (!files.length) return;
    addFiles(files);
    // Hold the drop zone in its settled state while the attachments are added.
    dropped = true;
    clearTimeout(doneTimer);
    doneTimer = setTimeout(() => (dropped = false), 900);
  }

  function onframeenter(e: DragEvent) {
    if (!hasFiles(e)) return;
    overDepth += 1;
    draggingOver = true;
  }

  function onframeleave() {
    overDepth = Math.max(0, overDepth - 1);
    if (overDepth === 0) draggingOver = false;
  }

  function onframedrop() {
    overDepth = 0;
    draggingOver = false;
  }

  function onpaste(e: ClipboardEvent) {
    const files = [...(e.clipboardData?.files ?? [])];
    if (files.length === 0) return;
    e.preventDefault();
    addFiles(files);
  }

  function submit() {
    if (!canSend) return;
    const body = draft.trim();
    const text = selectedCommand ? `/${selectedCommand.name}${body ? ` ${body}` : ''}` : body;
    const sent = $state.snapshot(attachments);
    if (text.startsWith('/') && sent.some((a) => a.kind === 'image')) {
      attachError = t('Images cannot be sent with a / command.');
      return;
    }
    reset();
    launchPlane();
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
<div
  class="composer-frame relative rounded-3xl p-px"
  role="presentation"
  ondragenter={onframeenter}
  ondragleave={onframeleave}
  ondrop={onframedrop}
>
{#if options.length > 0}
  <ComposerMenu items={options} {active} query={token?.query ?? ''} onselect={(i) => void choose(i)} onhover={(i) => (active = i)} />
{/if}
<InputGroup.Root
  class="rounded-3xl border-transparent px-3.5 py-2.5 transition-shadow has-[[data-slot=input-group-control]:focus-visible]:[&:not(:has([popover]_[data-slot=input-group-control]:focus-visible))]:border-composer-border has-[[data-slot=input-group-control]:focus-visible]:[&:not(:has([popover]_[data-slot=input-group-control]:focus-visible))]:ring-0 {draggingFiles ? 'bg-subtle shadow-composer-focus' : 'bg-background shadow-composer dark:bg-background focus-within:shadow-composer-focus'}"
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
    {#if selectedCommand}
      <div class="w-full" out:chipOut>
        <Badge
          variant="outline"
          class="h-8 max-w-full justify-start gap-2 rounded-full border-border bg-subtle pr-1 pl-2.5 text-sm font-normal"
        >
          <Box class="shrink-0 text-muted-foreground" strokeWidth={1.8} />
          <span class="min-w-0 flex-1 truncate font-code text-foreground">/{selectedCommand.name}</span>
          <span class="shrink-0 text-xs text-muted-foreground">{kindLabel(selectedCommand)}</span>
          <Button
            variant="ghost"
            size="icon-xs"
            class="shrink-0 rounded-full text-muted-foreground"
            aria-label={t('Remove {name}', { name: `/${selectedCommand.name}` })}
            onclick={() => {
              selectedCommand = null;
              requestAnimationFrame(() => textarea?.focus());
            }}
          >
            <X />
          </Button>
        </Badge>
      </div>
    {/if}
    {#if picked.length > 0 || otherAttachments.length > 0}
      <div class="flex flex-wrap items-center gap-1.5">
        {#each picked as el, i (el)}
          <span class="inline-flex min-w-0 max-w-full" out:chipOut>
            {#if el.visual && el.preview}
              <Hint content={el.text}>
                <AttachmentUI.Root size="xs" class="max-w-32 min-w-0 border-border">
                  <AttachmentUI.Media variant="image" class="size-10">
                    <img src={el.preview} alt="" />
                  </AttachmentUI.Media>
                  <AttachmentUI.Content>
                    <AttachmentUI.Title>{el.text || t('Selected element')}</AttachmentUI.Title>
                  </AttachmentUI.Content>
                  <AttachmentUI.Actions>
                    <AttachmentUI.Action aria-label={t('Remove the selected element')} onclick={() => onclearpicked(i)}>
                      <X />
                    </AttachmentUI.Action>
                  </AttachmentUI.Actions>
                </AttachmentUI.Root>
              </Hint>
            {:else}
              <Hint content={el.text}>
                <Badge
                  variant="outline"
                  class="h-8 max-w-32 justify-start gap-2 rounded-full bg-background pr-1.5 pl-3 text-sm font-normal"
                >
                  <SquareDashedMousePointer class="size-4 shrink-0 text-muted-foreground" />
                  <span class="min-w-0 flex-1 truncate">{el.text || t('Selected element')}</span>
                  <Button variant="ghost" size="icon-xs" class="shrink-0 rounded-full text-muted-foreground" aria-label={t('Remove the selected element')} onclick={() => onclearpicked(i)}>
                    <X />
                  </Button>
                </Badge>
              </Hint>
            {/if}
          </span>
        {/each}
        {#each otherAttachments as a (a.id)}
          <span class="inline-flex min-w-0 max-w-full" out:chipOut>
            <Hint content={a.kind === 'file' ? `${a.name} · ${formatSize(a.size)}` : a.name}>
              <AttachmentUI.Root size="xs" class="max-w-32 min-w-0 border-border">
                {#if a.kind === 'image'}
                  <AttachmentUI.Media variant="image" class="size-10">
                    <img src={a.preview} alt={a.name} />
                  </AttachmentUI.Media>
                {:else}
                  <AttachmentUI.Media class="size-10"><FileText /></AttachmentUI.Media>
                {/if}
                <AttachmentUI.Content>
                  <AttachmentUI.Title>{a.name}</AttachmentUI.Title>
                </AttachmentUI.Content>
                <AttachmentUI.Actions>
                  <AttachmentUI.Action aria-label={t('Remove {name}', { name: a.name })} onclick={() => removeAttachment(a.id)}>
                    <X />
                  </AttachmentUI.Action>
                </AttachmentUI.Actions>
              </AttachmentUI.Root>
            </Hint>
          </span>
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
    aria-label={t('Message')}
    role="combobox"
    aria-haspopup="listbox"
    aria-autocomplete="list"
    aria-expanded={options.length > 0}
    aria-controls={options.length > 0 ? MENU_ID : undefined}
    aria-activedescendant={options.length > 0 ? optionId(active) : undefined}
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
    <div class="flex min-w-0 items-center">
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
          reset();
          onnew();
        }}
      />
      <Hint content={t('Attach images or text files')}>
        <InputGroup.Button size="icon-sm" variant="ghost" class="rounded-full text-muted-foreground" aria-label={t('Attach files')} onclick={() => fileInput?.click()}>
          <Paperclip class="size-4.5" strokeWidth={1.8} />
        </InputGroup.Button>
      </Hint>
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
        <Hint content={picking ? t('Click one or more elements, adjust with the toolbar, confirm to add, or Esc to cancel') : t('Select an element on the page')}>
          <InputGroup.Button
            size="icon-sm"
            variant="ghost"
            class="rounded-full text-muted-foreground {picking ? 'bg-accent text-foreground' : ''}"
            aria-pressed={picking}
            aria-label={picking ? t('Cancel selection') : t('Select an element on the page')}
            onclick={picking ? oncancelpick : onpick}
          >
            <SquareDashedMousePointer class="size-4.5" strokeWidth={1.8} />
          </InputGroup.Button>
        </Hint>
      {/if}
      {@render leftTools?.()}
    </div>
    <div class="flex min-w-0 items-center gap-1">
      {@render tools?.()}
      <ContextRing usage={contextUsage} />
    <span class="relative inline-flex">
    {#if busy && !canSend}
      <Hint content={t('Stop')}>
        <InputGroup.Button size="icon-sm" variant="default" class="size-7.5 rounded-full p-0" aria-label={t('Stop')} onclick={oncancel}>
          <Square class="size-4 fill-current" />
        </InputGroup.Button>
      </Hint>
    {:else}
      <!-- aria-disabled, not disabled: a disabled control inside the group would grey the whole composer. -->
      <Hint content={busy ? t('Queue for after this run') : t('Send')}>
        <InputGroup.Button
          size="icon-sm"
          variant="default"
          class="group/send size-7.5 rounded-full p-0 duration-300 ease-spring hover:-translate-y-px active:translate-y-0 active:scale-90 active:duration-75 aria-disabled:pointer-events-none aria-disabled:bg-send-standby aria-disabled:text-send-standby-mark"
          aria-label={busy ? t('Queue') : t('Send')}
          aria-disabled={!canSend}
          onclick={submit}
        >
          <ArrowUp class="size-4.5 transition-transform duration-300 ease-spring group-active/send:-translate-y-1 group-active/send:scale-110" strokeWidth={1.8} />
        </InputGroup.Button>
      </Hint>
    {/if}
    {#if plane}
      {#key plane}
        <Send class="send-plane" strokeWidth={1.8} aria-hidden="true" />
      {/key}
    {/if}
    </span>
    </div>
  </InputGroup.Addon>
</InputGroup.Root>
{#if draggingFiles || dropped}
  <!-- Drop zone: the dashed frame marches slowly while a file is in the window, faster over the composer. -->
  <div
    aria-hidden="true"
    class="pointer-events-none absolute inset-0 z-20 flex items-center justify-center gap-2 rounded-3xl bg-background/80 backdrop-blur-sm {dropped
      ? 'drop-done text-success'
      : draggingOver
        ? 'text-foreground'
        : 'text-muted-foreground'}"
  >
    <svg class="absolute inset-0 size-full" aria-hidden="true">
      <rect
        x="0.75"
        y="0.75"
        width="calc(100% - 1.5px)"
        height="calc(100% - 1.5px)"
        rx="27.25"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-dasharray="7 6"
        class={dropped ? 'drop-ants-done' : draggingOver ? 'drop-ants-fast' : 'drop-ants'}
      />
    </svg>
    {#if dropped}
      <Check class="size-4.5" strokeWidth={2.2} />
      <span class="text-xs font-medium">{t('Files added')}</span>
    {:else}
      <Upload class="size-4.5" strokeWidth={1.8} />
      <span class="text-xs font-medium">{draggingOver ? t('Release to attach') : t('Drop files to attach')}</span>
    {/if}
  </div>
{/if}
</div>
