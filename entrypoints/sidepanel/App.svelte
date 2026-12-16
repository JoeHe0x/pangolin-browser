<script lang="ts">
  import Plus from '@lucide/svelte/icons/plus';
  import { Button } from '@/lib/components/ui/button';
  import { onMount } from 'svelte';
  import * as MessageScroller from '@/lib/components/ui/message-scroller';
  import Composer from '../../lib/components/Composer.svelte';
  import ErrorNotice from '../../lib/components/ErrorNotice.svelte';
  import FindBar from '../../lib/components/FindBar.svelte';
  import ModelPicker from '../../lib/components/ModelPicker.svelte';
  import NewMessagesPill from '../../lib/components/NewMessagesPill.svelte';
  import PermissionCard from '../../lib/components/PermissionCard.svelte';
  import Turn from '../../lib/components/Turn.svelte';
  import QueuedMessages from '../../lib/components/QueuedMessages.svelte';
  import SessionList from '../../lib/components/SessionList.svelte';
  import { Spinner } from '@/lib/components/ui/spinner';
  import Welcome from '../../lib/components/Welcome.svelte';
  import type { Attachment } from '../../lib/attachments';
  import { HostConnection } from '../../lib/host.svelte';
  import { groupTurns } from '../../lib/turns';

  const host = new HostConnection();
  const ready = $derived(host.status === 'ready');
  const statusDot = { connecting: 'bg-warning', ready: 'bg-success', disconnected: 'bg-destructive' } as const;
  const turns = $derived(groupTurns(host.messages, host.busy));

  // Changes whenever the transcript grows, so find and the "New messages" pill can follow a streaming reply.
  const contentVersion = $derived.by(() => {
    const last = host.messages.at(-1);
    return `${host.messages.length}:${last && 'text' in last ? last.text.length : 0}`;
  });
  let finding = $state(false);
  let transcript = $state<HTMLElement | null>(null);

  onMount(() => host.connect());

  function send(text: string, attachments: Attachment[] = []) {
    host.send(text, attachments);
  }
</script>

<svelte:window
  onkeydown={(e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      finding = true;
    } else if (e.key === 'Escape' && host.picking) host.cancelPick();
  }}
/>

<main class="flex h-screen flex-col bg-linear-to-b from-background to-glow font-ui">
  <header class="flex h-10 shrink-0 items-center justify-between px-3">
    <span
      class="size-2 rounded-full {statusDot[host.status]}"
      title="Host {host.status}"
      role="img"
      aria-label="Host {host.status}"
    ></span>
    <div class="flex items-center">
    <SessionList
      sessions={host.sessions}
      current={host.currentSessionId}
      onopen={(id) => host.openSession(id)}
      onrename={(id, title) => host.renameSession(id, title)}
      ondelete={(id) => host.deleteSession(id)}
    />
    <Button
      variant="ghost"
      size="icon"
      class="text-muted-foreground"
      aria-label="New chat"
      title="New chat"
      disabled={host.messages.length === 0 && !host.error && !host.loadingSession}
      onclick={() => host.newChat()}
    >
      <Plus />
    </Button>
    </div>
  </header>

  <MessageScroller.Provider autoScroll>
    <MessageScroller.Root class="flex-1">
      <MessageScroller.Viewport>
        <MessageScroller.Content bind:ref={transcript} class="gap-4 px-4 py-4">
          {#if host.loadingSession}
            <p class="flex items-center justify-center gap-2 py-8 text-muted-foreground"><Spinner /> Loading chat…</p>
          {:else if host.messages.length === 0 && !host.error}
            <Welcome disabled={!ready} onpick={send} />
          {/if}

          {#each turns as turn, i (turn.user)}
            <Turn
              {turn}
              onedit={host.busy || host.loadingSession ? undefined : (text) => host.edit(turn.user, text)}
              onretry={host.busy || i !== turns.length - 1 ? undefined : () => host.retry(turn.user)}
            />
          {/each}

          {#if host.permission}
            <PermissionCard prompt={host.permission} onanswer={(allow, forChat) => host.answerPermission(allow, forChat)} />
          {/if}
          {#if host.error}
            <ErrorNotice message={host.error} />
          {/if}
        </MessageScroller.Content>
      </MessageScroller.Viewport>
      {#if finding}
        <FindBar root={transcript} version={contentVersion} onclose={() => (finding = false)} />
      {/if}
      <NewMessagesPill version={contentVersion} />
      <MessageScroller.Button />
    </MessageScroller.Root>
  </MessageScroller.Provider>

  <footer class="shrink-0 p-3 pt-0">
    <QueuedMessages queue={host.queue} onremove={(i) => host.removeQueued(i)} />
    <Composer
      busy={host.busy}
      disabled={!ready}
      tab={host.tab}
      sharing={host.sharing}
      picked={host.picked}
      picking={host.picking}
      onpick={() => host.startPick()}
      oncancelpick={() => host.cancelPick()}
      onclearpicked={() => (host.picked = null)}
      commands={host.commands}
      onsend={send}
      onnew={() => host.newChat()}
      oncancel={() => host.cancel()}
      onstopsharing={() => (host.sharing = false)}
      onshare={() => (host.sharing = true)}
    >
      {#snippet tools()}
        <ModelPicker
          models={host.models}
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
