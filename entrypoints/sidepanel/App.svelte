<script lang="ts">
  import { t } from '../../lib/i18n.svelte';
  import Blocks from '@lucide/svelte/icons/blocks';
  import Info from '@lucide/svelte/icons/info';
  import Plus from '@lucide/svelte/icons/plus';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import X from '@lucide/svelte/icons/x';
  import { Button } from '@/lib/components/ui/button';
  import { onMount } from 'svelte';
  import * as MessageScroller from '@/lib/components/ui/message-scroller';
  import Diagnostics from '../../lib/components/Diagnostics.svelte';
  import BackToTop from '../../lib/components/BackToTop.svelte';
  import Composer from '../../lib/components/Composer.svelte';
  import ConfigPage from '../../lib/components/ConfigPage.svelte';
  import ErrorNotice from '../../lib/components/ErrorNotice.svelte';
  import FindBar from '../../lib/components/FindBar.svelte';
  import Hint from '../../lib/components/Hint.svelte';
  import ModelPicker from '../../lib/components/ModelPicker.svelte';
  import NewMessagesPill from '../../lib/components/NewMessagesPill.svelte';
  import PageSuggestions from '../../lib/components/PageSuggestions.svelte';
  import PermissionCard from '../../lib/components/PermissionCard.svelte';
  import PermissionModePicker from '../../lib/components/PermissionModePicker.svelte';
  import QuestionCard from '../../lib/components/QuestionCard.svelte';
  import Turn from '../../lib/components/Turn.svelte';
  import QueuedMessages from '../../lib/components/QueuedMessages.svelte';
  import ProjectPicker from '../../lib/components/ProjectPicker.svelte';
  import ScrollbarOverlay from '../../lib/components/ScrollbarOverlay.svelte';
  import SessionList from '../../lib/components/SessionList.svelte';
  import { Skeleton } from '@/lib/components/ui/skeleton';
  import * as Tooltip from '@/lib/components/ui/tooltip';
  import WarningIcon from '../../lib/components/WarningIcon.svelte';
  import Welcome from '../../lib/components/Welcome.svelte';
  import type { Attachment } from '../../lib/attachments';
  import { HostConnection } from '../../lib/host.svelte';
  import { groupTurns } from '../../lib/turns';
  import { CHAT_ACTIVITY_KEY, CHAT_BUSY, FLOATING_ACTION, FLOATING_INBOX_KEY, FLOATING_READY, FOCUS_FLOATING, getUiMode, HOST_STATUS_KEY, OPEN_FLOATING_SETTINGS, TOGGLE_FLOATING, type ChatActivity, type FloatingAction, type FloatingInbox } from '../../lib/ui-mode';

  // The standalone window (opened by background.ts with this hash) shows the version in its system title bar.
  if (window.top === window && location.hash === '#window') document.title = `Pangolin v${chrome.runtime.getManifest().version}`;

  const host = new HostConnection();
  const ready = $derived(host.status === 'ready');
  const landing = $derived(host.messages.length === 0 && !host.error && !host.loadingSession);
  const turns = $derived(groupTurns(host.messages, host.busy));
  const resumable = $derived(
    !!host.interrupted &&
      !host.loadingSession &&
      (host.interrupted.sessionId === undefined || host.interrupted.sessionId === host.currentSessionId) &&
      (!!host.interrupted.text || !!host.interrupted.sessionId || host.messages.some((m) => m.role === 'user')),
  );

  // Changes whenever the transcript grows, so find and the "New messages" pill can follow a streaming reply.
  const contentVersion = $derived.by(() => {
    const last = host.messages.at(-1);
    return `${host.messages.length}:${last && 'text' in last ? last.text.length : 0}`;
  });
  let finding = $state(false);
  let transcript = $state<HTMLElement | null>(null);
  let viewport = $state<HTMLElement | null>(null);
  let composer = $state<ReturnType<typeof Composer> | null>(null);
  let showConfig = $state(false);
  let settingsOpen = $state(false);
  let historyOpen = $state(false);
  let fullAccessNotice = $state(false);
  let noticeTimer: ReturnType<typeof setTimeout> | undefined;

  onMount(() => host.connect());

  // In floating mode the side panel only exists to stand in for the floating window on pages that can't show it (new
  // tab, chrome://, the Web Store, file://). It says so, and is closed once the user is back on a page that can, but
  // not in the middle of a reply.
  let standIn = $state(false);
  onMount(() => {
    if (window.top !== window || location.hash === '#window') return;
    void getUiMode().then((mode) => (standIn = mode === 'floating'));
    const onmessage = (msg: unknown, _sender: chrome.runtime.MessageSender, sendResponse: (busy: boolean) => void) => {
      if ((msg as { type?: string } | null)?.type === CHAT_BUSY) sendResponse(host.busy || !!host.permission || !!host.question);
    };
    chrome.runtime.onMessage.addListener(onmessage);
    return () => chrome.runtime.onMessage.removeListener(onmessage);
  });

  function newChat() {
    host.newChat();
    composer?.reset();
  }

  // Full access stays visible on the permission trigger; the detailed warning is only a brief notice when selected.
  function choosePermissionMode(mode: Parameters<typeof host.setPermissionMode>[0]) {
    host.setPermissionMode(mode);
    clearTimeout(noticeTimer);
    fullAccessNotice = mode === 'bypassPermissions';
    if (fullAccessNotice) noticeTimer = setTimeout(() => (fullAccessNotice = false), 3000);
  }

  $effect(() => {
    if (host.permissionMode !== 'bypassPermissions') fullAccessNotice = false;
  });

  // Inside the floating window's iframe, the page-side ask bar hands its text over through storage; send it once connected.
  const frameId = window.top !== window ? location.hash.slice(1) : '';
  onMount(() => {
    if (!frameId) return;
    const onmessage = (event: MessageEvent) => {
      if (event.source !== window.parent) return;
      const message = event.data as { type?: string; frameId?: string } | null;
      if (message?.type === FOCUS_FLOATING && message.frameId === frameId) composer?.focus();
      if (message?.type === OPEN_FLOATING_SETTINGS && message.frameId === frameId) {
        showConfig = false; // the menu is in the chat header, which the extensions page replaces
        settingsOpen = true;
      }
      if (message?.type === FLOATING_ACTION && message.frameId === frameId) {
        const action = (message as { action?: FloatingAction }).action;
        if (action === 'extensions') showConfig = true;
        else if (action === 'history') historyOpen = true;
        else if (action === 'new' && !landing) newChat();
      }
    };
    window.addEventListener('message', onmessage);
    window.parent.postMessage({ type: FLOATING_READY }, '*');
    return () => window.removeEventListener('message', onmessage);
  });
  let inbox = $state<string[]>([]);
  $effect(() => {
    if (frameId) void chrome.storage.local.set({ [HOST_STATUS_KEY]: host.status });
  });
  // The floating logo shows when the chat is waiting for the user, or has finished a reply, while its window is closed. Only the leader
  // writes it, so the tabs' copies of the chat don't race each other.
  let activity: ChatActivity | 'idle' | undefined;
  $effect(() => {
    const next = host.permission || host.question ? 'waiting' : host.busy ? 'busy' : 'idle';
    const was = activity;
    activity = next;
    if (!frameId || !host.leader || next === was) return;
    if (next !== 'idle') void chrome.storage.local.set({ [CHAT_ACTIVITY_KEY]: next });
    else if (was) void chrome.storage.local.set({ [CHAT_ACTIVITY_KEY]: 'done' });
  });
  // Esc that nothing in the chat used (menus, dialogs, the composer's suggestions and edits all claim theirs) closes
  // the floating window, like its close button.
  onMount(() => {
    if (!frameId) return;
    const onkeydown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.isComposing || e.defaultPrevented) return;
      void chrome.runtime.sendMessage({ type: TOGGLE_FLOATING, open: false, restoreFocus: true }).catch(() => {});
    };
    window.addEventListener('keydown', onkeydown);
    return () => window.removeEventListener('keydown', onkeydown);
  });
  onMount(() => {
    if (!frameId) return;
    let last = 0;
    const take = (v?: FloatingInbox) => {
      if (v?.to === frameId && v.n > last) {
        last = v.n;
        inbox.push(v.text);
      }
    };
    void chrome.storage.local.get(FLOATING_INBOX_KEY).then((r) => take(r[FLOATING_INBOX_KEY] as FloatingInbox | undefined));
    const onChanged = (c: Record<string, chrome.storage.StorageChange>) => take(c[FLOATING_INBOX_KEY]?.newValue as FloatingInbox | undefined);
    chrome.storage.onChanged.addListener(onChanged);
    return () => chrome.storage.onChanged.removeListener(onChanged);
  });
  $effect(() => {
    if (!ready || !inbox.length) return;
    for (const text of inbox.splice(0)) host.send(text);
  });

  $effect(() => {
    if (!host.picking) return;
    // While picking, Esc cancels, even from the composer.
    const onkeydown = (e: KeyboardEvent) => {
      if (e.isComposing || e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      void host.cancelPick();
    };
    window.addEventListener('keydown', onkeydown, true);
    return () => window.removeEventListener('keydown', onkeydown, true);
  });

  function send(text: string, attachments: Attachment[] = []) {
    host.send(text, attachments);
  }
</script>

<svelte:window
  onkeydown={(e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      finding = true;
    }
  }}
