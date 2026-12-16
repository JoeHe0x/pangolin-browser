<script lang="ts">
  import { t } from '../i18n.svelte';
  import ModelIcon from './ModelIcon.svelte';
  import { shortModelName } from '../model-brand';
  import { buttonVariants } from '@/lib/components/ui/button/button.svelte';
  import { cn } from '@/lib/utils.js';
  import * as DropdownMenu from '@/lib/components/ui/dropdown-menu';
  import type { Effort, ModelOption } from '../protocol';

  let {
    models,
    error,
    model,
    effort,
    activeModelId,
    onmodel,
    oneffort,
  }: {
    models: ModelOption[];
    error: string | null;
    model: string | null;
    effort: Effort | null;
    activeModelId: string | null;
    onmodel: (value: string | null) => void;
    oneffort: (value: Effort | null) => void;
  } = $props();

  const FOLLOW = '__follow__'; // radio values must be strings; this stands for "no choice"
  const effortNames: Record<Effort, string> = { low: 'Low', medium: 'Medium', high: 'High', xhigh: 'Extra high', max: 'Max' }; // translated where shown

  const active = $derived(models.find((m) => m.resolved === activeModelId));
  const followed = $derived(active ?? models.find((m) => m.value === 'default'));
  /** The model whose effort levels apply: the chosen one, or what "Default" resolved to (last run, else the SDK default entry). */
  const effective = $derived(model ? models.find((m) => m.value === model) : (active ?? models.find((m) => m.value === 'default')));
  const label = $derived(effective ? shortModelName(effective) : (model ?? t('Default')));
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger
    class={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'shrink min-w-0 rounded-full px-2 text-xs text-muted-foreground')}
    aria-label={t('Model')}
  >
    <ModelIcon ids={[effective?.resolved, effective?.name, model]} class="size-3.5" />
    <span class="truncate">{label}</span>
  </DropdownMenu.Trigger>

  <DropdownMenu.Content side="top" align="start" sideOffset={8} collisionPadding={8} class="max-h-80 w-64 text-xs">
    {#if error}
      <p class="px-2 py-1.5 text-destructive">{t('Could not load the model list. Using your Claude Code default.')}</p>
    {/if}

    <DropdownMenu.RadioGroup value={model ?? FOLLOW} onValueChange={(v) => onmodel(v === FOLLOW ? null : v)}>
      <DropdownMenu.RadioItem value={FOLLOW} class="py-1.5">
        <ModelIcon ids={[followed?.resolved, followed?.name]} />
        <span class="min-w-0 flex-1">
          <span class="block">{t('Default')}</span>
          <span class="block truncate text-muted-foreground">
            {followed ? t('Follows Claude Code: {name}', { name: shortModelName(followed) }) : t('Follows your Claude Code setting')}
          </span>
        </span>
      </DropdownMenu.RadioItem>
      <!-- The SDK's own "default" entry is the Default row above. -->
      {#each models.filter((m) => m.value !== 'default') as m (m.value)}
        <DropdownMenu.RadioItem value={m.value} class="py-1.5">
          <ModelIcon ids={[m.resolved, m.name, m.value]} />
          <span class="min-w-0 flex-1">
            <span class="block">{m.name}</span>
            <span class="block truncate text-muted-foreground">{m.description}</span>
          </span>
        </DropdownMenu.RadioItem>
      {/each}
    </DropdownMenu.RadioGroup>
  </DropdownMenu.Content>
</DropdownMenu.Root>

{#if effective && effective.efforts.length > 0}
  <DropdownMenu.Root>
    <DropdownMenu.Trigger
      class={cn(buttonVariants({ variant: 'secondary', size: 'xs' }), 'shrink-0 rounded-full px-2 text-xs', effort ? 'text-foreground' : 'text-muted-foreground')}
      aria-label={t('Effort')}
    >
      {effort ? t(effortNames[effort]) : t('Effort')}
    </DropdownMenu.Trigger>

    <DropdownMenu.Content side="top" align="start" sideOffset={8} collisionPadding={8} class="w-40 text-xs">
      <DropdownMenu.RadioGroup value={effort ?? FOLLOW} onValueChange={(v) => oneffort(v === FOLLOW ? null : (v as Effort))}>
        {#each [FOLLOW, ...effective.efforts] as level (level)}
          <DropdownMenu.RadioItem value={level} class="py-1.5">
            {level === FOLLOW ? t('Default') : t(effortNames[level as Effort])}
          </DropdownMenu.RadioItem>
        {/each}
      </DropdownMenu.RadioGroup>
    </DropdownMenu.Content>
  </DropdownMenu.Root>
{/if}
