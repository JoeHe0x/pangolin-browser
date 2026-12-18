export type UiMode = 'sidepanel' | 'floating';

export const UI_MODE_KEY = 'pangolin.uiMode';
/** background → content script: toolbar icon clicked in floating mode. */
export const TOGGLE_FLOATING = 'pangolin.toggleFloating';
/** Floating chat iframe → content script: native-host connection state for the window title. */
export const HOST_STATUS_KEY = 'pangolin.hostStatus';
/** Floating content script -> background: the page zoom factor that the floating UI should compensate for. */
export const GET_TAB_ZOOM = 'pangolin.getTabZoom';

export async function getUiMode(): Promise<UiMode> {
  return (await chrome.storage.local.get(UI_MODE_KEY))[UI_MODE_KEY] === 'floating' ? 'floating' : 'sidepanel';
}

export function setUiMode(mode: UiMode) {
  return chrome.storage.local.set({ [UI_MODE_KEY]: mode });
}

/** Floating bar → chat iframe: `{ to: <frame id>, text, n }`. Extension storage can't be written by web pages, unlike postMessage. */
export const FLOATING_INBOX_KEY = 'pangolin.floatingInbox';
export type FloatingInbox = { to: string; text: string; n: number };
