<script module lang="ts">
  export type RowState = 'ok' | 'error' | 'warn' | 'pending' | 'off';
</script>

<script lang="ts">
  import { t } from '../i18n.svelte';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import { Badge } from '@/lib/components/ui/badge';
  import { Button } from '@/lib/components/ui/button';
  import * as DropdownMenu from '@/lib/components/ui/dropdown-menu';
  import { Switch } from '@/lib/components/ui/switch';
  import type { Snippet } from 'svelte';
  import type { McpTool } from '../protocol';

  let {
    name,
    enabled,
    badge,
    summary,
    mono = false,
    meta,
    dotState,
    stateLabel,
    error,
    tools,
    busy,
    resetKey,
    ontoggle,
    onedit,
    ondelete,
    children,
  }: {
    name: string;
    enabled: boolean;
    badge?: string;
    summary: string;
    mono?: boolean;
    meta?: string;
    /** Dot colour; defaults to enabled/disabled when the live connection state is not known. */
    dotState?: RowState;
    /** Short text next to the name when something needs attention (Failed, Needs sign-in). */
    stateLabel?: string;
    error?: string;
    tools?: McpTool[];
    busy: boolean;
    /** Changes when a pending toggle is cancelled, so the switch snaps back to the saved state. */
    resetKey: number;
    ontoggle: (enabled: boolean) => void;
    onedit?: () => void;
    ondelete: () => void;
    /** Extra content shown below the row once expanded. Rendered outside the toggle button, so it may hold controls. */
    children?: Snippet;
  } = $props();

  let expanded = $state(false);
  const dot = $derived(dotState ?? (enabled ? 'ok' : 'off'));
  const DOT_CLASS: Record<RowState, string> = {
    ok: 'bg-success',
    error: 'bg-destructive',
    warn: 'bg-warning',
    pending: 'animate-pulse bg-muted-foreground/60',
    off: 'bg-muted-foreground/40',
  };
</script>

<div class="rounded-xl border border-border bg-card px-3 py-2.5">
  <div class="flex items-start gap-2">
    <button
      type="button"
      class="flex min-w-0 flex-1 items-start gap-2 rounded-md text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      aria-expanded={expanded}
      onclick={() => (expanded = !expanded)}
    >
      <span class="mt-1.5 size-2 shrink-0 rounded-full {DOT_CLASS[dot]}" aria-hidden="true"></span>
      <span class="min-w-0 flex-1">
        <span class="flex items-center gap-1.5">
          <span class="truncate text-sm font-medium {enabled ? '' : 'text-muted-foreground'}">{name}</span>
          {#if badge}<Badge variant="secondary" class="shrink-0">{badge}</Badge>{/if}
          {#if stateLabel}<span class="shrink-0 text-xs {dot === 'error' ? 'text-destructive' : 'text-warning'}">{stateLabel}</span>{/if}
          {#if tools?.length}<span class="shrink-0 text-xs text-muted-foreground">{t('{count} tools', { count: tools.length })}</span>{/if}
          <ChevronRight class="size-3 shrink-0 text-muted-foreground transition-transform {expanded ? 'rotate-90' : ''}" />
        </span>
        <span
          class="mt-0.5 block text-xs text-muted-foreground {mono ? 'font-code' : 'leading-relaxed'} {expanded ? 'break-all whitespace-pre-wrap' : 'line-clamp-2'} {summary ? '' : 'italic'}"
        >{summary || t('No description')}</span>
        {#if expanded && meta}
          <span class="mt-1 block text-xs break-all text-muted-foreground">{meta}</span>
        {/if}
        {#if expanded && error}
          <span class="mt-1 block text-xs break-words whitespace-pre-wrap text-destructive">{error}</span>
        {/if}
        {#if expanded && tools?.length}
          <span class="mt-2 flex flex-col gap-1 border-t border-border pt-2">
            {#each tools as tool (tool.name)}
              <span class="block min-w-0 text-xs">
                <span class="font-code text-foreground">{tool.name}</span>
                {#if tool.readOnly}<span class="ml-1 text-muted-foreground">· {t('read-only')}</span>{/if}
                {#if tool.destructive}<span class="ml-1 text-destructive">· {t('destructive')}</span>{/if}
                {#if tool.description}<span class="line-clamp-2 block text-muted-foreground">{tool.description}</span>{/if}
              </span>
            {/each}
          </span>
        {/if}
      </span>
    </button>

    {#key `${resetKey}:${enabled}`}
      <Switch
        class="mt-0.5"
        checked={enabled}
        disabled={busy}
        aria-label={enabled ? t('Disable {name}', { name }) : t('Enable {name}', { name })}
        onCheckedChange={ontoggle}
      />
    {/key}

    <DropdownMenu.Root>
      <DropdownMenu.Trigger>
        {#snippet child({ props })}
          <Button {...props} variant="ghost" size="icon-xs" class="text-muted-foreground" aria-label={t('More actions')} disabled={busy}>
            <Ellipsis />
          </Button>
        {/snippet}
      </DropdownMenu.Trigger>
      <DropdownMenu.Content align="end" sideOffset={4} collisionPadding={8} class="w-32 text-xs">
        {#if onedit}
          <DropdownMenu.Item onSelect={onedit}><Pencil /> {t('Edit')}</DropdownMenu.Item>
        {/if}
        <DropdownMenu.Item variant="destructive" onSelect={ondelete}><Trash2 /> {t('Delete')}</DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  </div>
  {#if expanded && children}
    <div class="mt-2 border-t border-border pt-2 pl-4">{@render children()}</div>
  {/if}
</div>
