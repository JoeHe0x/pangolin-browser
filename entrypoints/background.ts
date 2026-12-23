import { CHAT_ACTIVITY_KEY, CHAT_BUSY, FLOATING_FRAME, FLOATING_READY, FLOATING_SHOWN, FLOATING_TAB_OPEN, FOCUS_FLOATING, GET_TAB_ZOOM, getUiMode, IS_LEADER_TAB, TOGGLE_FLOATING, UI_MODE_KEY, type UiMode } from '../lib/ui-mode';

const CHAT_LEADER_KEY = 'pangolin.chatLeader';
const CHAT_WINDOW_KEY = 'pangolin.chatWindow';
type ChatLeader = { clientId: string; documentId: string; tabId?: number };

export default defineBackground(() => {
  let election = Promise.resolve<unknown>(undefined);

  const electChatLeader = (clientId: string, documentId: string, tabId?: number) => {
    const run = async () => {
      const saved = (await chrome.storage.local.get(CHAT_LEADER_KEY))[CHAT_LEADER_KEY] as ChatLeader | undefined;
      if (saved?.documentId === documentId) return { leader: true, leaderId: clientId };
      if (saved) {
        const alive = await chrome.runtime.getContexts({ documentIds: [saved.documentId] }).catch(() => []);
        if (alive.length) return { leader: false, leaderId: saved.clientId };
      }
      await chrome.storage.local.set({ [CHAT_LEADER_KEY]: { clientId, documentId, tabId } satisfies ChatLeader });
      return { leader: true, leaderId: clientId };
    };
    election = election.then(run, run);
    return election;
  };
  // The leader is gone: clear it and tell the followers, so one takes over right away.
  const dropChatLeader = async (isLeader: (leader: ChatLeader) => boolean) => {
    const saved = (await chrome.storage.local.get(CHAT_LEADER_KEY))[CHAT_LEADER_KEY] as ChatLeader | undefined;
    if (!saved || !isLeader(saved)) return;
    // A turn the leader was running ends with it; the next leader writes the chat's state again.
    await chrome.storage.local.remove([CHAT_LEADER_KEY, CHAT_ACTIVITY_KEY]);
    await chrome.runtime.sendMessage({ type: 'pangolin.leaderLeft', leaderId: saved.clientId }).catch(() => {});
  };
  // A tab Chrome discards to save memory, or one that closes without running pagehide, never says goodbye; without
  // this the followers would only notice at their next periodic election.
  chrome.tabs.onUpdated.addListener((tabId, info) => {
    if (info.discarded) void dropChatLeader((leader) => leader.tabId === tabId);
  });
  chrome.tabs.onRemoved.addListener((tabId) => void dropChatLeader((leader) => leader.tabId === tabId));

  // Tabs whose floating window is open, one session-storage key each (no read-modify-write races between tabs).
  const floatingOpenKey = (tabId: number) => `pangolin.floatingOpen.${tabId}`;
  chrome.tabs.onRemoved.addListener((tabId) => void chrome.storage.session.remove(floatingOpenKey(tabId)));

  // The one chat iframe each tab's floating script may load: its id, and once it has started, the Chrome frame it
  // runs in. Only that frame gets in; another iframe carrying the same id (the page read it somehow) does not.
  type FloatingFrame = { frameId: string; chromeFrameId?: number };
  const floatingFrameKey = (tabId: number) => `pangolin.floatingFrame.${tabId}`;
  chrome.tabs.onRemoved.addListener((tabId) => void chrome.storage.session.remove(floatingFrameKey(tabId)));
  let frameClaims = Promise.resolve();
  const claimFloatingFrame = (tabId: number, frameId: string, chromeFrameId: number) => {
    const run = async () => {
      const key = floatingFrameKey(tabId);
      const saved = (await chrome.storage.session.get(key))[key] as FloatingFrame | undefined;
      if (saved?.frameId !== frameId) return false;
      if (saved.chromeFrameId === undefined) await chrome.storage.session.set({ [key]: { ...saved, chromeFrameId } satisfies FloatingFrame });
      else if (saved.chromeFrameId !== chromeFrameId) return false;
      return true;
    };
    const claim = frameClaims.then(run, run);
    frameClaims = claim.then(() => {}, () => {});
    return claim;
  };

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg?.type === 'pangolin.elect') {
      const documentId = sender.documentId;
      if (!documentId) return;
      void electChatLeader(String(msg.clientId), documentId, sender.tab?.id).then(sendResponse);
      return true;
    }
    if (msg?.type === FLOATING_FRAME) {
      const tabId = sender.tab?.id;
      if (tabId === undefined || sender.frameId === undefined || typeof msg.frameId !== 'string') return;
      if (!sender.url?.startsWith(chrome.runtime.getURL('/'))) {
        // The page's floating script (top frame only) announcing its next chat iframe.
        if (sender.frameId !== 0) return;
        const frame: FloatingFrame = { frameId: msg.frameId };
        void chrome.storage.session.set({ [floatingFrameKey(tabId)]: frame }).then(() => sendResponse(true), () => sendResponse(false));
        return true;
      }
      void claimFloatingFrame(tabId, msg.frameId, sender.frameId).then(sendResponse, () => sendResponse(false));
      return true;
    }
    if (msg?.type === 'pangolin.leave') void dropChatLeader((leader) => leader.clientId === msg.clientId);
    if (msg?.type === FLOATING_TAB_OPEN) {
      const tabId = sender.tab?.id;
      if (tabId === undefined) return;
      const key = floatingOpenKey(tabId);
      if (typeof msg.open === 'boolean') {
        void (msg.open ? chrome.storage.session.set({ [key]: true }) : chrome.storage.session.remove(key));
        return;
      }
      void chrome.storage.session.get(key).then((r) => sendResponse(r[key] === true), () => sendResponse(false));
      return true;
    }
    // The floating chat iframe asking to close its own window (Esc): content scripts only hear from the tab side.
    if (msg?.type === TOGGLE_FLOATING && msg.open === false && sender.tab?.id !== undefined) {
      void chrome.tabs
        .sendMessage(sender.tab.id, { type: TOGGLE_FLOATING, open: false, restoreFocus: msg.restoreFocus === true }, { frameId: 0 })
        .catch(() => {});
    }
    // The page opened its floating window; hand the request to the one chat iframe with that id.
    if (msg?.type === FOCUS_FLOATING && typeof msg.frameId === 'string') {
      void chrome.runtime.sendMessage({ type: FOCUS_FLOATING, frameId: msg.frameId }).catch(() => {});
    }
    if (
      msg?.type === FLOATING_READY &&
      typeof msg.frameId === 'string' &&
      sender.tab?.id !== undefined &&
      sender.url?.startsWith(chrome.runtime.getURL('/'))
    ) {
      void chrome.tabs.sendMessage(sender.tab.id, { type: FLOATING_READY, frameId: msg.frameId }, { frameId: 0 }).catch(() => {});
    }
    if (msg?.type === FLOATING_SHOWN) void closeStandIn(sender.tab?.id);
    if (msg?.type === IS_LEADER_TAB) {
      void chrome.storage.local.get(CHAT_LEADER_KEY).then((r) => sendResponse((r[CHAT_LEADER_KEY] as ChatLeader | undefined)?.tabId === sender.tab?.id));
      return true;
    }
    if (msg?.type === GET_TAB_ZOOM) {
      const tabId = sender.tab?.id;
      if (tabId === undefined) {
        sendResponse(1);
        return;
      }
      void chrome.tabs.getZoom(tabId).then(sendResponse, () => sendResponse(1));
      return true;
    }
  });

  // The standalone chat window is the side panel page in a popup window of its own. Without the `tabs` permission
  // Chrome hides extension page URLs from windows/tabs, so find it through the extension's own page contexts.
  const chatUrl = () => `${chrome.runtime.getURL('/sidepanel.html')}#window`;
  const chatWindows = async () => {
    const url = chrome.runtime.getURL('/sidepanel.html');
    const contexts = await chrome.runtime.getContexts({ contextTypes: ['TAB'] });
    const ids = new Set(contexts.filter((c) => c.documentUrl?.startsWith(url) && c.windowId >= 0).map((c) => c.windowId));
    const windows = await Promise.all([...ids].map((id) => chrome.windows.get(id).catch(() => null)));
    return windows.filter((w) => w?.type === 'popup') as chrome.windows.Window[];
  };
  // Clicks while the first call is still creating the window (its page is not a context yet) share that call.
  let opening: Promise<void> | undefined;
  const openChatWindow = () => (opening ??= openChatWindowOnce().finally(() => (opening = undefined)));
  const openChatWindowOnce = async () => {
    const [existing] = await chatWindows();
    if (existing?.id !== undefined) {
      await chrome.windows.update(existing.id, { focused: true, state: existing.state === 'minimized' ? 'normal' : undefined });
      return;
    }
    // Not loaded as a chat page (still opening, or blanked by an extension reload): reuse the remembered window
    // instead of opening a second one.
    const savedId = (await chrome.storage.local.get(CHAT_WINDOW_KEY))[CHAT_WINDOW_KEY];
    const saved = typeof savedId === 'number' ? await chrome.windows.get(savedId, { populate: true }).catch(() => null) : null;
    const savedTab = saved?.type === 'popup' && saved.tabs?.length === 1 ? saved.tabs[0] : undefined;
    if (saved?.id !== undefined && savedTab?.id !== undefined) {
      await chrome.tabs.update(savedTab.id, { url: chatUrl() });
      await chrome.windows.update(saved.id, { focused: true, state: saved.state === 'minimized' ? 'normal' : undefined });
      return;
    }
    const created = await chrome.windows.create({ url: chatUrl(), type: 'popup', width: 440, height: 760 });
    if (created?.id !== undefined) await chrome.storage.local.set({ [CHAT_WINDOW_KEY]: created.id });
  };
  // Reloading or updating the extension makes Chrome turn the chat window's page into a New Tab; put the chat back.
  // The id is only trusted within one browser session (window ids restart), so it is dropped at startup.
  const restoreChatWindow = async () => {
    if ((await getUiMode()) !== 'window') return;
    const id = (await chrome.storage.local.get(CHAT_WINDOW_KEY))[CHAT_WINDOW_KEY];
    if (typeof id !== 'number') return;
    // Chrome may blank the page after onInstalled has fired, undoing a single navigation: keep checking until the
    // chat page is a live context in that window again.
    for (let attempt = 0; attempt < 6; attempt++) {
      if ((await chatWindows()).some((w) => w.id === id)) return;
      const win = await chrome.windows.get(id, { populate: true }).catch(() => null);
      const tab = win?.type === 'popup' && win.tabs?.length === 1 ? win.tabs[0] : undefined;
      if (tab?.id === undefined) return;
      await chrome.tabs.update(tab.id, { url: chatUrl() });
      await new Promise((done) => setTimeout(done, 700));
    }
  };
  chrome.runtime.onInstalled.addListener(() => void restoreChatWindow());
  // Likewise a chat state left behind when the browser quit mid-turn.
  chrome.runtime.onStartup.addListener(() => void chrome.storage.local.remove([CHAT_WINDOW_KEY, CHAT_ACTIVITY_KEY]));

  // Side panel mode: the panel is enabled and the toolbar icon opens it. Floating and standalone modes: the panel is
  // disabled and we handle the click ourselves, so only one of the three is ever available.
  // The floating script is registered only in floating mode, so other modes never load it into pages.
  const FLOATING_SCRIPT_ID = 'pangolin-floating';
  const syncFloatingScript = async (floating: boolean) => {
    const registered = (await chrome.scripting.getRegisteredContentScripts({ ids: [FLOATING_SCRIPT_ID] })).length > 0;
    if (floating && !registered) {
      await chrome.scripting.registerContentScripts([
        { id: FLOATING_SCRIPT_ID, matches: ['http://*/*', 'https://*/*'], js: ['content-scripts/floating.js'], runAt: 'document_idle', persistAcrossSessions: true },
      ]);
    } else if (!floating && registered) {
      await chrome.scripting.unregisterContentScripts({ ids: [FLOATING_SCRIPT_ID] });
    }
  };
  // Registration only reaches pages loaded afterwards; pages already open (also after an update or reload, which leave
  // them with the previous version's disconnected script) get the current one now. The script ignores a second copy.
  const injectFloating = async () => {
    const tabs = await chrome.tabs.query({ url: ['http://*/*', 'https://*/*'] });
    // Not into a page whose live script is running: a second copy makes WXT invalidate the first, which removes its UI.
    await Promise.allSettled(
      tabs.map(async (t) => {
        const target = { tabId: t.id! };
        const [live] = await chrome.scripting.executeScript({ target, func: () => (globalThis as { __pangolinFloating?: boolean }).__pangolinFloating === true });
        if (!live?.result) await chrome.scripting.executeScript({ target, files: ['content-scripts/floating.js'] });
      }),
    );
  };
  const applyMode = async () => {
    const mode = await getUiMode();
    await syncFloatingScript(mode === 'floating').catch(() => {});
    const sidepanel = mode === 'sidepanel';
    await chrome.sidePanel.setOptions({ path: 'sidepanel.html', enabled: sidepanel });
    await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: sidepanel });
    if (mode !== 'window') await Promise.allSettled((await chatWindows()).map((w) => chrome.windows.remove(w.id!)));
    if (sidepanel) return;
    // Disabling only takes it out of the picker; close a panel Chrome restored or one open before the switch.
    const windows = await chrome.windows.getAll();
    await Promise.allSettled(windows.map((w) => chrome.sidePanel.close?.({ windowId: w.id! })));
  };
  // Apply one mode change at a time: a startup or rapid switch must not let an older read unregister the script the
  // latest mode just registered.
  let modeApplication = Promise.resolve();
  const queueApplyMode = () => {
    const run = modeApplication.then(applyMode, applyMode);
    modeApplication = run.then(() => {}, () => {});
    return run;
  };
  void queueApplyMode();

  // In floating mode only http(s) pages can show the window; chrome://, the new tab page, the Web Store, Chrome
  // settings and file:// pages can't (the action click opens the side panel there instead). Without `open` the window toggles. Resolves to whether
  // the page took it.
  const showFloating = async (tab: chrome.tabs.Tab, open?: boolean) => {
    if (tab.id === undefined || !tab.url?.startsWith('http')) return false;
    const tabId = tab.id;
    const send = () => chrome.tabs.sendMessage(tabId, { type: TOGGLE_FLOATING, open });
    // A page opened before the extension was (re)loaded has no content script yet: inject it, then retry.
    try {
      await send().catch(async () => {
        await chrome.scripting.executeScript({ target: { tabId }, files: ['content-scripts/floating.js'] });
        await send();
      });
      return true;
    } catch {
      return false;
    }
  };

  // Picking a mode in settings opens it right away on the page in front. The side panel can only open from the
  // click's user gesture, so the settings page opens that one itself.
  const openPickedMode = async () => {
    const mode = await getUiMode();
    if (mode === 'window') return openChatWindow();
    if (mode !== 'floating') return;
    const browser = await chrome.windows.getLastFocused({ windowTypes: ['normal'] }).catch(() => null);
    const [tab] = browser?.id === undefined ? [] : await chrome.tabs.query({ active: true, windowId: browser.id });
    if (tab) void showFloating(tab, true);
  };
  chrome.storage.onChanged.addListener((changes) => {
    if (UI_MODE_KEY in changes) void getUiMode().then((m) => (modeCache = m));
    if (UI_MODE_KEY in changes) void queueApplyMode().then(async () => {
      if ((await getUiMode()) === 'floating') await injectFloating();
      await openPickedMode();
    });
  });

  chrome.runtime.onInstalled.addListener(async () => {
    if ((await getUiMode()) !== 'floating') return;
    // A registration kept from before the reload can point at files that were rewritten (or half written) meanwhile and
    // then never runs; it is only registered when missing, so replace it once the startup apply has finished.
    await modeApplication;
    await chrome.scripting.unregisterContentScripts({ ids: [FLOATING_SCRIPT_ID] }).catch(() => {});
    await syncFloatingScript(true).catch(() => {});
    await injectFloating();
  });

  // sidePanel.open() only works inside the click's user gesture, which does not survive slow awaits: for pages known
  // not to take the floating script, decide from the URL and the cached mode, and open before anything async.
  let modeCache: UiMode | undefined;
  void getUiMode().then((m) => (modeCache ??= m));
  const canShowFloating = (url?: string) =>
    !!url && /^https?:\/\//.test(url) && !/^https:\/\/(chromewebstore\.google\.com|chrome\.google\.com\/webstore)(\/|$)/.test(url);
  // A page that can't show the floating window still gets the chat: in a side panel for this tab only (the panel is
  // disabled globally in floating mode), which says why.
  const openStandIn = async (tabId: number) => {
    // Handled at once: a rejection left unhandled across the await below is logged as an uncaught error.
    const opened = chrome.sidePanel.open({ tabId }).then(() => true, () => false);
    await chrome.sidePanel.setOptions({ tabId, path: 'sidepanel.html', enabled: true });
    // Dispatched before the panel was enabled for this tab: ask again now that it is.
    if (!(await opened)) await chrome.sidePanel.open({ tabId }).catch((e) => console.warn('Pangolin: could not open the side panel', e));
  };
  chrome.action.onClicked.addListener(async (tab) => {
    // Side panel mode opens the panel via openPanelOnActionClick. The standalone window works on any page.
    const mode = modeCache ?? (await getUiMode());
    if (mode === 'window') return void openChatWindow();
    if (mode !== 'floating' || tab.id === undefined) return;
    if (!canShowFloating(tab.url)) return void (await openStandIn(tab.id));
    if (!(await showFloating(tab))) await openStandIn(tab.id);
  });
  // ... and only stands in until the user is back on a page that shows the floating window. Not while a reply runs
  // or waits for the user there: closing it would cut the reply off; it goes the next time instead.
  const closeStandIn = async (tabId: number | undefined) => {
    if (tabId === undefined || (await getUiMode()) !== 'floating') return;
    const contexts = await chrome.runtime.getContexts({ contextTypes: ['SIDE_PANEL'] }).catch(() => []);
    if (!contexts.some((c) => c.tabId === tabId)) return;
    if ((await chrome.runtime.sendMessage({ type: CHAT_BUSY }).catch(() => false)) === true) return;
    // Turning the tab's own enablement off closes its panel.
    await chrome.sidePanel.setOptions({ tabId, enabled: false }).catch(() => {});
  };
});
