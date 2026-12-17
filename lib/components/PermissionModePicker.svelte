<script lang="ts">
  import { t } from '../i18n.svelte';
  import Shield from '@lucide/svelte/icons/shield';
  import ShieldAlert from '@lucide/svelte/icons/shield-alert';
  import { buttonVariants } from '@/lib/components/ui/button/button.svelte';
  import { cn } from '@/lib/utils.js';
  import * as DropdownMenu from '@/lib/components/ui/dropdown-menu';
  import type { PermissionMode } from '../protocol';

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
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger
    class={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'shrink min-w-0 rounded-full px-2 text-xs', fullAccess ? 'text-warning' : 'text-muted-foreground')}
    aria-label={t('Permission mode')}
    title={t('Permission mode')}
    {disabled}
  >
    {#if fullAccess}<ShieldAlert class="size-3.5" strokeWidth={1.8} />{:else}<Shield class="size-3.5" strokeWidth={1.8} />{/if}
    <span class="truncate">{t(LABELS[mode])}</span>
  </DropdownMenu.Trigger>
  <DropdownMenu.Content side="top" align="start" sideOffset={8} collisionPadding={8} class="w-44 text-xs">
    <DropdownMenu.RadioGroup value={mode} onValueChange={(value) => onchange(value as PermissionMode)}>
      {#each MODES as item (item)}
        <DropdownMenu.RadioItem value={item} class="py-1.5" closeOnSelect disabled={disabled}>
          {t(LABELS[item])}
        </DropdownMenu.RadioItem>
      {/each}
    </DropdownMenu.RadioGroup>
  </DropdownMenu.Content>
</DropdownMenu.Root>
