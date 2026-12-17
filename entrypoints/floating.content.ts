import { FLOATING_INBOX_KEY, getUiMode, TOGGLE_FLOATING, UI_MODE_KEY, type FloatingInbox } from '../lib/ui-mode';

/** Floating mode: a bottom-right ask bar (type and press Enter to send) and a logo that expands a chat window hosting the side panel page in an iframe. */
export default defineContentScript({
  matches: ['http://*/*', 'https://*/*'],
  async main() {
    const host = document.createElement('div');
    host.style.cssText = 'all:initial;position:fixed;right:20px;bottom:20px;z-index:2147483647;';
    const root = host.attachShadow({ mode: 'closed' });
    root.innerHTML = `
      <style>
        * { box-sizing: border-box; font-family: system-ui, sans-serif; }
        .bar { display: flex; gap: 12px; align-items: center; }
        .ask { width: 280px; height: 48px; padding: 0 20px; border: 0; border-radius: 24px; outline: 0; background: #26272b; color: #fff; font-size: 15px; box-shadow: 0 6px 24px rgb(0 0 0 / .25); }
        .ask::placeholder { color: #8b8d94; }
        .fab { touch-action: none; width: 48px; height: 48px; border: 0; border-radius: 14px; background: #26272b; color: #fff; font-size: 22px; cursor: pointer; box-shadow: 0 6px 24px rgb(0 0 0 / .25); }
        .win { position: relative; display: none; width: min(var(--w, 400px), calc(100vw - 40px)); height: min(var(--h, 640px), calc(100vh - 40px)); }
        .grip { position: absolute; top: -6px; left: -6px; width: 22px; height: 22px; cursor: nwse-resize; touch-action: none; }
        .frame { width: 100%; height: 100%; border: 1px solid rgb(0 0 0 / .12); border-radius: 20px; background: #fff; box-shadow: 0 12px 40px rgb(0 0 0 / .25); }
        .close { position: absolute; top: -10px; right: -10px; width: 28px; height: 28px; border: 0; border-radius: 50%; background: #26272b; color: #fff; font-size: 16px; line-height: 1; cursor: pointer; }
        :host(.open) .bar { display: none; }
        :host(.open) .win { display: block; }
      </style>
      <div class="bar"><input class="ask" placeholder="Ask Pangolin…" /><button class="fab" aria-label="Open Pangolin">🦔</button></div>
      <div class="win"><div class="grip" aria-label="Resize"></div><button class="close" aria-label="Close">×</button></div>`;
    const win = root.querySelector<HTMLElement>('.win')!;
    const ask = root.querySelector<HTMLInputElement>('.ask')!;
    const frameId = crypto.randomUUID();
    let frame: HTMLIFrameElement | undefined;

    const setOpen = (open: boolean) => {
      host.classList.toggle('open', open);
      if (open && !frame) {
        frame = document.createElement('iframe');
        frame.className = 'frame';
        frame.src = `${chrome.runtime.getURL('/sidepanel.html')}#${frameId}`;
        frame.allow = 'clipboard-read; clipboard-write';
        win.prepend(frame);
      }
    };
    // Keep typing away from the page's own shortcuts; Enter hands the text to the chat and opens it.
    for (const type of ['keydown', 'keyup', 'keypress'] as const) ask.addEventListener(type, (e) => e.stopPropagation());
    ask.addEventListener('keydown', (e) => {
      const text = ask.value.trim();
      if (e.key !== 'Enter' || e.isComposing || !text) return;
      ask.value = '';
      setOpen(true);
      void chrome.storage.local.set({ [FLOATING_INBOX_KEY]: { to: frameId, text, n: Date.now() } satisfies FloatingInbox });
    });
    // Drag the logo to move the bar (and the window, which opens from the same corner); a plain click still opens it.
    const fab = root.querySelector<HTMLElement>('.fab')!;
    const POS_KEY = 'pangolin.floatingPos';
    const place = (right: number, bottom: number) => {
      const { clientWidth: vw, clientHeight: vh } = document.documentElement;
      host.style.right = `${Math.min(Math.max(right, 0), vw - 68)}px`;
      host.style.bottom = `${Math.min(Math.max(bottom, 0), vh - 68)}px`;
    };
    void chrome.storage.local.get(POS_KEY).then((r) => {
      const pos = r[POS_KEY] as { right: number; bottom: number } | undefined;
      if (pos) place(pos.right, pos.bottom);
    });
    let dragged = false;
    fab.addEventListener('pointerdown', (e) => {
      fab.setPointerCapture(e.pointerId);
      dragged = false;
      const start = { x: e.clientX, y: e.clientY, right: parseFloat(host.style.right), bottom: parseFloat(host.style.bottom) };
      const move = (m: PointerEvent) => {
        if (!dragged && Math.hypot(m.clientX - start.x, m.clientY - start.y) < 4) return;
        dragged = true;
        place(start.right - (m.clientX - start.x), start.bottom - (m.clientY - start.y));
      };
      const up = () => {
        fab.removeEventListener('pointermove', move);
        fab.removeEventListener('pointerup', up);
        if (dragged) void chrome.storage.local.set({ [POS_KEY]: { right: parseFloat(host.style.right), bottom: parseFloat(host.style.bottom) } });
      };
      fab.addEventListener('pointermove', move);
      fab.addEventListener('pointerup', up);
    });
    fab.addEventListener('click', () => !dragged && setOpen(true));
    // Anchored bottom-right, so dragging the top-left corner grows the window up and to the left.
    const grip = root.querySelector<HTMLElement>('.grip')!;
    const SIZE_KEY = 'pangolin.floatingSize';
    const setSize = (w: number, h: number) => {
      win.style.setProperty('--w', `${Math.max(320, w)}px`);
      win.style.setProperty('--h', `${Math.max(400, h)}px`);
    };
    void chrome.storage.local.get(SIZE_KEY).then((r) => r[SIZE_KEY] && setSize((r[SIZE_KEY] as { w: number; h: number }).w, (r[SIZE_KEY] as { w: number; h: number }).h));
    grip.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      grip.setPointerCapture(e.pointerId);
      const { x, y } = { x: e.clientX, y: e.clientY };
      const { width, height } = win.getBoundingClientRect();
      if (frame) frame.style.pointerEvents = 'none'; // the iframe would otherwise swallow the drag
      const move = (m: PointerEvent) => setSize(width + x - m.clientX, height + y - m.clientY);
      const up = () => {
        grip.removeEventListener('pointermove', move);
        grip.removeEventListener('pointerup', up);
        if (frame) frame.style.pointerEvents = '';
        const r = win.getBoundingClientRect();
        void chrome.storage.local.set({ [SIZE_KEY]: { w: Math.round(r.width), h: Math.round(r.height) } });
      };
      grip.addEventListener('pointermove', move);
      grip.addEventListener('pointerup', up);
    });
    root.querySelector('.close')!.addEventListener('click', () => setOpen(false));
    // Clicking the page outside the window collapses it back to the bar; the chat keeps running in the hidden iframe.
    document.addEventListener('pointerdown', (e) => {
      if (host.classList.contains('open') && !e.composedPath().includes(host)) setOpen(false);
    }, true);
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg?.type === TOGGLE_FLOATING) setOpen(!host.classList.contains('open'));
    });

    const sync = async () => {
      if ((await getUiMode()) === 'floating') document.documentElement.append(host);
      else host.remove();
    };
    chrome.storage.onChanged.addListener((changes) => {
      if (UI_MODE_KEY in changes) void sync();
    });
    await sync();
  },
});
