<script lang="ts">
  import { onMount } from 'svelte';
  import { t } from '../i18n.svelte';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import Pencil from '@lucide/svelte/icons/pencil';
  import { Button } from '@/lib/components/ui/button';
  import { Skeleton } from '@/lib/components/ui/skeleton';
  import * as ToggleGroup from '@/lib/components/ui/toggle-group';
  import type { HostConnection } from '../host.svelte';
  import type { SkillDetail, SkillFile, SkillScope } from '../protocol';
  import Hint from './Hint.svelte';
  import Markdown from './Markdown.svelte';

  let { host, name, scope, disabled, onedit }: { host: HostConnection; name: string; scope: SkillScope; disabled: boolean; onedit: (detail: SkillDetail) => void } = $props();

  let detail = $state<SkillDetail | null>(null);
  let error = $state<string | null>(null);
  let view = $state<'preview' | 'source'>('preview');
  // The referenced file being read (read-only); null shows SKILL.md.
  let opened = $state<{ path: string; file?: SkillFile; error?: string } | null>(null);

  // Loaded when the row is first expanded, so the list itself stays cheap.
  onMount(() => {
    host.readSkill(name, scope).then(
      (result) => (detail = result),
      (err) => (error = err instanceof Error ? err.message : String(err)),
    );
  });

  // The frontmatter repeats the description shown above the row, so the preview starts at the body.
  const stripFrontmatter = (text: string) => text.replace(/^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/, '').trimStart();
  const isMarkdown = (path: string) => /\.(md|markdown)$/i.test(path);

  function openFile(path: string) {
    opened = { path };
    view = 'preview';
    host.readSkillFile(name, scope, path).then(
      (file) => {
        if (opened?.path === path) opened = { path, file };
      },
      (err) => {
        if (opened?.path === path) opened = { path, error: err instanceof Error ? err.message : String(err) };
      },
    );
  }
</script>

{#snippet viewSwitch(label: string)}
  <ToggleGroup.Root
    type="single"
    value={view}
    onValueChange={(value) => {
      if (value) view = value as 'preview' | 'source';
    }}
    class="gap-1 rounded-lg bg-muted p-0.5"
    aria-label={label}
  >
    <ToggleGroup.Item value="preview" size="sm" class="h-6 rounded-md px-2 text-xs data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-sm">
      {t('Preview')}
    </ToggleGroup.Item>
    <ToggleGroup.Item value="source" size="sm" class="h-6 rounded-md px-2 text-xs data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-sm">
      {t('Source')}
    </ToggleGroup.Item>
  </ToggleGroup.Root>
{/snippet}

{#snippet body(text: string, markdown: boolean)}
  <div class="max-h-96 overflow-auto rounded-md border border-border bg-background p-2">
    {#if markdown && view === 'preview'}
      <Markdown content={stripFrontmatter(text)} class="text-xs" />
    {:else}
      <pre class="font-code text-xs leading-relaxed break-words whitespace-pre-wrap">{text}</pre>
    {/if}
  </div>
{/snippet}

{#if error}
  <p class="text-xs text-destructive" role="alert">{error}</p>
{:else if !detail}
  <div class="flex flex-col gap-2" role="status">
    <span class="sr-only">{t('Loading…')}</span>
    <Skeleton class="skeleton h-3 w-11/12 animate-none" />
    <Skeleton class="skeleton h-3 w-4/5 animate-none" />
    <Skeleton class="skeleton h-3 w-2/3 animate-none" />
  </div>
{:else if opened}
  <div class="flex flex-col gap-2">
    <div class="flex items-center justify-between gap-2">
      <Button variant="ghost" size="xs" onclick={() => (opened = null)}>
        <ArrowLeft /> {t('Back to SKILL.md')}
      </Button>
      {#if opened.file && !opened.file.unsupported && isMarkdown(opened.path)}
        {@render viewSwitch(opened.path)}
      {/if}
    </div>
    <p class="truncate font-code text-xs text-muted-foreground">{opened.path}</p>
    {#if opened.error}
      <p class="text-xs text-destructive" role="alert">{opened.error}</p>
    {:else if !opened.file}
      <div class="flex flex-col gap-2" role="status">
        <span class="sr-only">{t('Loading…')}</span>
        <Skeleton class="skeleton h-3 w-11/12 animate-none" />
        <Skeleton class="skeleton h-3 w-2/3 animate-none" />
      </div>
    {:else if opened.file.unsupported}
      <p class="text-xs text-muted-foreground">{t('This file can’t be previewed (binary or too large).')}</p>
    {:else}
      {@render body(opened.file.content, isMarkdown(opened.path))}
    {/if}
  </div>
{:else}
  <div class="flex flex-col gap-2">
    {#if detail.truncated}
      <p class="text-xs text-muted-foreground">{t('SKILL.md is too large to show or edit here.')}</p>
    {:else}
      <div class="flex justify-end">{@render viewSwitch('SKILL.md')}</div>
      {@render body(detail.content, true)}
    {/if}
    {#if detail.files.length}
      <div class="text-xs text-muted-foreground">
        <p class="mb-0.5">{t('Other files')}</p>
        <ul class="flex flex-col font-code text-foreground">
          {#each detail.files as file (file)}
            <li class="truncate">
              <Hint content={file} class="w-full">
                <button type="button" class="block w-full truncate rounded-sm py-0.5 text-left hover:bg-muted" onclick={() => openFile(file)}>{file}</button>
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
