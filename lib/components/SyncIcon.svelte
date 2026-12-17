<script lang="ts">
  let { class: className = '' }: { class?: string } = $props();
  const ARC = 'M13.2 25.2A20 20 0 0 1 49.3 22M51.1 15.2L49.3 22L42.5 20.2';
</script>

<svg class="sync-icon {className}" viewBox="0 0 64 64" aria-hidden="true">
  <g class="sync-rot">
    <path d={ARC} />
    <path d={ARC} transform="rotate(180 32 32)" />
  </g>
  <circle class="sync-ring" cx="32" cy="32" r="20" />
  <path class="sync-check" d="M22 32.5L29 39.5L43 25.5" pathLength="1" />
</svg>
