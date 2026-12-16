<script lang="ts">
  import { t } from '../i18n.svelte';
  import Blocks from '@lucide/svelte/icons/blocks';
  import MousePointerClick from '@lucide/svelte/icons/mouse-pointer-click';
  import PanelTop from '@lucide/svelte/icons/panel-top';
  import Wordmark from './Wordmark.svelte';

  const hints = [
    { icon: PanelTop, text: 'Reads the page you share' },
    { icon: MousePointerClick, text: 'Pick elements to ask about' },
    { icon: Blocks, text: 'Uses your MCP servers and skills' },
  ] as const;
</script>

<div class="flex w-full flex-col items-center px-1 pt-10 text-center">
  <Wordmark class="mb-3.5 w-full max-w-56 text-foreground" />
  <p class="text-sm text-secondary-foreground">{t('Your local Claude Code, in the browser.')}</p>
  <ul class="mt-8 flex flex-col gap-2.5 text-xs text-muted-foreground">
    {#each hints as hint (hint.text)}
      <li class="flex items-center gap-2">
        <hint.icon class="size-3.5 shrink-0" />
        {t(hint.text)}
      </li>
    {/each}
  </ul>
</div>
