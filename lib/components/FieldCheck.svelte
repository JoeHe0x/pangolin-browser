<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    state,
    shake = false,
    children,
  }: {
    state: 'idle' | 'typing' | 'ok';
    shake?: boolean;
    children?: Snippet;
  } = $props();
</script>

<span class="field-check {shake ? 'field-shake' : ''}" data-state={state}>
  {@render children?.()}
  <svg class="field-mark" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M5 12.5L9.5 17L19 7.5" pathLength="1" />
  </svg>
  <i class="field-line" aria-hidden="true"></i>
</span>
