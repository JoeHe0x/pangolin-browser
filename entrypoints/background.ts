import { getUiMode, TOGGLE_FLOATING, UI_MODE_KEY } from '../lib/ui-mode';

export default defineBackground(() => {
  // Side panel mode: the panel is enabled and the toolbar icon opens it. Floating mode: the panel is disabled and we
  // handle the click ourselves, so the floating window and the side panel are never available at the same time.
  const applyMode = async () => {
    const sidepanel = (await getUiMode()) === 'sidepanel';
    await chrome.sidePanel.setOptions({ path: 'sidepanel.html', enabled: sidepanel });
    await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: sidepanel });
    if (sidepanel) return;
    // Disabling only takes it out of the picker; close a panel Chrome restored or one open before the switch.
    const windows = await chrome.windows.getAll();
    await Promise.allSettled(windows.map((w) => chrome.sidePanel.close?.({ windowId: w.id! })));
  };
  void applyMode();
  chrome.storage.onChanged.addListener((changes) => {
    if (UI_MODE_KEY in changes) void applyMode();
  });

  // Open pages keep the previous version's (now disconnected) content script after an install, update or reload; put the current one in.
  chrome.runtime.onInstalled.addListener(async () => {
    const tabs = await chrome.tabs.query({ url: ['http://*/*', 'https://*/*'] });
    await Promise.allSettled(tabs.map((t) => chrome.scripting.executeScript({ target: { tabId: t.id! }, files: ['content-scripts/floating.js'] })));
  });

  chrome.action.onClicked.addListener((tab) => {
    // Side panel mode opens the panel via openPanelOnActionClick. In floating mode only pages that accept content
    // scripts can show the window; chrome://, the Web Store and the PDF viewer have no Pangolin UI there.
    if (tab.id === undefined || !tab.url?.startsWith('http')) return;
    const tabId = tab.id;
    const toggle = () => chrome.tabs.sendMessage(tabId, { type: TOGGLE_FLOATING });
    // A page opened before the extension was (re)loaded has no content script yet: inject it, then retry.
    void toggle().catch(async () => {
      await chrome.scripting.executeScript({ target: { tabId }, files: ['content-scripts/floating.js'] });
      await toggle();
    }).catch((e) => console.warn('Pangolin floating window unavailable on this page', e));
  });
});
