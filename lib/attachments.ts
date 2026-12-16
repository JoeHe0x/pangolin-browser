import { t } from './i18n.svelte';
import { isReadableUrl, runBrowserTool } from './page-tools';

export type Attachment =
  | { id: string; kind: 'image'; name: string; mimeType: string; data: string; preview: string }
  | { id: string; kind: 'file'; name: string; text: string }
  /** A snapshot of an open tab's readable text, taken when it was mentioned. */
  | { id: string; kind: 'tab'; name: string; url: string; text: string; icon?: string };

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
export const MAX_ATTACHMENTS = 6;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_FILE_CHARS = 100_000;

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
  if (text.length > MAX_FILE_CHARS) throw new Error(t('{name} is longer than {max}k characters.', { name: file.name, max: MAX_FILE_CHARS / 1000 }));
  return { id, kind: 'file', name: file.name, text };
}

export async function attachTab(tab: { id: number; title: string; url: string; favIconUrl?: string }): Promise<Attachment> {
  if (!isReadableUrl(tab.url)) throw new Error(t('That tab cannot be read: only regular http(s) pages are supported.'));
  const content = await runBrowserTool('get_page', tab.id).catch((err: unknown) => {
    const message = err instanceof Error ? err.message : String(err);
    if (/error page/i.test(message)) throw new Error(t('That tab is showing an error page. Reload it, then try again.'));
    throw err;
  });
  const text = content.map((c) => (c.type === 'text' ? c.text : '')).join('\n');
  return { id: crypto.randomUUID(), kind: 'tab', name: tab.title || tab.url, url: tab.url, text, icon: tab.favIconUrl };
}

/** Text blocks sent ahead of the prompt for the non-image attachments. */
export function contextBlocks(attachments: Attachment[]): string[] {
  const safe = (value: string) => value.replaceAll('"', "'"); // names and titles come from files and web pages
  return attachments.flatMap((a) => {
    if (a.kind === 'file') return [`<attached_file name="${safe(a.name)}">\n${a.text}\n</attached_file>`];
    if (a.kind === 'tab') return [`<attached_tab title="${safe(a.name)}" url="${safe(a.url)}">\n${a.text}\n</attached_tab>`];
    return [];
  });
}

export function imageBlocks(attachments: Attachment[]) {
  return attachments.flatMap((a) => (a.kind === 'image' ? [{ mimeType: a.mimeType, data: a.data }] : []));
}
