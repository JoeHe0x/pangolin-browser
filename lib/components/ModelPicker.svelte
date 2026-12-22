<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import Search from '@lucide/svelte/icons/search';
  import { t } from '../i18n.svelte';
  import ModelIcon from './ModelIcon.svelte';
  import Hint from './Hint.svelte';
  import { modelProvider, shortModelName } from '../model-brand';
  import { buttonVariants } from '@/lib/components/ui/button/button.svelte';
  import { cn } from '@/lib/utils.js';
  import * as Popover from '@/lib/components/ui/popover';
  import { Input } from '@/lib/components/ui/input';
  import { Skeleton } from '@/lib/components/ui/skeleton';
  import type { Effort, ModelOption } from '../protocol';

  let {
    models,
    loading = false,
    error,
    model,
    effort,
    activeModelId,
    onmodel,
    oneffort,
  }: {
    models: ModelOption[];
    loading?: boolean;
    error: string | null;
    model: string | null;
    effort: Effort | null;
    activeModelId: string | null;
    onmodel: (value: string | null) => void;
    oneffort: (value: Effort | null) => void;
  } = $props();

  const effortNames: Record<Effort, string> = { low: 'Low', medium: 'Medium', high: 'High', xhigh: 'Extra high', max: 'Max' }; // translated where shown
  const OTHER = 'other';

  let query = $state('');
  let chosenProvider = $state<string | null>(null);

  const providerOf = (m: ModelOption) => modelProvider(m.resolved, m.name, m.value)?.id ?? OTHER;
  const active = $derived(models.find((m) => m.resolved === activeModelId));
  const defaultEntry = $derived(models.find((m) => m.value === 'default'));
  const followed = $derived(active ?? defaultEntry);
  /** The model whose effort levels apply: the chosen one, or what "Default" resolved to (last run, else the SDK default entry). */
  const effective = $derived(model ? models.find((m) => m.value === model) : followed);
  const label = $derived(effective ? shortModelName(effective) : (model ?? t('Default')));

  // The SDK's own "default" entry is the Default row, not a provider entry.
  const choices = $derived(models.filter((m) => m.value !== 'default'));
  /** Logo source for "Default" before anything has run: the followed model, else the list's first (Claude Code's own family). */
  const defaultLogo = $derived(followed ?? choices[0]);
  /** One rail entry per provider, in list order; a representative model supplies the logo. */
  const providers = $derived.by(() => {
    const seen = new Map<string, ModelOption>();
    for (const m of choices) if (!seen.has(providerOf(m))) seen.set(providerOf(m), m);
    return [...seen];
  });
  const provider = $derived(chosenProvider ?? (effective ? providerOf(effective) : providers[0]?.[0]));

  const needle = $derived(query.trim().toLowerCase());
  const visible = $derived(
    needle
      ? choices.filter((m) => `${m.name} ${m.value} ${m.description}`.toLowerCase().includes(needle)) // search spans all providers
      : choices.filter((m) => providers.length < 2 || providerOf(m) === provider),
  );

  /** Effort stops: the model's own default, then each level it offers. */
  const stops = $derived<(Effort | null)[]>([null, ...(effective?.efforts ?? [])]);
  const stopName = (level: Effort | null) => (level ? t(effortNames[level]) : t('Default'));
  const stopIndex = $derived(Math.max(0, stops.indexOf(effort)));

  // The selected stop is a worm: its leading edge races ahead while the trailing edge follows on a spring.
  let wormDir = $state<'left' | 'right' | 'none'>('none');
  const wormTransition = $derived(
    wormDir === 'right'
      ? 'right 280ms var(--ease-standard), left var(--motion-settle) var(--ease-spring) 60ms'
      : wormDir === 'left'
        ? 'left 280ms var(--ease-standard), right var(--motion-settle) var(--ease-spring) 60ms'
        : 'left var(--motion-settle) var(--ease-spring), right var(--motion-settle) var(--ease-spring)',
  );
  function chooseEffort(level: Effort | null, i: number) {
    if (i !== stopIndex) wormDir = i > stopIndex ? 'right' : 'left';
    oneffort(level);
  }

  function reset(open: boolean) {
    if (open) return;
    query = '';
    chosenProvider = null;
    wormDir = 'none';
  }
</script>

