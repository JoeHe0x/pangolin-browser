export type UiMode = 'sidepanel' | 'floating' | 'window';

export const UI_MODE_KEY = 'pangolin.uiMode';
/**
 * background → content script: toolbar icon clicked in floating mode (toggle), or floating mode just picked (`open: true`).
 * Floating chat iframe → background, `open: false`: Esc in the chat closes the window of the tab it is in.
 * `restoreFocus: true` asks the page to take keyboard focus back after closing.
 */
export const TOGGLE_FLOATING = 'pangolin.toggleFloating';
/** Floating content script → background → chat iframe: focus the message input after its window opens. */
export const FOCUS_FLOATING = 'pangolin.focusFloating';
/** Floating chat iframe → background → content script: the chat app has mounted and can receive FOCUS_FLOATING. */
export const FLOATING_READY = 'pangolin.floatingReady';
/** Floating content script → chat iframe (`{ frameId }`, by postMessage): its title bar's settings button was clicked; open the settings menu. */
export const OPEN_FLOATING_SETTINGS = 'pangolin.openFloatingSettings';
/** Floating content script → chat iframe (`{ frameId, action }`, by postMessage): a chat header button that lives in the window title bar was clicked. */
export const FLOATING_ACTION = 'pangolin.floatingAction';
export type FloatingAction = 'history' | 'new' | 'extensions';
/** Floating chat iframe → content script: native-host connection state for the window title. */
export const HOST_STATUS_KEY = 'pangolin.hostStatus';
/** Floating content script -> background: the page zoom factor that the floating UI should compensate for. */
export const GET_TAB_ZOOM = 'pangolin.getTabZoom';
/** Floating content script -> background: whether the chat leader (the one holding the host connection) is in this tab. */
export const IS_LEADER_TAB = 'pangolin.isLeaderTab';
/**
 * Floating content script -> background: `{ open }` records whether this tab's window is open; without `open` it
 * asks, so a window left open stays open when the tab goes on to another page.
 */
export const FLOATING_TAB_OPEN = 'pangolin.floatingTabOpen';
/**
 * `{ frameId }`. Floating content script -> background: the chat iframe it is about to load. Chat iframe ->
 * background: whether it is that iframe. The page is public to every site, so an iframe any other page embeds must
 * not run the chat (it could hide it and trick clicks onto a permission card).
 */
export const FLOATING_FRAME = 'pangolin.floatingFrame';
/** Floating content script -> background: a page showing the floating UI is in front (it can take over from the stand-in side panel). */
export const FLOATING_SHOWN = 'pangolin.floatingShown';
/** background -> stand-in side panel: whether a reply is running or waiting for the user, so the window must stay. */
export const CHAT_BUSY = 'pangolin.chatBusy';
/**
 * Leader chat page -> session storage: the turn in progress, so if its page goes away the next leader can offer to
 * continue it. Background moves this to `INTERRUPTED_TURN_KEY` when the leader disappears.
 */
export const IN_FLIGHT_TURN_KEY = 'pangolin.inFlightTurn';
export const INTERRUPTED_TURN_KEY = 'pangolin.interruptedTurn';
export type InFlightTurn = {
  /** The leader that wrote it, so a stale marker cannot be attributed to a newer leader. */
  clientId: string;
  /** Claude session the run reported, once it started. */
  sessionId?: string;
  /** The project folder the run used. */
  cwd?: string;
  /** The prompt, re-sent if the run stopped before Claude saved it. */
  text: string;
  startedAt: number;
};
export type InterruptedTurn = {
  sessionId?: string;
  cwd?: string;
  text?: string;
  startedAt?: number;
  interruptedAt: number;
};

export async function getUiMode(): Promise<UiMode> {
  const mode = (await chrome.storage.local.get(UI_MODE_KEY))[UI_MODE_KEY];
  return mode === 'floating' || mode === 'window' ? mode : 'sidepanel';
}

/**
 * The standalone chat window is a browser window of its own, so there `currentWindow` is the chat itself and holds no
 * page. Resolve the browser window the user was last in instead; in the side panel and the floating iframe
 * `currentWindow` is already the right one.
 */
export async function queryBrowserTabs(info: chrome.tabs.QueryInfo = {}): Promise<chrome.tabs.Tab[]> {
  if ((await chrome.windows.getCurrent()).type !== 'popup') return chrome.tabs.query({ ...info, currentWindow: true });
  const browser = await chrome.windows.getLastFocused({ windowTypes: ['normal'] }).catch(() => null);
  return browser?.id === undefined ? [] : chrome.tabs.query({ ...info, windowId: browser.id });
}

export function setUiMode(mode: UiMode) {
  return chrome.storage.local.set({ [UI_MODE_KEY]: mode });
}

/**
 * Floating chat iframe (the leader only) → content script: what the chat is doing, for the logo while the window is
 * closed. `done` is a finished reply nobody has looked at yet; a tab showing the open window clears it.
 */
export const CHAT_ACTIVITY_KEY = 'pangolin.chatActivity';
export type ChatActivity = 'busy' | 'waiting' | 'done';

/** Floating bar → chat iframe: `{ to: <frame id>, text, n }`. Extension storage can't be written by web pages, unlike postMessage. */
export const FLOATING_INBOX_KEY = 'pangolin.floatingInbox';
export type FloatingInbox = { to: string; text: string; n: number };
