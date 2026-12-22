/**
 * Tabs the agent opened with open_tab, and the setting that decides when they are closed.
 * Cleanup runs when a new turn starts (no timers): "next" closes every tab left from earlier turns,
 * "5" / "30" close those the agent has not used for that many minutes.
 * Only tabs recorded here are ever closed, so a tab the user dragged into the "Pangolin" group stays.
 */
export type TabCleanup = 'off' | 'next' | '5' | '30';

export const TAB_CLEANUP_KEY = 'pangolin.tabCleanup';
const USED_KEY = 'pangolin.agentTabUsed';

export async function getTabCleanup(): Promise<TabCleanup> {
  const saved = (await chrome.storage.local.get(TAB_CLEANUP_KEY))[TAB_CLEANUP_KEY];
  return saved === 'next' || saved === '5' || saved === '30' ? saved : 'off';
}

export function setTabCleanup(value: TabCleanup) {
  return chrome.storage.local.set({ [TAB_CLEANUP_KEY]: value });
}

async function readUsed(): Promise<Record<number, number>> {
  return ((await chrome.storage.session.get(USED_KEY))[USED_KEY] as Record<number, number> | undefined) ?? {};
}

/** Record that the agent opened this tab (`opened`) or just used it; tabs it did not open are left untracked. */
export async function touchAgentTab(tabId: number, opened = false) {
  const used = await readUsed();
  if (!opened && !(tabId in used)) return;
  used[tabId] = Date.now();
  await chrome.storage.session.set({ [USED_KEY]: used });
}

/** Close the agent's tabs that the setting says are done with, and forget the ones already gone. */
export async function closeStaleAgentTabs() {
  const used = await readUsed();
  const ids = Object.keys(used).map(Number);
  if (!ids.length) return;
  const mode = await getTabCleanup();
  const open = new Set((await chrome.tabs.query({})).map((tab) => tab.id));
  const maxAge = mode === 'off' ? Infinity : mode === 'next' ? 0 : Number(mode) * 60_000;
  const now = Date.now();
  const stale = ids.filter((id) => open.has(id) && now - (used[id] ?? 0) >= maxAge);
  if (stale.length) await chrome.tabs.remove(stale).catch(() => {});
  const closed = new Set(stale);
  for (const id of ids) if (closed.has(id) || !open.has(id)) delete used[id];
  await chrome.storage.session.set({ [USED_KEY]: used });
}
