<script lang="ts">
  import type { Component } from 'svelte';
  import { t } from '../i18n.svelte';
  import BellOff from '@lucide/svelte/icons/bell-off';
  import ClipboardList from '@lucide/svelte/icons/clipboard-list';
  import FilePen from '@lucide/svelte/icons/file-pen';
  import Shield from '@lucide/svelte/icons/shield';
  import ShieldAlert from '@lucide/svelte/icons/shield-alert';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import { buttonVariants } from '@/lib/components/ui/button/button.svelte';
  import { cn } from '@/lib/utils.js';
  import * as DropdownMenu from '@/lib/components/ui/dropdown-menu';
  import type { PermissionMode } from '../protocol';
  import Hint from './Hint.svelte';

  let { mode, disabled = false, onchange }: { mode: PermissionMode; disabled?: boolean; onchange: (mode: PermissionMode) => void } = $props();

  const MODES: PermissionMode[] = ['default', 'acceptEdits', 'plan', 'bypassPermissions', 'dontAsk', 'auto'];
  const LABELS: Record<PermissionMode, string> = {
    default: 'Default',
    acceptEdits: 'Accept edits',
    plan: 'Plan',
    bypassPermissions: 'Full access',
    dontAsk: "Don't ask",
    auto: 'Auto',
  };
  const fullAccess = $derived(mode === 'bypassPermissions');
  const ICONS: Record<PermissionMode, Component<{ class?: string }>> = {
    default: Shield,
    acceptEdits: FilePen,
    plan: ClipboardList,
    bypassPermissions: ShieldAlert,
    dontAsk: BellOff,
    auto: Sparkles,
  };
  const ModeIcon = $derived(ICONS[mode]);
</script>

<DropdownMenu.Root>
  <Hint content={t('Permission mode')} class="shrink">
    <DropdownMenu.Trigger
      class={cn(
        buttonVariants({ variant: 'ghost', size: 'sm' }),
        'shrink min-w-0 rounded-full px-2 text-sm aria-disabled:pointer-events-none aria-disabled:opacity-50',
        fullAccess ? 'text-warning' : 'text-muted-foreground',
      )}
      aria-label={t('Permission mode')}
      aria-disabled={disabled || undefined}
      tabindex={disabled ? -1 : undefined}
    >
      <ModeIcon class="size-3.5" />
      <span class="truncate">{t(LABELS[mode])}</span>
    </DropdownMenu.Trigger>
  </Hint>
  <DropdownMenu.Content side="top" align="start" sideOffset={8} collisionPadding={8} class="w-44 text-xs">
    <DropdownMenu.RadioGroup class="concertina" value={mode} onValueChange={(value) => onchange(value as PermissionMode)}>
      {#each MODES as item (item)}
        {@const Icon = ICONS[item]}
        <DropdownMenu.RadioItem value={item} class="gap-2 py-1.5" closeOnSelect disabled={disabled}>
          <Icon class="size-4 text-muted-foreground" />
          {t(LABELS[item])}
        </DropdownMenu.RadioItem>
      {/each}
    </DropdownMenu.RadioGroup>
  </DropdownMenu.Content>
</DropdownMenu.Root>
