import { t } from './i18n.svelte';
import { isReadableUrl, runBrowserTool } from './page-tools';

export type Attachment =
  | { id: string; kind: 'image'; name: string; mimeType: string; data: string; preview: string }
  /** `large`: too long to inline, so the host stores it and the agent reads it by path. */
  | { id: string; kind: 'file'; name: string; text: string; size: number; large?: boolean }
  /** A snapshot of an open tab's readable text, taken when it was mentioned. */
  | { id: string; kind: 'tab'; name: string; url: string; text: string; icon?: string; /** Set when the tab is showing a browser error page; its content was not read. */ error?: boolean };

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
export const MAX_ATTACHMENTS = 6;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_FILE_CHARS = 100_000; // longer files are not inlined into the prompt (context window)
const MAX_LARGE_BYTES = 50 * 1024 * 1024; // the whole file travels to the host in one message

function toBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** Images go to the model as images; anything else is read as text. Throws a message fit to show the user. */
export async function attachFile(file: File): Promise<Attachment> {
  const id = crypto.randomUUID();
  if (IMAGE_TYPES.includes(file.type)) {
    if (file.size > MAX_IMAGE_BYTES) throw new Error(t('{name} is larger than 5 MB.', { name: file.name }));
    const data = await toBase64(file);
    return { id, kind: 'image', name: file.name || 'image', mimeType: file.type, data, preview: `data:${file.type};base64,${data}` };
  }
  const text = await file.text();
  if (text.includes('\0')) throw new Error(t('{name} is not a text file.', { name: file.name }));
  const large = text.length > MAX_FILE_CHARS;
  if (large && file.size > MAX_LARGE_BYTES) throw new Error(t('{name} is larger than 50 MB.', { name: file.name }));
  return { id, kind: 'file', name: file.name, text, size: file.size, large };
}

export async function attachTab(tab: { id: number; title: string; url: string; favIconUrl?: string }): Promise<Attachment> {
  if (!isReadableUrl(tab.url)) throw new Error(t('That tab cannot be read: only regular http(s) pages are supported.'));
  let text: string;
  let error = false;
  try {
    const content = await runBrowserTool('get_page', tab.id);
    text = content.map((c) => (c.type === 'text' ? c.text : '')).join('\n');
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (!/error page/i.test(message)) throw err;
    // A Chrome error page cannot be scripted; still attach the tab, just without page content.
    error = true;
    text = t('This tab is showing a browser error page. Its content was not read.');
  }
  return { id: crypto.randomUUID(), kind: 'tab', name: tab.title || tab.url, url: tab.url, text, icon: tab.favIconUrl, error };
}

const safeAttribute = (value: string) => value.replaceAll('"', "'");

/** The active tab is shared through the browser tools rather than snapshotted like an `@` attachment. */
export function sharedTabBlock(tab: { name: string; url: string }): string {
  const title = safeAttribute(tab.name);
  const url = safeAttribute(tab.url);
  return `<shared_tab title="${title}" url="${url}">\nThe user is sharing this browser tab. Use the get_page tool to read it before answering questions about the page.\n</shared_tab>`;
}

/** Text blocks sent ahead of the prompt for the non-image attachments. */
export function contextBlocks(attachments: Attachment[]): string[] {
  return attachments.flatMap((a) => {
    if (a.kind === 'file' && !a.large) return [`<attached_file name="${safeAttribute(a.name)}">\n${a.text}\n</attached_file>`];
    if (a.kind === 'tab') return [`<attached_tab title="${safeAttribute(a.name)}" url="${safeAttribute(a.url)}">\n${a.text}\n</attached_tab>`];
    return [];
  });
}

/** Files the host stores on disk (see `large`); it adds their paths to the prompt. */
export function largeFiles(attachments: Attachment[]) {
  return attachments.flatMap((a) => (a.kind === 'file' && a.large ? [{ name: a.name, text: a.text }] : []));
}

export function imageBlocks(attachments: Attachment[]) {
  return attachments.flatMap((a) => (a.kind === 'image' ? [{ mimeType: a.mimeType, data: a.data }] : []));
}
