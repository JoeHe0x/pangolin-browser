<script lang="ts" module>
  const GEAR = (() => {
    let d = '';
    for (let i = 0; i < 10; i++) {
      const a = (i * 36 * Math.PI) / 180;
      const b = ((i * 36 + 26) * Math.PI) / 180;
      const point = (r: number, angle: number) => `${(11 + r * Math.sin(angle)).toFixed(2)} ${(11 - r * Math.cos(angle)).toFixed(2)}`;
      d += (i ? 'L' : 'M') + point(8, a) + 'L' + point(5.2, b);
    }
    return d + 'Z';
  })();
</script>

<script lang="ts">
  let { spinning = false, class: className = '' }: { spinning?: boolean; class?: string } = $props();
</script>

<svg class="ratchet {className}" data-spin={spinning || undefined} viewBox="0 0 24 24" aria-hidden="true">
  <g class="ratchet-gear"><path d={GEAR} /><circle cx="11" cy="11" r="2" /></g>
  <path class="ratchet-pawl" d="M17 4L21 7L18 9Z" />
</svg>
