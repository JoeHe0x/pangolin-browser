<script lang="ts">
  let { class: className = '' }: { class?: string } = $props();
</script>

<svg class="warning-icon {className}" viewBox="0 0 80 80" aria-hidden="true">
  <path class="warn-tri" d="M40 11L72 66H8Z" />
  <g class="warn-ex">
    <path d="M40 31V47" />
    <circle cx="40" cy="56" r="3.2" />
  </g>
</svg>
