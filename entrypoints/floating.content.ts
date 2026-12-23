import zh from '../lib/locales/zh';
import { pendingUpdate, RELEASE_URL, UPDATE_KEY, type UpdateInfo } from '../lib/update';
import { CHAT_ACTIVITY_KEY, FLOATING_ACTION, FLOATING_FRAME, FLOATING_INBOX_KEY, FLOATING_READY, FLOATING_SHOWN, FLOATING_TAB_OPEN, FOCUS_FLOATING, GET_TAB_ZOOM, getUiMode, HOST_STATUS_KEY, IS_LEADER_TAB, OPEN_FLOATING_SETTINGS, TOGGLE_FLOATING, UI_MODE_KEY, type ChatActivity, type FloatingInbox } from '../lib/ui-mode';

/**
 * Floating mode: a logo resting peeking in from the right edge. A click brings it fully out; hovering then reveals a
 * one-line ask bar, and clicking opens a chat window hosting the side panel page in an iframe.
 */
export default defineContentScript({
  matches: ['http://*/*', 'https://*/*'],
  // Background registers it only in floating mode (see syncFloatingScript), so other modes never load it.
  registration: 'runtime',
  async main(ctx) {
    // Injected again into a tab that has this script (mode switched back, tab opened meanwhile): keep the first.
    const world = globalThis as { __pangolinFloating?: boolean };
    if (world.__pangolinFloating) return;
    world.__pangolinFloating = true;
    // After the extension reloads, pages keep the old script's UI with a dead connection: replace it with this one.
    document.querySelectorAll('[data-pangolin-floating]').forEach((old) => old.remove());
    // Hosts made by versions before the marker existed: a fixed, max-z-index div straight under <html>.
    for (const old of document.documentElement.children) {
      const el = old as HTMLElement;
      if (el.tagName === 'DIV' && el.style.position === 'fixed' && el.style.zIndex === '2147483647') el.remove();
    }
    // Outside floating mode this costs one storage read: no shadow DOM, no other keys, until the mode is switched.
    if ((await getUiMode()) !== 'floating') {
      await new Promise<void>((resolve) => {
        const onChange = (changes: Record<string, chrome.storage.StorageChange>) => {
          if (changes[UI_MODE_KEY]?.newValue !== 'floating') return;
          chrome.storage.onChanged.removeListener(onChange);
          resolve();
        };
        chrome.storage.onChanged.addListener(onChange);
      });
    }
    // The extension reloaded while this script waited: its chrome.* calls throw from here on (the template below uses
    // chrome.runtime.getURL). Leave without building any UI; the page gets a fresh script on its next load.
    if (!chrome.runtime?.id) return;
    const host = document.createElement('div');
    host.dataset.pangolinFloating = '';
    host.setAttribute('popover', 'manual');
    host.style.cssText =
      'all:initial;position:fixed;inset:auto;right:20px;bottom:20px;z-index:2147483647;margin:0;padding:0;border:0;background:transparent;overflow:visible;width:auto;height:auto;max-width:none;max-height:none;';
    const root = host.attachShadow({ mode: 'closed' });
    root.innerHTML = `
      <style>
        * { box-sizing: border-box; font-family: system-ui, sans-serif; }
        .bar { display: flex; align-items: center; transition: transform .38s var(--spring); }
        :host(:not(.shown)) .bar { transform: translateX(var(--hide, 0px)); }
        .ask { width: 0; height: 48px; padding: 0; margin-right: 0; border: 1px solid var(--line); border-radius: 24px; outline: 0; background: var(--bg); color: var(--fg); font-size: 15px; opacity: 0; transition: width .15s, padding .15s, margin .15s, opacity .15s; box-shadow: 0 6px 24px rgb(0 0 0 / .25); }
        .ask::placeholder { color: var(--muted); }
        :host(.shown) .bar:hover .ask, :host(.shown) .ask:focus { width: 280px; padding: 0 20px; margin-right: 12px; opacity: 1; }
        :host(.shown) .bar:hover .ask { transition-delay: .38s; } /* wait for the logo to finish sliding out */
        :host(.shown) .ask:focus { transition-delay: 0s; }
        .fab { position: relative; touch-action: none; width: 48px; height: 48px; border: 1px solid var(--line); border-radius: 14px; background: var(--bg) url("${chrome.runtime.getURL('/icon/48.png')}") center / 40px no-repeat; cursor: pointer; box-shadow: 0 6px 24px rgb(0 0 0 / .25); transition: transform .3s var(--spring), box-shadow .2s ease; }
        .fab:hover { transform: scale(1.06); }
        .fab:active { transform: scale(.92); transition-duration: .12s; }
        /* On the logo's left corner, which stays in view while it is tucked away. */
        .live { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
        .badge { position: absolute; top: -4px; left: -4px; display: none; width: 12px; height: 12px; border: 2px solid var(--bg); border-radius: 50%; }
        .badge[data-state="waiting"] { display: block; background: #a86f18; animation: ping 1.6s ease-out infinite; }
        .badge[data-state="done"] { display: block; background: #24845d; }
        :host(.dark) .badge[data-state="waiting"] { background: #d7a95d; }
        :host(.dark) .badge[data-state="done"] { background: #75c79b; }
        @keyframes ping { from { box-shadow: 0 0 0 0 rgb(168 111 24 / .6); } to { box-shadow: 0 0 0 10px rgb(168 111 24 / 0); } }
        /* The window grows up and to the left from the anchor corner; place() keeps it fully inside the viewport. */
        .win { position: relative; display: none; flex-direction: column; width: min(var(--w, 400px), calc(var(--vw, 100vw) - 24px)); height: min(var(--h, 640px), calc(var(--vh, 100vh) - 24px)); border-radius: 20px; background: var(--bg); box-shadow: 0 12px 40px rgb(0 0 0 / .25), 0 0 0 1px var(--line); transform-origin: 100% 100%; }
        :host { --bg: #fbfaf7; --fg: #1b1a17; --muted: #6b675d; --line: rgba(27, 26, 23, 0.12); --spring: linear(0, 0.006, 0.024 2.4%, 0.093 5.1%, 0.253 10.6%, 0.478 16.5%, 0.699 22.7%, 0.871 29.3%, 0.984 36.5%, 1.046 44.5%, 1.06 50.4%, 1.048 58%, 1.013 72%, 1.001 88%, 1); }
        :host(.dark) { --bg: #1b1a17; --fg: #ece6d8; --muted: #9d978a; --line: rgba(236, 230, 216, 0.11); }
        :host(.open) .win { display: flex; animation: win-in .34s var(--spring); }
        :host(.instant) .win { animation: none; } /* reopened after the tab moved to another page: no opening to show */
        :host(.open) .bar { display: none; }
        /* Opens from the docked corner, like the logo unfolding into the chat. */
        @keyframes win-in { from { transform: translate(10px, 14px) scale(.96); } }
        .handle { position: relative; display: flex; flex: none; align-items: center; gap: 8px; height: 30px; padding: 0 10px; border-bottom: 1px solid var(--line); border-radius: 20px 20px 0 0; background: var(--bg); color: var(--muted); font-size: 12px; font-weight: 500; cursor: grab; user-select: none; touch-action: none; }
        .handle:active { cursor: grabbing; }
        .handle:focus-visible { outline: 2px solid var(--muted); outline-offset: -2px; }
        .dots { width: 10px; height: 14px; background: radial-gradient(circle, var(--muted) 1.2px, transparent 1.6px) 0 0 / 5px 5px; opacity: .7; }
        .title { display: flex; align-items: center; gap: 6px; }
        .ver { font-size: 11px; font-weight: 400; opacity: .6; }
        .upd { display: none; width: 14px; height: 14px; color: var(--fg); }
        .upd[href] { display: block; }
        .upd svg { display: block; width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
        .upd:focus-visible { outline: 2px solid var(--muted); outline-offset: 2px; border-radius: 50%; }
        .status { display: none; width: 6px; height: 6px; border-radius: 50%; }
        .status[data-status="ready"] { display: block; background: #24845d; }
        .status[data-status="connecting"] { display: block; background: #a86f18; }
        .status[data-status="disconnected"] { display: block; background: #b4232f; }
        :host(.dark) .status[data-status="ready"] { background: #75c79b; }
        :host(.dark) .status[data-status="connecting"] { background: #d7a95d; }
        :host(.dark) .status[data-status="disconnected"] { background: #e06c75; }
        .tools { position: absolute; right: 6px; display: flex; gap: 2px; }
        .tool { display: grid; place-items: center; width: 22px; height: 22px; padding: 0; border: 0; border-radius: 6px; background: transparent; color: var(--muted); cursor: pointer; transition: background .15s, color .15s; }
        .tool svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
        .tool:hover { background: var(--line); color: var(--fg); }
        .tool.on { background: var(--fg); color: var(--bg); }
        .tool.on svg { fill: currentColor; }
        :host(.max) .win { width: calc(var(--vw) - 24px); height: calc(var(--vh) - 24px); } /* clientWidth excludes the page scrollbar */
        :host(.max) .edge { display: none; }
        .frame { flex: 1; min-height: 0; width: 100%; border: 0; border-radius: 0 0 20px 20px; background: var(--bg); } /* the theme's colour until the chat paints, not a white flash */
        .edge { position: absolute; touch-action: none; }
        .e-l, .e-r { top: 34px; bottom: 40px; width: 8px; cursor: ew-resize; }
        .e-l { left: -4px; } .e-r { right: -4px; }
        .e-t, .e-b { left: 40px; right: 40px; height: 8px; cursor: ns-resize; }
        .e-t { top: -4px; } .e-b { bottom: -4px; }
        .e-tl, .e-tr, .e-bl, .e-br { width: 20px; height: 20px; }
        .e-tl { top: -4px; left: -4px; cursor: nwse-resize; } .e-br { bottom: -4px; right: -4px; cursor: nwse-resize; }
        .e-tr { top: -4px; right: -4px; cursor: nesw-resize; } .e-bl { bottom: -4px; left: -4px; cursor: nesw-resize; }
        /* Forced colors drop backgrounds and shadows: keep the status dots, and show focus and the pressed pin. */
        @media (forced-colors: active) {
          .badge, .status { forced-color-adjust: none; }
          .ask:focus-visible, .fab:focus-visible, .tool:focus-visible { outline: 2px solid Highlight; outline-offset: 2px; }
          .tool.on { outline: 2px solid Highlight; outline-offset: -2px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .bar, .ask, .tool, .fab { transition: none; }
          :host(.open) .win, .badge[data-state] { animation: none; }
        }
      </style>
      <div class="live" role="status"></div>
      <div class="bar"><input class="ask" tabindex="-1" inert placeholder="Ask Pangolin…" /><button class="fab" tabindex="-1" aria-label="Open Pangolin"><span class="badge"></span></button></div>
      <div class="win">
        <div class="handle" role="group" tabindex="0" aria-label="Move"><span class="dots"></span><span class="title"><span class="status" data-status="connecting" aria-hidden="true"></span>Pangolin<span class="ver">v${chrome.runtime.getManifest().version}</span><a class="upd" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="m16 12-4-4-4 4M12 16V8"/></svg></a></span><div class="tools"><button class="tool" data-action="history" aria-label="Chat history" title="Chat history"><svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/></svg></button><button class="tool" data-action="new" aria-label="New chat" title="New chat"><svg viewBox="0 0 24 24"><path d="M5 12h14M12 5v14"/></svg></button><button class="tool" data-action="extensions" aria-label="Extensions" title="Extensions"><svg viewBox="0 0 24 24"><rect width="7" height="7" x="14" y="3" rx="1"/><path d="M10 21V8a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5a1 1 0 0 0-1-1H3"/></svg></button><button class="tool settings" aria-label="Settings" title="Settings"><svg viewBox="0 0 24 24"><path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"/><circle cx="12" cy="12" r="3"/></svg></button><button class="tool max" aria-label="Fullscreen" title="Fullscreen"><svg viewBox="0 0 24 24"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg></button><button class="tool pin" aria-label="Pin" title="Pin" aria-pressed="false"><svg viewBox="0 0 24 24"><path d="M12 17v5M9 3h6l-1 7 4 4v3H6v-3l4-4z"/></svg></button><button class="tool close" aria-label="Close" title="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div></div>
        <div class="edge e-l" data-edge="l"></div>
        <div class="edge e-r" data-edge="r"></div>
        <div class="edge e-t" data-edge="t"></div>
        <div class="edge e-b" data-edge="b"></div>
        <div class="edge e-tl" data-edge="tl"></div>
        <div class="edge e-tr" data-edge="tr"></div>
        <div class="edge e-bl" data-edge="bl"></div>
        <div class="edge e-br" data-edge="br"></div>
      </div>`;
    const win = root.querySelector<HTMLElement>('.win')!;
    const ask = root.querySelector<HTMLInputElement>('.ask')!;
    const fab = root.querySelector<HTMLElement>('.fab')!;
    const handle = root.querySelector<HTMLElement>('.handle')!;
    const pin = root.querySelector<HTMLElement>('.pin')!;
    const settingsButton = root.querySelector<HTMLElement>('.settings')!;
    const maxButton = root.querySelector<HTMLElement>('.max')!;
    const closeButton = root.querySelector<HTMLElement>('.close')!;
    const status = root.querySelector<HTMLElement>('.status')!;
    const badge = root.querySelector<HTMLElement>('.badge')!;
    const live = root.querySelector<HTMLElement>('.live')!;
    const upd = root.querySelector<HTMLAnchorElement>('.upd')!;
    let update: string | undefined;
    let frameId = crypto.randomUUID();
    let frame: HTMLIFrameElement | undefined;
    let frameReady = false;
    let focusOnLoad = false;
    let pinned = false;
    let activity: ChatActivity | undefined;
    let pageZoom = 1;
    let zoomSequence = 0;

    const POS_KEY = 'pangolin.floatingPos';
    const SIZE_KEY = 'pangolin.floatingSize';
    const WIN_POS_KEY = 'pangolin.floatingWinPos'; // where the window was last dragged (or resized) to, for every tab
    type WinPos = { right: number; bottom: number };
    let winPos: WinPos | undefined;
    const PIN_KEY = 'pangolin.floatingPinned';
    const PINNED_OPEN_KEY = 'pangolin.floatingPinnedOpen'; // while pinned, whether the window is open, for every tab
    const PEEK = 18; // px of the logo left visible while tucked away
    const DOCK_RIGHT = 0; // the logo always hugs the right edge of the page
    const DOCK_BOTTOM = 20;
    const uiScale = () => 1 / pageZoom;
    // The floating UI counter-scales the page so its controls stay at 100%; these convert pointer deltas and
    // getBoundingClientRect() values back into that fixed-size coordinate space.
    const toUiPixels = (pagePixels: number) => pagePixels / uiScale();
    const localViewport = () => {
      const { clientWidth, clientHeight } = document.documentElement;
      return { vw: clientWidth / uiScale(), vh: clientHeight / uiScale() };
    };
    const readTabZoom = async (): Promise<number | null> => {
      try {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const zoom = await Promise.race([
          chrome.runtime.sendMessage({ type: GET_TAB_ZOOM }),
          new Promise<null>((resolve) => {
            timer = setTimeout(() => resolve(null), 1000);
          }),
        ]);
        clearTimeout(timer);
        return typeof zoom === 'number' && Number.isFinite(zoom) && zoom > 0 ? zoom : null;
      } catch {
        return null;
      }
    };
    const setPageZoom = (zoom: number) => {
      pageZoom = zoom;
      host.style.zoom = String(uiScale());
    };

    // Follow the app's Theme and Language settings (same storage key as lib/appearance.svelte.ts; `system` follows
    // the OS, `auto` the browser language, like lib/i18n.svelte.ts).
    const APPEARANCE_KEY = 'pangolin.appearance';
    type Appearance = { theme?: string; language?: string } | undefined;
    const osDark = matchMedia('(prefers-color-scheme: dark)');
    let theme = 'system';
    let language = 'auto';
    const t = (text: string) =>
      language === 'zh' || (language === 'auto' && navigator.language.toLowerCase().startsWith('zh')) ? (zh[text] ?? text) : text;
    const label = (el: HTMLElement, text: string) => {
      el.title = el.ariaLabel = t(text);
    };
    const applyLanguage = () => {
      ask.placeholder = t('Ask Pangolin…');
      const note = activity === 'waiting' ? 'Pangolin is waiting for your confirmation' : activity === 'done' ? 'Pangolin finished replying' : '';
      fab.ariaLabel = note ? t(note) : t('Open Pangolin');
      fab.title = note ? t(note) : '';
      handle.ariaLabel = t('Move window: arrow keys move it, Shift + arrow keys resize it');
      label(settingsButton, 'Host status and settings');
      label(maxButton, host.classList.contains('max') ? 'Exit fullscreen' : 'Fullscreen');
      label(pin, pinned ? 'Unpin' : 'Pin');
      label(closeButton, 'Close');
      upd.title = upd.ariaLabel = update ? `${t('Update available')}: v${update}` : '';
    };
    const setUpdate = (info: UpdateInfo | undefined) => {
      update = pendingUpdate(info);
      if (update) upd.href = RELEASE_URL;
      else upd.removeAttribute('href');
      applyLanguage();
    };
    const setStatus = (value: unknown) => {
      const next = value === 'ready' || value === 'disconnected' ? value : 'connecting';
      status.dataset.status = next;
    };
    const applyTheme = () => host.classList.toggle('dark', theme === 'dark' || (theme === 'system' && osDark.matches));
    osDark.addEventListener('change', applyTheme, { signal: ctx.signal });
    void chrome.storage.local.get(APPEARANCE_KEY).then((r) => {
      const saved = r[APPEARANCE_KEY] as Appearance;
      theme = saved?.theme ?? 'system';
      language = saved?.language ?? 'auto';
      applyTheme();
      applyLanguage();
    });
    applyTheme();

    const isOpen = () => host.classList.contains('open');
    const size = { w: 400, h: 640 }; // the window's wanted size; its CSS caps it to the viewport
    /** Keep the anchor corner inside the viewport; while open, the whole window must fit so moving never resizes it. */
    const place = (right: number, bottom: number) => {
      const { vw, vh } = localViewport();
      const w = isOpen() ? Math.min(size.w, vw - 24) : 68;
      const h = isOpen() ? Math.min(size.h, vh - 24) : 68;
      const r = Math.min(Math.max(right, 12), vw - w - 12);
      const b = Math.min(Math.max(bottom, 12), vh - h - 12);
      host.style.right = `${r}px`;
      host.style.bottom = `${b}px`;
      host.style.setProperty('--vw', `${vw}px`);
      host.style.setProperty('--vh', `${vh}px`);
      host.style.setProperty('--right', `${r}px`);
      host.style.setProperty('--bottom', `${b}px`);
      host.style.setProperty('--hide', `${r + 48 - PEEK}px`);
    };
    /** The logo hugs the right edge; dragging only slides it up and down along that edge. */
    let barBottom = DOCK_BOTTOM;
    const placeBar = (bottom: number) => {
      const { vw, vh } = localViewport();
      barBottom = Math.min(Math.max(bottom, 12), Math.max(12, vh - 68 - 12));
      host.style.right = `${DOCK_RIGHT}px`;
      host.style.bottom = `${barBottom}px`;
      host.style.setProperty('--vw', `${vw}px`);
      host.style.setProperty('--vh', `${vh}px`);
      host.style.setProperty('--hide', `${DOCK_RIGHT + 48 - PEEK}px`);
    };
    const here = () => place(parseFloat(host.style.right), parseFloat(host.style.bottom));
    const reposition = () => (isOpen() ? here() : placeBar(barBottom));

    // The host itself is a manual popover, so page <dialog>s, popovers and fullscreen elements share the top layer
    // with it instead of always painting over it. Re-showing moves it above a top-layer element that opened later.
    let topLayerObserver: MutationObserver | undefined;
    let raiseTimer: ReturnType<typeof setTimeout> | undefined;
    const raiseHost = () => {
      if (!host.isConnected) return;
      const focused = root.activeElement;
      try {
        if (host.matches(':popover-open')) host.hidePopover();
        host.showPopover();
        if (focused instanceof HTMLElement && focused.isConnected && root.activeElement !== focused) {
          focused.focus({ preventScroll: true });
        }
      } catch {}
    };
    const queueRaise = () => {
      if (raiseTimer !== undefined) return;
      raiseTimer = setTimeout(() => {
        raiseTimer = undefined;
        raiseHost();
      }, 0);
    };
    const watchTopLayer = () => {
      if (topLayerObserver) return;
      topLayerObserver = new MutationObserver((records) => {
        if (host.isConnected && records.some((record) => record.target instanceof HTMLDialogElement && record.target.open)) {
          queueRaise();
        }
      });
      topLayerObserver.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['open'] });
    };
    const unwatchTopLayer = () => {
      topLayerObserver?.disconnect();
      topLayerObserver = undefined;
    };
    // After the extension reloads, this script keeps running in the page with a dead connection and every chrome.*
    // call throws "Extension context invalidated": detect it and remove the UI and the page-level listeners.
    // ctx only notices when asked, hence the cheap periodic check.
    ctx.setInterval(() => {}, 2000);
    ctx.onInvalidated(() => {
      unwatchTopLayer();
      clearTimeout(raiseTimer);
      host.remove();
    });
    addEventListener(
      'toggle',
      (e) => {
        if (!host.isConnected) return;
        const el = e.target;
        if (el !== host && el instanceof HTMLElement && el.matches(':popover-open') && !host.contains(el)) queueRaise();
      },
      { capture: true, signal: ctx.signal },
    );
    document.addEventListener(
      'focusin',
      (e) => {
        if (!host.isConnected || e.composedPath().includes(host)) return;
        const target = e.target;
        if (target instanceof Element && target.closest('dialog:modal')) queueRaise();
      },
      { capture: true, signal: ctx.signal },
    );
    document.addEventListener(
      'fullscreenchange',
      () => {
        if (host.isConnected && document.fullscreenElement) queueRaise();
      },
      { signal: ctx.signal },
    );

    // Remember where keyboard focus was on the page, so closing the floating window does not strand it in a hidden
    // iframe. Clicks outside the window are left alone: they focus whatever the user clicked.
    let pageFocus: HTMLElement | null = null;
    const isPageFocusable = (node: EventTarget | null): node is HTMLElement =>
      node instanceof HTMLElement &&
      node !== document.body &&
      node !== document.documentElement &&
      !host.contains(node);
    if (isPageFocusable(document.activeElement)) pageFocus = document.activeElement;
    document.addEventListener(
      'focusin',
      (e) => {
        if (e.composedPath().includes(host)) return;
        if (isPageFocusable(e.target)) pageFocus = e.target;
      },
      { capture: true, signal: ctx.signal },
    );
    const restorePageFocus = () => {
      const saved = pageFocus;
      if (saved?.isConnected && !host.contains(saved)) {
        saved.focus({ preventScroll: true });
        if (document.activeElement === saved) return;
      }
      frame?.blur();
      const active = document.activeElement;
      if (active instanceof HTMLElement && active !== document.body && active !== document.documentElement) active.blur();
      if (document.activeElement === document.body || document.activeElement === document.documentElement) return;
      const body = document.body;
      if (!body) return;
      const previous = body.getAttribute('tabindex');
      body.setAttribute('tabindex', '-1');
      body.focus({ preventScroll: true });
      if (previous === null) body.removeAttribute('tabindex');
      else body.setAttribute('tabindex', previous);
    };

    // The chat iframe is created when the logo is revealed or hovered, before the window opens, so its app, leader
    // election and initial snapshot are already loading by the time the user clicks.
    function requestFrameFocus() {
      if (!isOpen() || !frame || !frameReady || !focusOnLoad) return;
      focusOnLoad = false;
      frame.contentWindow?.postMessage({ type: FOCUS_FLOATING, frameId }, '*');
    }
    function ensureFrame() {
      if (frame) return frame;
      // A new id for every iframe: background lets only the first frame that shows it run the chat.
      frameId = crypto.randomUUID();
      const id = frameId;
      frameReady = false;
      focusOnLoad = false;
      const created = (frame = document.createElement('iframe'));
      created.className = 'frame';
      created.allow = 'clipboard-read; clipboard-write';
      handle.after(created);
      // Load it once background knows the id, or the chat would find itself unannounced and stay blank.
      void chrome.runtime.sendMessage({ type: FLOATING_FRAME, frameId: id }).then(
        () => {
          if (frame === created) created.src = `${chrome.runtime.getURL('/sidepanel.html')}#${id}`;
        },
        () => {},
      );
      return created;
    }
    const prepareFrame = () => {
      if (host.isConnected) ensureFrame();
    };
    addEventListener(
      'message',
      (e) => {
        if (!frame || e.source !== frame.contentWindow) return;
        if ((e.data as { type?: string } | null)?.type !== FLOATING_READY) return;
        frameReady = true;
        requestFrameFocus();
      },
      { signal: ctx.signal },
    );

    // Every tab's chat iframe holds its own copy of the chat. One left in a background tab with its window closed only
    // costs memory: drop it after a while, and reopening loads it again. Never the leader's, which holds the host
    // connection and may be in the middle of a reply. Rescheduled whenever the window or the tab's visibility changes.
    // A pinned window follows the user from tab to tab, so the tabs left behind count as closed.
    const UNLOAD_AFTER = 10 * 60_000;
    let unloadTimer: ReturnType<typeof setTimeout> | undefined;
    const idle = () => !!frame && (!isOpen() || pinned) && host.isConnected && document.visibilityState === 'hidden';
    const scheduleUnload = () => {
      clearTimeout(unloadTimer);
      if (!idle()) return;
      unloadTimer = setTimeout(async () => {
        if (!idle() || !chrome.runtime?.id) return; // after an extension reload this script is dead
        if (await chrome.runtime.sendMessage({ type: IS_LEADER_TAB }).catch(() => true)) return;
        if (!idle()) return;
        if (isOpen()) setOpen(false, { animate: false }); // pinned: it opens again when the tab comes back to the front
        frame!.remove();
        frame = undefined;
        frameReady = false;
        focusOnLoad = false;
      }, UNLOAD_AFTER);
    };

    // Coming back from open (or a click elsewhere) tucks the logo away again. Only shown controls join the tab order.
    const setShown = (shown: boolean) => {
      host.classList.toggle('shown', shown);
      const tabIndex = shown && !isOpen() ? 0 : -1;
      ask.tabIndex = tabIndex;
      ask.inert = tabIndex < 0;
      fab.tabIndex = tabIndex;
      if (shown && host.isConnected) {
        raiseHost();
        if (document.visibilityState === 'visible') ensureFrame();
      }
    };

    // While the window is closed the logo tells what the chat needs: a confirmation (it also slides out, since the
    // agent is stuck until then) or a reply that finished. Seeing the open window in a shown tab clears "finished".
    const markSeen = () => {
      if (activity === 'done' && isOpen() && host.isConnected && document.visibilityState === 'visible' && chrome.runtime?.id) {
        void chrome.storage.local.remove(CHAT_ACTIVITY_KEY);
      }
    };
    const setActivity = (value: unknown) => {
      const before = activity;
      activity = value === 'waiting' || value === 'done' ? value : undefined;
      if (activity) badge.dataset.state = activity;
      else delete badge.dataset.state;
      applyLanguage();
      // The logo slides out for a confirmation, but only sighted users see that: say it once, when it starts waiting.
      live.textContent = activity === 'waiting' && before !== 'waiting' && !isOpen() && document.visibilityState === 'visible'
        ? t('Pangolin is waiting for your confirmation')
        : '';
      if (activity === 'waiting' && !isOpen()) setShown(true);
      markSeen();
    };
    const setOpen = (open: boolean, options: { animate?: boolean; focus?: boolean; restoreFocus?: boolean } = {}) => {
      const { animate = true, focus = open, restoreFocus = false } = options;
      const changed = open !== isOpen();
      if (open && changed && isPageFocusable(document.activeElement)) pageFocus = document.activeElement;
      host.classList.toggle('instant', !animate);
      host.classList.toggle('open', open);
      setShown(open);
      if (open && host.classList.contains('max')) place(12, 12);
      else if (open) place(winPos?.right ?? parseFloat(host.style.right), winPos?.bottom ?? parseFloat(host.style.bottom));
      else placeBar(barBottom); // the window may have been dragged; the logo goes back to its edge spot
      if (open) {
        ensureFrame();
        if (changed || focus) focusOnLoad = focus;
        requestFrameFocus();
      } else {
        focusOnLoad = false;
        if (restoreFocus) restorePageFocus();
      }
      scheduleUnload();
      markSeen();
      // Remember it for this tab, so it is still open on the next page the tab goes to.
      if (changed && chrome.runtime?.id) void chrome.runtime.sendMessage({ type: FLOATING_TAB_OPEN, open }).catch(() => {});
      // Pinned, opening or closing it in the tab in front decides it for the other tabs too.
      if (changed && pinned && document.visibilityState === 'visible' && chrome.runtime?.id) {
        void chrome.storage.local.set({ [PINNED_OPEN_KEY]: open });
      }
    };
    // A pinned window goes along to whichever tab comes to the front, opened or closed as it was last left.
    const followPinned = async () => {
      if (!host.isConnected || document.visibilityState !== 'visible' || !chrome.runtime?.id) return;
      const r = await chrome.storage.local.get([PIN_KEY, PINNED_OPEN_KEY]);
      // Pinned before the window followed tabs, nothing is recorded yet: leave this tab as it is.
      if (r[PIN_KEY] !== true || !(PINNED_OPEN_KEY in r) || !host.isConnected) return;
      const open = r[PINNED_OPEN_KEY] === true;
      if (open || isOpen()) setOpen(open, { animate: false, focus: false }); // already open: still move it to where it was last put
    };

    // Keep typing away from the page's own shortcuts; Enter hands the text to the chat and opens it.
    for (const type of ['keydown', 'keyup', 'keypress'] as const) ask.addEventListener(type, (e) => e.stopPropagation());
    ask.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !e.isComposing) {
        ask.value = '';
        ask.blur();
        setShown(false);
        restorePageFocus();
        return;
      }
      const text = ask.value.trim();
      if (e.key !== 'Enter' || e.isComposing || !text) return;
      ask.value = '';
      ask.blur();
      setOpen(true);
      void chrome.storage.local.set({ [FLOATING_INBOX_KEY]: { to: frameId, text, n: Date.now() } satisfies FloatingInbox });
    });

    // The logo slides only along the right edge; the window moves freely by its top handle.
    // Read the saved spot before the logo is attached, so it doesn't appear at the default and then jump.
    const saved = await chrome.storage.local.get([POS_KEY, WIN_POS_KEY, HOST_STATUS_KEY, CHAT_ACTIVITY_KEY, UPDATE_KEY]);
    setUpdate(saved[UPDATE_KEY] as UpdateInfo | undefined);
    winPos = saved[WIN_POS_KEY] as WinPos | undefined;
    const savedPos = saved[POS_KEY] as { bottom?: number } | undefined;
    setStatus(saved[HOST_STATUS_KEY]);
    setActivity(saved[CHAT_ACTIVITY_KEY]);
    barBottom = savedPos?.bottom ?? DOCK_BOTTOM; // placed once attached, when the page zoom is known
    let dragged = false;
    const draggable = (
      el: HTMLElement,
      move: (dx: number, dy: number, start: { right: number; bottom: number }) => void,
      end?: () => void,
    ) => {
      el.addEventListener('pointerdown', (e) => {
        if ((e.target as HTMLElement).closest('.tool, .upd')) return;
        el.setPointerCapture(e.pointerId);
        dragged = false;
        const start = { x: e.clientX, y: e.clientY, right: parseFloat(host.style.right), bottom: parseFloat(host.style.bottom) };
        const onMove = (m: PointerEvent) => {
          if (!dragged && Math.hypot(m.clientX - start.x, m.clientY - start.y) < 4) return;
          dragged = true;
          move(m.clientX - start.x, m.clientY - start.y, start);
        };
        const up = () => {
          el.removeEventListener('pointermove', onMove);
          el.removeEventListener('pointerup', up);
          if (dragged) end?.();
        };
        el.addEventListener('pointermove', onMove);
        el.addEventListener('pointerup', up);
      });
    };
    draggable(
      fab,
      (_dx, dy, start) => placeBar(start.bottom - toUiPixels(dy)),
      () => void chrome.storage.local.set({ [POS_KEY]: { bottom: barBottom } }),
    );
    const saveWinPos = () => {
      winPos = { right: Math.round(parseFloat(host.style.right)), bottom: Math.round(parseFloat(host.style.bottom)) };
      void chrome.storage.local.set({ [WIN_POS_KEY]: winPos });
    };
    draggable(
      handle,
      (dx, dy, start) => place(start.right - toUiPixels(dx), start.bottom - toUiPixels(dy)),
      () => {
        if (!host.classList.contains('max')) saveWinPos(); // fullscreen is not a spot to come back to
      },
    );
    // The same move and resize without a pointer: arrows move the window, Shift + arrows resize it. Saved when the key is released.
    const KEY_STEP = 16;
    handle.addEventListener('keydown', (e) => {
      if (e.target !== handle || host.classList.contains('max') || e.altKey || e.ctrlKey || e.metaKey) return;
      const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!dir) return;
      e.preventDefault();
      e.stopPropagation();
      const [dx, dy] = dir as [number, number];
      if (e.shiftKey) {
        // Anchored bottom-right: the left and top edges move, so left / up grow the window.
        const rect = win.getBoundingClientRect();
        setSize(toUiPixels(rect.width) - dx * KEY_STEP, toUiPixels(rect.height) - dy * KEY_STEP);
        place(parseFloat(host.style.right), parseFloat(host.style.bottom));
      } else {
        place(parseFloat(host.style.right) - dx * KEY_STEP, parseFloat(host.style.bottom) - dy * KEY_STEP);
      }
    });
    handle.addEventListener('keyup', (e) => {
      if (e.target !== handle || !e.key.startsWith('Arrow') || host.classList.contains('max')) return;
      const r = win.getBoundingClientRect();
      void chrome.storage.local.set({ [SIZE_KEY]: { w: Math.round(toUiPixels(r.width)), h: Math.round(toUiPixels(r.height)) } });
      saveWinPos();
    });
    fab.addEventListener('click', () => {
      if (dragged) return;
      if (host.classList.contains('shown')) setOpen(true);
      else setShown(true);
    });
    host.addEventListener('pointerenter', prepareFrame);

    // Resize from any edge or corner. The window is anchored bottom-right: left/top grow it up and to the left,
    // right/bottom grow it the other way by moving the anchor along.
    const setSize = (w: number, h: number) => {
      size.w = Math.max(320, w);
      size.h = Math.max(400, h);
      win.style.setProperty('--w', `${size.w}px`);
      win.style.setProperty('--h', `${size.h}px`);
    };
    void chrome.storage.local.get(SIZE_KEY).then((r) => {
      const size = r[SIZE_KEY] as { w: number; h: number } | undefined;
      if (size) setSize(size.w, size.h);
    });
    for (const edge of root.querySelectorAll<HTMLElement>('.edge')) {
      const dir = edge.dataset.edge!;
      edge.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        edge.setPointerCapture(e.pointerId);
        const start = { x: e.clientX, y: e.clientY, right: parseFloat(host.style.right), bottom: parseFloat(host.style.bottom) };
        const rect = win.getBoundingClientRect();
        const width = toUiPixels(rect.width);
        const height = toUiPixels(rect.height);
        if (frame) frame.style.pointerEvents = 'none'; // the iframe would otherwise swallow the drag
        const move = (m: PointerEvent) => {
          const dx = toUiPixels(m.clientX - start.x);
          const dy = toUiPixels(m.clientY - start.y);
          const w = Math.max(320, width + (dir.includes('l') ? -dx : dir.includes('r') ? dx : 0));
          const h = Math.max(400, height + (dir.includes('t') ? -dy : dir.includes('b') ? dy : 0));
          setSize(w, h);
          place(start.right - (dir.includes('r') ? w - width : 0), start.bottom - (dir.includes('b') ? h - height : 0));
        };
        const up = () => {
          edge.removeEventListener('pointermove', move);
          edge.removeEventListener('pointerup', up);
          if (frame) frame.style.pointerEvents = '';
          const r = win.getBoundingClientRect();
          void chrome.storage.local.set({ [SIZE_KEY]: { w: Math.round(toUiPixels(r.width)), h: Math.round(toUiPixels(r.height)) } });
          saveWinPos(); // resizing from the right or bottom edge moves the anchor corner
        };
        edge.addEventListener('pointermove', move);
        edge.addEventListener('pointerup', up);
      });
    }

    const setPinned = (value: boolean) => {
      pinned = value;
      pin.classList.toggle('on', value);
      label(pin, value ? 'Unpin' : 'Pin');
      pin.setAttribute('aria-pressed', String(value));
    };
    void chrome.storage.local.get(PIN_KEY).then((r) => setPinned(r[PIN_KEY] === true));
    pin.addEventListener('click', () => {
      setPinned(!pinned);
      void chrome.storage.local.set({ [PIN_KEY]: pinned, ...(pinned ? { [PINNED_OPEN_KEY]: isOpen() } : {}) });
    });
    // Fullscreen fills the viewport; the previous spot is restored when toggled back.
    let beforeMax = { right: 12, bottom: 12 };
    maxButton.addEventListener('click', () => {
      if (host.classList.toggle('max')) {
        beforeMax = { right: parseFloat(host.style.right), bottom: parseFloat(host.style.bottom) };
        place(12, 12);
      } else {
        place(beforeMax.right, beforeMax.bottom);
      }
      label(maxButton, host.classList.contains('max') ? 'Exit fullscreen' : 'Fullscreen');
    });
    // The page zoom only changes together with devicePixelRatio. Plain resizes just keep the UI inside the viewport,
    // without asking (and waking) the background for every event while the browser window is dragged.
    let ratio = devicePixelRatio;
    let zoomTimer: ReturnType<typeof setTimeout> | undefined;
    addEventListener('resize', () => {
      if (!host.isConnected) return;
      if (devicePixelRatio === ratio) return reposition();
      ratio = devicePixelRatio;
      clearTimeout(zoomTimer);
      zoomTimer = setTimeout(() => {
        const sequence = ++zoomSequence;
        void readTabZoom().then((zoom) => {
          if (sequence !== zoomSequence || !host.isConnected) return;
          if (zoom !== null) setPageZoom(zoom);
          reposition();
        });
      }, 150);
    }, { signal: ctx.signal });
    closeButton.addEventListener('click', () => setOpen(false, { restoreFocus: true }));
    // The settings menu lives in the chat iframe: focus it so the menu takes keys, and ask it to open.
    settingsButton.addEventListener('click', () => {
      if (!frame || !frameReady) return;
      frame.focus();
      frame.contentWindow?.postMessage({ type: OPEN_FLOATING_SETTINGS, frameId }, '*');
    });
    // The chat header's other buttons live in this title bar too; the chat iframe does the work (menus need its focus).
    root.querySelectorAll<HTMLElement>('[data-action]').forEach((button) =>
      button.addEventListener('click', () => {
        if (!frame || !frameReady) return;
        if (button.dataset.action === 'history') frame.focus();
        frame.contentWindow?.postMessage({ type: FLOATING_ACTION, frameId, action: button.dataset.action }, '*');
      }),
    );
    // Back on a page with the floating UI: the side panel opened from a page without it is no longer needed.
    const shown = () => {
      if (host.isConnected && document.visibilityState === 'visible' && chrome.runtime?.id) {
        void chrome.runtime.sendMessage({ type: FLOATING_SHOWN }).catch(() => {});
      }
    };
    addEventListener('focus', shown, { signal: ctx.signal });
    document.addEventListener('visibilitychange', () => {
      scheduleUnload();
      markSeen();
      void followPinned();
      shown();
      if (document.visibilityState === 'visible' && host.isConnected && host.classList.contains('shown') && !isOpen()) {
        prepareFrame();
      }
    }, { signal: ctx.signal });
    // Clicking the page outside the window collapses it back to the logo (unless pinned); the chat keeps running in the hidden iframe.
    document.addEventListener('pointerdown', (e) => {
      // Picking a page element happens outside the window by design; keep the window open until the pick ends.
      if (document.documentElement.hasAttribute('data-pangolin-picking')) return;
      const path = e.composedPath();
      if (path.includes(host) || (pinned && isOpen())) return;
      // Following a link is not dismissing the window: it stays open, and on the page the link leads to.
      if (path.some((node) => node instanceof HTMLAnchorElement && node.hasAttribute('href'))) return;
      setOpen(false);
    }, { capture: true, signal: ctx.signal });
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg?.type === TOGGLE_FLOATING) {
        const open = typeof msg.open === 'boolean' ? msg.open : !isOpen();
        setOpen(open, { restoreFocus: !open && msg.restoreFocus !== false });
      }
    });

    // Only a shown UI needs the page zoom, so other modes don't wake the background on every page load.
    const sync = async () => {
      // A dead script (extension reloaded) must not put its UI back: onInvalidated already took it out once.
      if (!chrome.runtime?.id || (await getUiMode()) !== 'floating' || !chrome.runtime?.id) {
        unwatchTopLayer();
        host.remove();
        return;
      }
      ratio = devicePixelRatio;
      reposition();
      document.documentElement.append(host);
      raiseHost();
      watchTopLayer();
      if (!isOpen() && host.classList.contains('shown') && document.visibilityState === 'visible') prepareFrame();
      const zoom = await readTabZoom();
      if (!host.isConnected) return;
      if (zoom !== null) setPageZoom(zoom);
      if (isOpen() && host.classList.contains('max')) place(12, 12);
      else reposition();
    };
    chrome.storage.onChanged.addListener((changes) => {
      if (UI_MODE_KEY in changes) void sync();
      if (HOST_STATUS_KEY in changes) setStatus(changes[HOST_STATUS_KEY]?.newValue);
      if (CHAT_ACTIVITY_KEY in changes) setActivity(changes[CHAT_ACTIVITY_KEY]?.newValue);
      if (UPDATE_KEY in changes) setUpdate(changes[UPDATE_KEY]?.newValue as UpdateInfo | undefined);
      // Only the flag is shared: pinning in one tab never opens or closes the window in another.
      if (PIN_KEY in changes) setPinned(changes[PIN_KEY]?.newValue === true);
      // Used the next time the window opens here (or a pinned one comes along), not to move one already in view.
      if (WIN_POS_KEY in changes) winPos = changes[WIN_POS_KEY]?.newValue as WinPos | undefined;
      const nextSize = changes[SIZE_KEY]?.newValue as { w: number; h: number } | undefined;
      if (nextSize) setSize(nextSize.w, nextSize.h);
      const next = changes[APPEARANCE_KEY]?.newValue as Appearance;
      if (next) {
        theme = next.theme ?? 'system';
        language = next.language ?? 'auto';
        applyTheme();
        applyLanguage();
      }
    });
    await sync();
    // A link (or reload) in a tab whose window was open: carry on with it open, as if the page had not changed.
    if (host.isConnected && !isOpen() && (await chrome.runtime.sendMessage({ type: FLOATING_TAB_OPEN }).catch(() => false)) === true) {
      setOpen(true, { animate: false, focus: false });
    }
    await followPinned();
    shown();
  },
});