/>

<ScrollbarOverlay />

{#if showConfig}
  <Tooltip.Provider delayDuration={400}>
    <ConfigPage {host} onclose={() => (showConfig = false)} />
  </Tooltip.Provider>
{:else}
<Tooltip.Provider delayDuration={400}>
<main class="app-surface flex h-screen flex-col font-ui">
  <header class="relative flex shrink-0 items-center justify-end gap-1 border-b border-border px-3.5 py-0">
    <ProjectPicker
      project={host.project}
      recent={host.recentProjects}
      onchoose={(cwd) => {
        host.chooseProject(cwd);
        composer?.reset();
      }}
      onpick={() => host.pickFolder()}
    />
    <!-- In the floating window the title bar holds these buttons; the menus still open here, anchored to this hidden spot. -->
    <div class={frameId ? 'invisible absolute right-3.5 top-0 flex' : 'contents'}>
      <SessionList
        bind:open={historyOpen}
        sessions={host.sessions}
        loading={!host.sessionsLoaded}
        current={host.currentSessionId}
        onopen={(id) => host.openSession(id)}
        onrename={(id, title) => host.renameSession(id, title)}
        ondelete={(id) => host.deleteSession(id)}
      />
      {#if !frameId}
        <Hint content={t('New chat')}>
          <Button variant="ghost" size="icon" class="text-muted-foreground" aria-label={t('New chat')} disabled={landing} onclick={newChat}>
            <Plus />
          </Button>
        </Hint>
        <Hint content={t('Extensions')}>
          <Button variant="ghost" size="icon" class="text-muted-foreground" aria-label={t('Extensions')} onclick={() => (showConfig = true)}>
            <Blocks />
          </Button>
        </Hint>
      {/if}
      <Diagnostics {host} bind:open={settingsOpen} />
    </div>
  </header>
  <MessageScroller.Provider autoScroll>
    <MessageScroller.Root class="flex-1">
      <MessageScroller.Viewport bind:ref={viewport}>
        <MessageScroller.Content bind:ref={transcript} aria-label={t('Conversation')} aria-busy={host.busy} class="gap-4 px-4 py-4 {finding ? 'find-visible' : ''}">
          {#if host.loadingSession}
            <div class="flex flex-col gap-4 py-2" role="status">
              <span class="sr-only">{t('Loading chat…')}</span>
              <div class="flex justify-end"><Skeleton class="skeleton h-9 w-3/5 animate-none rounded-2xl" /></div>
              <div class="flex flex-col gap-2">
                <Skeleton class="skeleton h-3 w-11/12 animate-none" />
                <Skeleton class="skeleton h-3 w-4/5 animate-none" />
                <Skeleton class="skeleton h-3 w-2/3 animate-none" />
              </div>
              <div class="flex justify-end"><Skeleton class="skeleton h-9 w-2/5 animate-none rounded-2xl" /></div>
              <div class="flex flex-col gap-2">
                <Skeleton class="skeleton h-3 w-10/12 animate-none" />
                <Skeleton class="skeleton h-3 w-3/5 animate-none" />
              </div>
            </div>
          {:else if landing}
            <Welcome />
          {/if}

          {#each turns as turn, i (turn.user)}
            <Turn
              {turn}
              {viewport}
              waiting={(host.permission !== null || host.question !== null) && i === turns.length - 1}
              onedit={host.busy || host.loadingSession ? undefined : (text) => host.edit(turn.user, text)}
              onretry={host.busy || i !== turns.length - 1 ? undefined : () => host.retry(turn.user)}
            />
          {/each}

          {#if host.permission}
            <PermissionCard prompt={host.permission} onanswer={(allow, forChat) => host.answerPermission(allow, forChat)} />
          {/if}
          {#if host.question}
            {#key host.question.requestId}
              <QuestionCard questions={host.question.questions} onanswer={(answers) => host.answerQuestion(answers)} />
            {/key}
          {/if}
          {#if host.error}
            <ErrorNotice message={host.error} />
          {/if}
        </MessageScroller.Content>
      </MessageScroller.Viewport>
      {#if finding}
        <FindBar root={transcript} {viewport} version={contentVersion} onclose={() => (finding = false)} />
      {/if}
      <NewMessagesPill version={contentVersion} count={turns.length} session={host.currentSessionId} />
      <BackToTop hidden={finding} />
      <MessageScroller.Button />
    </MessageScroller.Root>
  </MessageScroller.Provider>

  <footer class="relative shrink-0 px-2.5 pb-2 pt-0">
    {#if host.invalidated}
      <div role="alert" class="mb-2 flex items-start gap-2 rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-xs">
        <RotateCcw class="mt-0.5 size-3.5 shrink-0 text-warning" />
        <p class="min-w-0 flex-1 text-foreground">{t('Pangolin was reloaded. Refresh this page to keep using it.')}</p>
      </div>
    {/if}
    {#if standIn}
      <div role="status" class="mb-2 flex items-start gap-2 rounded-xl border border-border bg-muted px-3 py-2 text-xs">
        <Info class="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
        <p class="min-w-0 flex-1 text-foreground">{t("The floating window can't open on this page (new tab, chrome:// pages, the Web Store, Chrome settings or local files), so Pangolin opened in the side panel instead.")}</p>
      </div>
    {/if}
    {#if resumable}
      <div role="status" class="mb-2 flex items-center gap-2 rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-xs">
        <RotateCcw class="size-3.5 shrink-0 text-warning" />
        <p class="min-w-0 flex-1 text-foreground">{t('The reply was interrupted when the page navigated or closed.')}</p>
        <Button size="sm" variant="secondary" disabled={!ready || host.busy} onclick={() => host.continueInterrupted()}>
          {t('Continue')}
        </Button>
        <Button size="icon-sm" variant="ghost" aria-label={t('Dismiss')} onclick={() => host.dismissInterrupted()}>
          <X />
        </Button>
      </div>
    {/if}
    {#if fullAccessNotice}
      <div class="pointer-events-none absolute inset-x-2.5 bottom-full z-30 mb-2 flex justify-center">
        <div role="alert" class="pill-in flex max-w-sm items-start gap-2 rounded-xl border border-warning/40 bg-popover px-3 py-2 text-xs text-warning shadow-composer">
          <WarningIcon class="mt-0.5 size-4 shrink-0" />
          <p>{t('Full access is on in your Claude Code settings: Claude can run commands, change files and act on pages without asking.')}</p>
        </div>
      </div>
    {/if}
    {#if landing}
      <PageSuggestions tab={host.tab} disabled={!ready} onpick={send} suggest={(tab, avoid) => host.suggest(tab, avoid)} />
    {/if}
    <QueuedMessages queue={host.queue} onremove={(i) => host.removeQueued(i)} onrestore={(i, message) => host.restoreQueued(i, message)} />
    <Composer
      bind:this={composer}
      busy={host.busy}
      disabled={!ready}
      tab={host.tab}
      sharing={host.sharing}
      picked={host.picked}
      picking={host.picking}
      onpick={() => host.startPick()}
      oncancelpick={() => host.cancelPick()}
      onclearpicked={(i) => (host.picked = host.picked.filter((_, j) => j !== i))}
      commands={host.commands}
      contextUsage={host.contextUsage}
      onsend={send}
      onnew={() => host.newChat()}
      oncancel={() => host.cancel()}
      onstopsharing={() => (host.sharing = false)}
      onshare={() => (host.sharing = true)}
    >
      {#snippet leftTools()}
        <PermissionModePicker mode={host.permissionMode} disabled={!ready} onchange={choosePermissionMode} />
      {/snippet}
      {#snippet tools()}
        <ModelPicker
          models={host.models}
          loading={ready && !host.modelsLoaded}
          error={host.modelsError}
          model={host.model}
          effort={host.effort}
          activeModelId={host.activeModelId}
          onmodel={(value) => host.setModel(value)}
          oneffort={(value) => host.setEffort(value)}
        />
      {/snippet}
    </Composer>
  </footer>
</main>
</Tooltip.Provider>
{/if}
