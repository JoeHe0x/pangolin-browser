<script lang="ts">
  let { value, class: className = '' }: { value: string; class?: string } = $props();
  const DIGITS = '0123456789'.split('');
  const chars = $derived([...value]);
</script>

<span class="odometer {className}" aria-hidden="true">
  {#each chars as ch, i (i)}
    {#if /\d/.test(ch)}
      <span class="od-col">
        <span class="od-strip" style="--d: {ch}">
          {#each DIGITS as d (d)}<span>{d}</span>{/each}
        </span>
      </span>
    {:else}
      <span>{ch}</span>
    {/if}
  {/each}
</span>
<span class="sr-only">{value}</span>
