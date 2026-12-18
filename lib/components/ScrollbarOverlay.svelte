<script lang="ts">
  import { onMount } from 'svelte';

  type Axis = 'x' | 'y';
  type Track = { x?: HTMLDivElement; y?: HTMLDivElement };

  const MIN_THUMB = 20;
  const EXCLUDED = '.overlay-scrollbar-layer, .scrollbar-none, [data-scrollbar="none"]';

  onMount(() => {
    const layer = document.createElement('div');
    layer.className = 'overlay-scrollbar-layer';
    layer.setAttribute('aria-hidden', 'true');
    document.body.append(layer);

    const tracks = new Map<HTMLElement, Track>();
    const observed = new WeakSet<HTMLElement>();
    let active: HTMLElement | null = null;
    let frame = 0;
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;

    function makeThumb(el: HTMLElement, axis: Axis) {
      const thumb = document.createElement('div');
      thumb.className = 'overlay-scrollbar-thumb';
      thumb.dataset.axis = axis;
      thumb.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        event.stopPropagation();
        const start = axis === 'y' ? event.clientY : event.clientX;
        const startScroll = axis === 'y' ? el.scrollTop : el.scrollLeft;
        const thumbSize = axis === 'y' ? thumb.offsetHeight : thumb.offsetWidth;
        const clientSize = axis === 'y' ? el.clientHeight : el.clientWidth;
        const scrollSize = axis === 'y' ? el.scrollHeight : el.scrollWidth;
        const maxScroll = scrollSize - clientSize;
        const travel = clientSize - thumbSize;
        if (maxScroll <= 0 || travel <= 0) return;

        thumb.setPointerCapture(event.pointerId);
        const move = (next: PointerEvent) => {
          const delta = (axis === 'y' ? next.clientY : next.clientX) - start;
          const nextScroll = startScroll + (delta * maxScroll) / travel;
          if (axis === 'y') el.scrollTop = nextScroll;
          else el.scrollLeft = nextScroll;
        };
        const end = () => {
          thumb.removeEventListener('pointermove', move);
          thumb.removeEventListener('pointerup', end);
          thumb.removeEventListener('pointercancel', end);
        };
        thumb.addEventListener('pointermove', move);
        thumb.addEventListener('pointerup', end);
        thumb.addEventListener('pointercancel', end);
      });
      layer.append(thumb);
      return thumb;
    }

    function scrollable(el: HTMLElement) {
      if (el.closest(EXCLUDED)) return { x: false, y: false };
      const style = getComputedStyle(el);
      return {
        x: /(auto|scroll|overlay)/.test(style.overflowX) && el.scrollWidth - el.clientWidth > 1,
        y: /(auto|scroll|overlay)/.test(style.overflowY) && el.scrollHeight - el.clientHeight > 1,
      };
    }

    function ensure(el: HTMLElement, axis: Axis) {
      const track = tracks.get(el) ?? {};
      tracks.set(el, track);
      if (!track[axis]) track[axis] = makeThumb(el, axis);
      if (!observed.has(el)) {
        observed.add(el);
        resizeObserver.observe(el);
      }
      return track[axis]!;
    }

    function paint(el: HTMLElement, axis: Axis) {
      const state = scrollable(el);
      const track = tracks.get(el);
      if (!track) return;
      const thumb = track[axis];
      if (!thumb) return;
      if (el !== active || !state[axis] || !el.isConnected) {
        thumb.style.display = 'none';
        return;
      }

      const rect = el.getBoundingClientRect();
      const clientSize = axis === 'y' ? el.clientHeight : el.clientWidth;
      const scrollSize = axis === 'y' ? el.scrollHeight : el.scrollWidth;
      const scrollPos = axis === 'y' ? el.scrollTop : el.scrollLeft;
      if (clientSize <= 0 || scrollSize <= clientSize) {
        thumb.style.display = 'none';
        return;
      }

      const bar = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--scrollbar-size')) || 3;
      const thumbSize = Math.max(MIN_THUMB, Math.min(clientSize, (clientSize * clientSize) / scrollSize));
      const travel = clientSize - thumbSize;
      const offset = travel > 0 ? (scrollPos / (scrollSize - clientSize)) * travel : 0;
      const x = axis === 'y'
        ? rect.left + el.clientLeft + el.clientWidth - bar
        : rect.left + el.clientLeft + offset;
      const y = axis === 'y'
        ? rect.top + el.clientTop + offset
        : rect.top + el.clientTop + el.clientHeight - bar;

      thumb.style.display = 'block';
      thumb.style.height = axis === 'y' ? `${thumbSize}px` : '';
      thumb.style.width = axis === 'x' ? `${thumbSize}px` : '';
      thumb.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    }

    function defaultActive() {
      let best: HTMLElement | null = null;
      let bestArea = 0;
      for (const [el] of tracks) {
        const state = scrollable(el);
        if (!state.x && !state.y) continue;
        const area = el.clientWidth * el.clientHeight;
        if (area > bestArea) {
          best = el;
          bestArea = area;
        }
      }
      return best;
    }

    function owner(node: EventTarget | null) {
      if (!(node instanceof Element)) return null;
      for (let el: HTMLElement | null = node as HTMLElement; el; el = el.parentElement) {
        if (tracks.has(el)) return el;
      }
      return null;
    }

    function activate(node: EventTarget | null) {
      const next = owner(node);
      if (!next) return;
      const state = scrollable(next);
      if (!state.x && !state.y) return;
      active = next;
      scheduleUpdate();
    }

    function update() {
      frame = 0;
      if (!active || !active.isConnected) active = defaultActive();
      for (const [el, track] of tracks) {
        if (!el.isConnected) {
          resizeObserver.unobserve(el);
          for (const thumb of [track.x, track.y]) thumb?.remove();
          tracks.delete(el);
          continue;
        }
        const state = scrollable(el);
        if (state.y) ensure(el, 'y');
        if (state.x) ensure(el, 'x');
        paint(el, 'y');
        paint(el, 'x');
      }
    }

    function scheduleUpdate() {
      if (!frame) frame = requestAnimationFrame(update);
    }

    function refresh() {
      for (const el of document.body.querySelectorAll<HTMLElement>('*')) {
        if (el.closest(EXCLUDED)) continue;
        const state = scrollable(el);
        if (state.y) ensure(el, 'y');
        if (state.x) ensure(el, 'x');
      }
      if (!active || !active.isConnected) {
        active = defaultActive();
      } else {
        const state = scrollable(active);
        if (!state.x && !state.y) active = defaultActive();
      }
      scheduleUpdate();
    }

    function scheduleRefresh() {
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(refresh, 120);
    }

    const resizeObserver = new ResizeObserver(scheduleUpdate);
    const mutationObserver = new MutationObserver((records) => {
      if (!records.every((record) => layer.contains(record.target))) scheduleRefresh();
    });
    mutationObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
    const onScroll = (event: Event) => activate(event.target);
    const onPointerOver = (event: PointerEvent) => activate(event.target);
    document.addEventListener('scroll', onScroll, true);
    document.addEventListener('pointerover', onPointerOver, true);
    window.addEventListener('resize', scheduleRefresh);
    refresh();

    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(refreshTimer);
      resizeObserver.disconnect();
      mutationObserver.disconnect();
      document.removeEventListener('scroll', onScroll, true);
      document.removeEventListener('pointerover', onPointerOver, true);
      window.removeEventListener('resize', scheduleRefresh);
      layer.remove();
    };
  });
</script>
