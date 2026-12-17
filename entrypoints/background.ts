import { getUiMode, TOGGLE_FLOATING, UI_MODE_KEY } from '../lib/ui-mode';

export default defineBackground(() => {
  // Side panel mode: the toolbar icon opens the panel. Floating mode: we handle the click ourselves.
  const applyMode = async () =>
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: (await getUiMode()) === 'sidepanel' });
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
    if (tab.id === undefined) return;
    // sidePanel.open() needs the user gesture, which an earlier await would consume: decide by URL, synchronously.
    // Pages that can't host the floating window (chrome://, Web Store, PDF viewer…) fall back to the side panel.
    if (!tab.url?.startsWith('http')) return void chrome.sidePanel.open({ tabId: tab.id });
    const tabId = tab.id;
    const toggle = () => chrome.tabs.sendMessage(tabId, { type: TOGGLE_FLOATING });
    // A page opened before the extension was (re)loaded has no content script yet: inject it, then retry.
    void toggle().catch(async () => {
      await chrome.scripting.executeScript({ target: { tabId }, files: ['content-scripts/floating.js'] });
      await toggle();
    }).catch((e) => console.warn('Pangolin floating window unavailable on this page', e));
  });
});
