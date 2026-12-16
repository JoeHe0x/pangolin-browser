<script lang="ts">
  // 5x7 pixel glyphs spelling PANGOLIN; one path keeps the mark crisp at any width.
  let { class: className = '' }: { class?: string } = $props();
  const PATH =
    'M0 0h4v1h-4z M0 1h1v1h-1z M4 1h1v1h-1z M0 2h1v1h-1z M4 2h1v1h-1z M0 3h4v1h-4z M0 4h1v1h-1z M0 5h1v1h-1z M0 6h1v1h-1z M7 0h3v1h-3z M6 1h1v1h-1z M10 1h1v1h-1z M6 2h1v1h-1z M10 2h1v1h-1z M6 3h5v1h-5z M6 4h1v1h-1z M10 4h1v1h-1z M6 5h1v1h-1z M10 5h1v1h-1z M6 6h1v1h-1z M10 6h1v1h-1z M12 0h1v1h-1z M16 0h1v1h-1z M12 1h2v1h-2z M16 1h1v1h-1z M12 2h1v1h-1z M14 2h1v1h-1z M16 2h1v1h-1z M12 3h1v1h-1z M15 3h2v1h-2z M12 4h1v1h-1z M16 4h1v1h-1z M12 5h1v1h-1z M16 5h1v1h-1z M12 6h1v1h-1z M16 6h1v1h-1z M19 0h3v1h-3z M18 1h1v1h-1z M22 1h1v1h-1z M18 2h1v1h-1z M18 3h1v1h-1z M20 3h3v1h-3z M18 4h1v1h-1z M22 4h1v1h-1z M18 5h1v1h-1z M22 5h1v1h-1z M19 6h3v1h-3z M25 0h3v1h-3z M24 1h1v1h-1z M28 1h1v1h-1z M24 2h1v1h-1z M28 2h1v1h-1z M24 3h1v1h-1z M28 3h1v1h-1z M24 4h1v1h-1z M28 4h1v1h-1z M24 5h1v1h-1z M28 5h1v1h-1z M25 6h3v1h-3z M30 0h1v1h-1z M30 1h1v1h-1z M30 2h1v1h-1z M30 3h1v1h-1z M30 4h1v1h-1z M30 5h1v1h-1z M30 6h5v1h-5z M36 0h5v1h-5z M38 1h1v1h-1z M38 2h1v1h-1z M38 3h1v1h-1z M38 4h1v1h-1z M38 5h1v1h-1z M36 6h5v1h-5z M42 0h1v1h-1z M46 0h1v1h-1z M42 1h2v1h-2z M46 1h1v1h-1z M42 2h1v1h-1z M44 2h1v1h-1z M46 2h1v1h-1z M42 3h1v1h-1z M45 3h2v1h-2z M42 4h1v1h-1z M46 4h1v1h-1z M42 5h1v1h-1z M46 5h1v1h-1z M42 6h1v1h-1z M46 6h1v1h-1z';
</script>

<svg class={className} viewBox="0 0 47 7" role="img" aria-label="Pangolin">
  <path d={PATH} fill="currentColor" shape-rendering="crispEdges" />
</svg>
