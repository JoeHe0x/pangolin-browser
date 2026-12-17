const KEY = 'pangolin.siteQuestions';
const PER_SITE = 8;
const MAX_SITES = 50;

type Memory = Record<string, string[]>;

export function siteOf(url: string | undefined): string | null {
  try {
    const { protocol, hostname } = new URL(url ?? '');
    return /^https?:$/.test(protocol) && hostname ? hostname : null;
  } catch {
    return null;
  }
}

async function load(): Promise<Memory> {
  return ((await chrome.storage.local.get(KEY))[KEY] as Memory | undefined) ?? {};
}

/** What the user asked before on this site, newest first. Stays in chrome.storage.local. */
export async function recallQuestions(site: string): Promise<string[]> {
  return (await load())[site] ?? [];
}

/** Remember a question for a site. Slash commands are not questions about the page. */
export async function rememberQuestion(site: string, text: string): Promise<void> {
  const question = text.trim().replace(/\s+/g, ' ').slice(0, 120);
  if (!question || question.startsWith('/')) return;
  const memory = await load();
  const list = [question, ...(memory[site] ?? []).filter((q) => q !== question)].slice(0, PER_SITE);
  delete memory[site]; // re-insert so the most recently used sites stay last
  memory[site] = list;
  for (const old of Object.keys(memory).slice(0, Math.max(0, Object.keys(memory).length - MAX_SITES))) delete memory[old];
  await chrome.storage.local.set({ [KEY]: memory });
}
