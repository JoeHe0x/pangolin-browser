<script lang="ts">
  import { untrack } from 'svelte';
  import { t } from '../i18n.svelte';
  import { Button } from '@/lib/components/ui/button';
  import { Textarea } from '@/lib/components/ui/textarea';
  import type { ConfigChange, SkillDetail } from '../protocol';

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

  function review() {
    localError = null;
    if (!content.trim()) {
      localError = t('SKILL.md cannot be empty.');
      return;
    }
    onreview({ kind: 'skill_save', scope: skill.scope, name: skill.name, content });
  }
</script>

<div class="flex min-h-0 flex-col gap-3">
  <div class="flex flex-col gap-2 overflow-y-auto pr-0.5">
    <label class="flex flex-col gap-1 text-xs text-muted-foreground">
      <span class="font-code text-foreground">{skill.name}/SKILL.md</span>
      <Textarea bind:value={content} rows={14} class="min-h-60 font-code text-xs" spellcheck={false} />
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
