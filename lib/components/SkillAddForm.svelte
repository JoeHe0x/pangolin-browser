<script lang="ts">
  import { t } from '../i18n.svelte';
  import FolderOpen from '@lucide/svelte/icons/folder-open';
  import { Button } from '@/lib/components/ui/button';
  import { Input } from '@/lib/components/ui/input';
  import { Textarea } from '@/lib/components/ui/textarea';
  import type { ConfigChange } from '../protocol';
  import FieldCheck from './FieldCheck.svelte';

  let {
    error,
    busy,
    onreview,
    oncancel,
  }: {
    error: string | null;
    busy: boolean;
    onreview: (change: ConfigChange) => void;
    oncancel: () => void;
  } = $props();

  const MAX_SKILL_BYTES = 512_000;
  const MAX_SKILL_FILES = 100;
  const PLACEHOLDER = `---
name: my-skill
description: What this skill does and when to use it
---

# Instructions
`;

  let mode = $state<'paste' | 'folder'>('paste');
  let name = $state('');
  let text = $state('');
  let folderLabel = $state('');
  let folderFiles = $state<{ path: string; contentBase64: string }[] | null>(null);
  let reading = $state(false);
  let fileInput = $state<HTMLInputElement | null>(null);
  let localError = $state<string | null>(null);
  const NAME_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
  const nameState = $derived(!name.trim() ? 'idle' : NAME_RE.test(name.trim()) ? 'ok' : 'typing');
  const textInfo = $derived(frontmatterInfo(text));
  const textState = $derived(!text.trim() ? 'idle' : textInfo?.name && textInfo.description ? 'ok' : 'typing');
  let shake = $state<'name' | 'text' | null>(null);
  let shakeTimer: ReturnType<typeof setTimeout> | undefined;
  function shakeField(field: 'name' | 'text') {
    clearTimeout(shakeTimer);
    shake = null;
    requestAnimationFrame(() => {
      shake = field;
      shakeTimer = setTimeout(() => (shake = null), 450);
    });
  }

  function directoryInput(node: HTMLInputElement) {
    node.webkitdirectory = true;
    node.multiple = true;
  }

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

  function onPasteInput() {
    const detected = frontmatterInfo(text)?.name;
    if (detected) name = detected;
  }

  function toBase64(source: Uint8Array | ArrayBuffer) {
    const bytes = source instanceof Uint8Array ? source : new Uint8Array(source);
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    return btoa(binary);
  }

  async function onFolderChange(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const picked = [...(input.files ?? [])];
    input.value = '';
    if (!picked.length) return;
    localError = null;
    reading = true;
    try {
      if (picked.length > MAX_SKILL_FILES) throw new Error(t('A skill can contain at most {max} files.', { max: MAX_SKILL_FILES }));
      let total = 0;
      let root = '';
      const files: { path: string; contentBase64: string }[] = [];
      let skillText: string | null = null;
      for (const file of picked) {
        const parts = (file.webkitRelativePath || file.name).split('/');
        if (!root) root = parts.length > 1 ? (parts[0] ?? '') : '';
        const path = parts.length > 1 ? parts.slice(1).join('/') : (parts[0] ?? '');
        if (!path) continue;
        total += file.size;
        if (total > MAX_SKILL_BYTES) throw new Error(t('Skill files are too large (limit 500 KB).'));
        const buffer = await file.arrayBuffer();
        if (path === 'SKILL.md') skillText = new TextDecoder().decode(buffer);
        files.push({ path, contentBase64: toBase64(buffer) });
      }
      if (skillText === null) throw new Error(t('Choose a folder with SKILL.md at its root.'));
      const detected = frontmatterInfo(skillText)?.name;
      if (detected) name = detected;
      folderLabel = root || files[0]?.path.split('/')[0] || 'skill';
      folderFiles = files;
    } catch (err) {
      folderFiles = null;
      folderLabel = '';
      localError = err instanceof Error ? err.message : String(err);
    } finally {
      reading = false;
    }
  }

  function review() {
    localError = null;
    const skillName = name.trim();
    if (!skillName) {
      localError = t('Enter a skill name.');
      shakeField('name');
      return;
    }
    if (!NAME_RE.test(skillName)) {
      localError = t('Skill names use lowercase letters, numbers and hyphens (max 64).');
      shakeField('name');
      return;
    }
    let files = folderFiles;
    if (mode === 'paste') {
      if (!text.trim()) {
        localError = t('Paste a SKILL.md first.');
        shakeField('text');
        return;
      }
      const info = frontmatterInfo(text);
      if (!info) {
        localError = t('SKILL.md must start with YAML frontmatter (---).');
        shakeField('text');
        return;
      }
      if (!info.name) {
        localError = t('SKILL.md frontmatter needs a name.');
        shakeField('text');
        return;
      }
      if (info.name !== skillName) {
        localError = t('The skill name must match "name: {name}" in SKILL.md.', { name: info.name });
        shakeField('name');
        return;
      }
      if (!info.description) {
        localError = t('SKILL.md frontmatter needs a description.');
        shakeField('text');
        return;
      }
      files = [{ path: 'SKILL.md', contentBase64: toBase64(new TextEncoder().encode(text)) }];
    } else if (!files || files.length === 0) {
      localError = t('Choose a skill folder first.');
      return;
    }
    onreview({ kind: 'skill_add', scope: 'user', name: skillName, files });
  }
