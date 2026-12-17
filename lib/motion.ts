import { cubicOut } from 'svelte/easing';

/** A chip leaving a row shrinks and fades; the layout closes once it is gone. */
export function chipOut(_node: Element) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  return {
    duration: reduced ? 0 : 170,
    easing: cubicOut,
    css: (t: number) => `opacity: ${t}; transform: scale(${0.86 + t * 0.14}); pointer-events: none;`,
  };
}
