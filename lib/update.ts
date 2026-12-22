/** Releases are the only way Pangolin is distributed (see README), so "a new version" means a newer GitHub release. */
const LATEST_API = 'https://api.github.com/repos/JoeHe0x/pangolin-browser/releases/latest';
export const RELEASE_URL = 'https://github.com/JoeHe0x/pangolin-browser/releases/latest';

/** Shared through storage: the chat checks, the floating content script only reads. */
export const UPDATE_KEY = 'pangolin.update';
export type UpdateInfo = { latest: string; checkedAt: number };

const CHECK_EVERY = 12 * 60 * 60_000;

const parts = (v: string) => v.replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);

export function isNewer(latest: string, current: string): boolean {
  const a = parts(latest);
  const b = parts(current);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d) return d > 0;
  }
  return false;
}

/** The newer version number, if the last check found one. */
export function pendingUpdate(info: UpdateInfo | undefined): string | undefined {
  return info && isNewer(info.latest, chrome.runtime.getManifest().version) ? info.latest.replace(/^v/, '') : undefined;
}

let inFlight = false;

/** Asks GitHub at most every 12 hours across all pages; failures are silent and retried on the next call. */
export async function checkForUpdate(): Promise<void> {
  if (inFlight) return;
  inFlight = true;
  try {
    const saved = (await chrome.storage.local.get(UPDATE_KEY))[UPDATE_KEY] as UpdateInfo | undefined;
    if (saved && Date.now() - saved.checkedAt < CHECK_EVERY) return;
    const res = await fetch(LATEST_API, { headers: { Accept: 'application/vnd.github+json' } });
    if (!res.ok) return;
    const tag = ((await res.json()) as { tag_name?: unknown }).tag_name;
    if (typeof tag !== 'string') return;
    await chrome.storage.local.set({ [UPDATE_KEY]: { latest: tag, checkedAt: Date.now() } satisfies UpdateInfo });
  } catch {
    // offline or rate limited: the next page load tries again
  } finally {
    inFlight = false;
  }
}