<Popover.Root onOpenChange={reset}>
  <Popover.Trigger
    class={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'shrink min-w-0 rounded-full px-2 text-xs text-muted-foreground')}
    aria-label={t('Model')}
  >
    <ModelIcon ids={[(effective ?? defaultLogo)?.resolved, (effective ?? defaultLogo)?.name, model]} class="size-3.5" />
    <span class="truncate">{label}</span>
    {#if effort}<span class="shrink-0 text-muted-foreground">{t(effortNames[effort])}</span>{/if}
  </Popover.Trigger>

  <Popover.Content side="top" align="start" sideOffset={8} collisionPadding={8} class="w-80 gap-0 p-0 text-xs">
    <div class="flex items-center gap-2 border-b border-border px-3">
      <Search class="size-3.5 shrink-0 text-muted-foreground" />
      <Input bind:value={query} placeholder={t('Search all models')} class="h-9 border-0 bg-transparent px-0 text-xs shadow-none focus-visible:ring-0" />
    </div>

    {#if error}
      <p class="px-3 py-2 text-destructive">{t('Could not load the model list. Using your Claude Code default.')}</p>
    {/if}

    <div class="flex max-h-64 min-h-0">
      {#if providers.length > 1 && !needle}
        <div class="flex shrink-0 flex-col gap-1 overflow-y-auto border-r border-border p-1.5">
          {#each providers as [id, m] (id)}
            <button
              type="button"
              class={cn('flex size-7 items-center justify-center rounded-md hover:bg-accent', id === provider && 'bg-accent')}
              aria-label={id}
              aria-pressed={id === provider}
              onclick={() => (chosenProvider = id)}
            >
              <ModelIcon ids={[m.resolved, m.name, m.value]} />
            </button>
          {/each}
        </div>
      {/if}

      <div class="min-w-0 flex-1 overflow-y-auto p-1.5">
        {#if loading}
          <div class="flex flex-col gap-1" role="status">
            <span class="sr-only">{t('Loading…')}</span>
            {#each Array(4) as _, i (i)}
              <div class="flex items-center gap-2 px-2 py-1.5">
                <Skeleton class="skeleton size-4 shrink-0 animate-none rounded-full" />
                <div class="flex min-w-0 flex-1 flex-col gap-1">
                  <Skeleton class="skeleton h-3 w-1/2 animate-none" />
                  <Skeleton class="skeleton h-2.5 w-3/4 animate-none" />
                </div>
              </div>
            {/each}
          </div>
        {:else}
          {#if !needle}
            <button type="button" class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-accent" onclick={() => onmodel(null)}>
              <ModelIcon ids={[defaultLogo?.resolved, defaultLogo?.name, defaultLogo?.value]} />
              <span class="min-w-0 flex-1">
                <span class="block">{t('Default')}</span>
                <span class="block truncate text-muted-foreground">
                  {followed ? t('Follows Claude Code: {name}', { name: shortModelName(followed) }) : t('Follows your Claude Code setting')}
                </span>
              </span>
              {#if !model}<Check class="size-3.5 shrink-0" />{/if}
            </button>
          {/if}
          {#each visible as m (m.value)}
            <button type="button" class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-accent" onclick={() => onmodel(m.value)}>
              <ModelIcon ids={[m.resolved, m.name, m.value]} />
              <span class="min-w-0 flex-1">
                <span class="block">{m.name}</span>
                <span class="block truncate text-muted-foreground">{m.description}</span>
              </span>
              {#if model === m.value}<Check class="size-3.5 shrink-0" />{/if}
            </button>
          {/each}
        {/if}
      </div>
    </div>

    {#if stops.length > 1}
      <div class="flex items-center gap-3 border-t border-border px-3 py-2.5">
        <span class="w-16 shrink-0 truncate text-sm font-medium">{stopName(effort)}</span>
        <div role="radiogroup" aria-label={t('Effort')} class="relative flex h-8 min-w-0 flex-1 rounded-full bg-muted p-1">
          {#each stops as level, i (level ?? 'default')}
            <Hint content={stopName(level)} class="h-full flex-1">
              <button
                type="button"
                role="radio"
                aria-checked={i === stopIndex}
                aria-label={stopName(level)}
                class="group flex h-full w-full items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onclick={() => chooseEffort(level, i)}
              >
                <span class="size-1.5 rounded-full bg-muted-foreground/50 transition-all group-hover:size-2.5 group-hover:bg-muted-foreground"></span>
              </button>
            </Hint>
          {/each}
          <!-- One 24px capsule follows the stop centers; left/right animate separately, so it stretches like a worm. -->
          <span
            aria-hidden="true"
            class="pointer-events-none absolute top-1 bottom-1 z-10 rounded-full bg-primary shadow-sm"
            style="left: calc(4px + (100% - 8px) * {(stopIndex + 0.5) / stops.length} - 12px); right: calc(4px + (100% - 8px) * {(stops.length - stopIndex - 0.5) / stops.length} - 12px); transition: {wormTransition}"
          ></span>
        </div>
      </div>
    {/if}
  </Popover.Content>
</Popover.Root>
