<script lang="ts">
  let { state = 'dirty', class: className = '' }: { state?: 'dirty' | 'saving' | 'saved'; class?: string } = $props();
</script>

<span class="checkpoint {className}" data-state={state} aria-hidden="true">
  <svg viewBox="0 0 24 24">
    <line class="cp-pole" x1="6" y1="3" x2="6" y2="21" />
    <path class="cp-flag" d="M6 4C9 2.5 11 6 14 4.5S17 4 18 5L18 11C16 10 14 11.5 12 12S8 13 6 12Z" />
    <circle class="cp-knob" cx="6" cy="3" r="1.2" />
  </svg>
</span>
