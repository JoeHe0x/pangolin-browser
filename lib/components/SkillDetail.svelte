<script lang="ts">
  import { onMount } from 'svelte';
  import { t } from '../i18n.svelte';
  import Pencil from '@lucide/svelte/icons/pencil';
  import { Button } from '@/lib/components/ui/button';
  import { Skeleton } from '@/lib/components/ui/skeleton';
  import type { HostConnection } from '../host.svelte';
  import type { SkillDetail, SkillScope } from '../protocol';
  import Hint from './Hint.svelte';

  let { host, name, scope, disabled, onedit }: { host: HostConnection; name: string; scope: SkillScope; disabled: boolean; onedit: (detail: SkillDetail) => void } = $props();

  let detail = $state<SkillDetail | null>(null);
  let error = $state<string | null>(null);

  // Loaded when the row is first expanded, so the list itself stays cheap.
  onMount(() => {
    host.readSkill(name, scope).then(
      (result) => (detail = result),
      (err) => (error = err instanceof Error ? err.message : String(err)),
    );
  });
</script>

{#if error}
  <p class="text-xs text-destructive" role="alert">{error}</p>
{:else if !detail}
  <div class="flex flex-col gap-2" role="status">
    <span class="sr-only">{t('Loading…')}</span>
    <Skeleton class="skeleton h-3 w-11/12 animate-none" />
    <Skeleton class="skeleton h-3 w-4/5 animate-none" />
    <Skeleton class="skeleton h-3 w-2/3 animate-none" />
  </div>
{:else}
  <div class="flex flex-col gap-2">
    {#if detail.truncated}
      <p class="text-xs text-muted-foreground">{t('SKILL.md is too large to show or edit here.')}</p>
    {:else}
      <pre class="max-h-64 overflow-auto rounded-md border border-border bg-background p-2 font-code text-xs leading-relaxed break-words whitespace-pre-wrap">{detail.content}</pre>
    {/if}
    {#if detail.files.length}
      <div class="text-xs text-muted-foreground">
        <p class="mb-0.5">{t('Other files')}</p>
        <ul class="flex flex-col font-code text-foreground">
          {#each detail.files as file (file)}
            <li class="truncate">
              <Hint content={file} class="w-full">
                <span class="block truncate">{file}</span>
              </Hint>
            </li>
          {/each}
        </ul>
      </div>
    {/if}
    <div class="flex justify-end">
      <Button variant="outline" size="xs" disabled={disabled || detail.truncated} onclick={() => detail && onedit(detail)}>
        <Pencil /> {t('Edit SKILL.md')}
      </Button>
    </div>
  </div>
{/if}