</script>

<div class="flex min-h-0 flex-col gap-3">
  <div class="flex gap-1 rounded-lg bg-muted p-0.5">
    <button
      type="button"
      class="flex-1 rounded-md px-2 py-1 text-xs transition-colors {mode === 'paste' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}"
      onclick={() => (mode = 'paste')}
    >{t('Paste SKILL.md')}</button>
    <button
      type="button"
      class="flex-1 rounded-md px-2 py-1 text-xs transition-colors {mode === 'folder' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}"
      onclick={() => (mode = 'folder')}
    >{t('Choose folder')}</button>
  </div>

  <div class="flex flex-col gap-2 overflow-y-auto pr-0.5">
    <label class="flex flex-col gap-1 text-xs text-muted-foreground">
      {t('Skill name')}
      <FieldCheck state={nameState} shake={shake === 'name'}>
        <Input bind:value={name} placeholder="my-skill" class="h-8 font-code text-sm" />
      </FieldCheck>
    </label>

    {#if mode === 'paste'}
      <label class="flex flex-col gap-1 text-xs text-muted-foreground">
        {t('SKILL.md')}
        <FieldCheck state={textState} shake={shake === 'text'}>
          <Textarea bind:value={text} oninput={onPasteInput} rows={9} class="min-h-40 font-code text-xs" placeholder={PLACEHOLDER} />
        </FieldCheck>
      </label>
    {:else}
      <input bind:this={fileInput} type="file" hidden use:directoryInput onchange={onFolderChange} />
      <Button variant="outline" size="sm" class="w-full" disabled={reading} onclick={() => fileInput?.click()}>
        <FolderOpen /> {reading ? t('Reading folder…') : folderFiles ? t('Choose another folder') : t('Choose skill folder')}
      </Button>
      {#if folderFiles}
        <p class="text-xs text-muted-foreground">{t('{folder}: {count} files', { folder: folderLabel, count: folderFiles.length })}</p>
      {/if}
    {/if}

    <p class="text-xs leading-relaxed text-muted-foreground">
      {t('SKILL.md needs YAML frontmatter with name and description. A folder can include supporting files up to 500 KB.')}
    </p>
    {#if localError ?? error}
      <p class="text-xs text-destructive" role="alert">{localError ?? error}</p>
    {/if}
  </div>

  <div class="flex shrink-0 justify-end gap-2">
    <Button variant="ghost" size="sm" onclick={oncancel} disabled={busy}>{t('Cancel')}</Button>
    <Button size="sm" onclick={review} disabled={busy || reading}>{busy ? t('Preparing diff…') : t('Review changes')}</Button>
  </div>
</div>
