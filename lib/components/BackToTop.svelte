<script lang="ts">
  import ArrowDown from '@lucide/svelte/icons/arrow-down';
  import { t } from '../i18n.svelte';
  import * as MessageScroller from '@/lib/components/ui/message-scroller';
  import Hint from './Hint.svelte';

  let { hidden = false }: { hidden?: boolean } = $props();

  const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  let arrow = $state<HTMLElement | null>(null);
  let shotTimer: ReturnType<typeof setTimeout> | undefined;

  function shoot() {
    if (behavior === 'auto') return;
    arrow?.animate(
      [
        { transform: 'none', opacity: 1 },
        { transform: 'translateY(-18px)', opacity: 0, offset: 0.4 },
        { transform: 'translateY(12px)', opacity: 0, offset: 0.41 },
        { transform: 'none', opacity: 1 },
      ],
      { duration: 700, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' },
    );
    clearTimeout(shotTimer);
    shotTimer = setTimeout(() => (shotTimer = undefined), 700);
  }

  $effect(() => () => clearTimeout(shotTimer));
</script>

{#if !hidden}
  <Hint content={t('Back to top')}>
    <MessageScroller.Button direction="start" {behavior} onclick={shoot}>
      <span bind:this={arrow} class="relative flex"><ArrowDown class="size-4" /></span>
      <span class="sr-only">{t('Back to top')}</span>
    </MessageScroller.Button>
  </Hint>
{/if}
