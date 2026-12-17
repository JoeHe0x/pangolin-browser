<script lang="ts">
  import { untrack } from 'svelte';
  import { t } from '../i18n.svelte';
  import { Button } from '@/lib/components/ui/button';
  import { Textarea } from '@/lib/components/ui/textarea';
  import type { ConfigChange, SkillDetail } from '../protocol';
  import FieldCheck from './FieldCheck.svelte';

  let {
    skill,
    error,
    busy,
    onreview,
    oncancel,
  }: {
    skill: SkillDetail;
    error: string | null;
    busy: boolean;
    onreview: (change: ConfigChange) => void;
    oncancel: () => void;
  } = $props();

  let content = $state(untrack(() => skill.content));
  let localError = $state<string | null>(null);

  function frontmatterInfo(markdown: string) {
    const fm = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(markdown);
    if (!fm) return null;
    const body = fm[1] ?? '';
    const name = /^name:\s*(.+)$/m.exec(body)?.[1]?.trim().replace(/^['"]|['"]$/g, '') ?? '';
    const lines = body.split(/\r?\n/);
    const at = lines.findIndex((line) => /^description:/.test(line));
    const description = at >= 0 && (lines[at]!.slice('description:'.length).trim().length > 0 || /^\s+\S/.test(lines[at + 1] ?? ''));
    return { name, description };
  }

  const info = $derived(frontmatterInfo(content));
  const contentState = $derived(!content.trim() ? 'idle' : info?.name === skill.name && info.description ? 'ok' : 'typing');
  let shake = $state(false);
  let shakeTimer: ReturnType<typeof setTimeout> | undefined;
  function shakeField() {
    clearTimeout(shakeTimer);
    shake = false;
    requestAnimationFrame(() => {
      shake = true;
      shakeTimer = setTimeout(() => (shake = false), 450);
    });
  }

  function review() {
    localError = null;
    if (!content.trim()) {
      localError = t('SKILL.md cannot be empty.');
      shakeField();
      return;
    }
    const fm = frontmatterInfo(content);
    if (!fm) {
      localError = t('SKILL.md must start with YAML frontmatter (---).');
      shakeField();
      return;
    }
    if (!fm.name) {
      localError = t('SKILL.md frontmatter needs a name.');
      shakeField();
      return;
    }
    if (fm.name !== skill.name) {
      localError = t('The skill name must match "name: {name}" in SKILL.md.', { name: fm.name });
      shakeField();
      return;
    }
    if (!fm.description) {
      localError = t('SKILL.md frontmatter needs a description.');
      shakeField();
      return;
    }
    onreview({ kind: 'skill_save', scope: skill.scope, name: skill.name, content });
  }
</script>

<div class="flex min-h-0 flex-col gap-3">
  <div class="flex flex-col gap-2 overflow-y-auto pr-0.5">
    <label class="flex flex-col gap-1 text-xs text-muted-foreground">
      <span class="font-code text-foreground">{skill.name}/SKILL.md</span>
      <FieldCheck state={contentState} {shake}>
        <Textarea bind:value={content} rows={14} class="min-h-60 font-code text-xs" spellcheck={false} />
      </FieldCheck>
    </label>
    <p class="text-xs leading-relaxed text-muted-foreground">
      {t('Keep the name in the frontmatter the same as the folder name. Other files in the skill are not changed.')}
    </p>
    {#if localError ?? error}
      <p class="text-xs text-destructive" role="alert">{localError ?? error}</p>
    {/if}
  </div>
  <div class="flex shrink-0 justify-end gap-2">
    <Button variant="ghost" size="sm" onclick={oncancel} disabled={busy}>{t('Cancel')}</Button>
    <Button size="sm" onclick={review} disabled={busy}>{busy ? t('Preparing diff…') : t('Review changes')}</Button>
  </div>
</div>
