export type DiffLine = { kind: 'add' | 'del'; text: string };

const MAX_LINES = 120;

function lines(text: unknown): string[] {
  return typeof text === 'string' && text ? text.split('\n') : [];
}

/** An Edit/MultiEdit/Write call as removed and added lines, or null when the input is not one (or was clipped mid-JSON). */
export function diffFromInput(name: string, input: string | undefined): DiffLine[] | null {
  if (!input || !['Edit', 'MultiEdit', 'Write'].includes(name)) return null;
  let value: unknown;
  try {
    value = JSON.parse(input);
  } catch {
    return null;
  }
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  const edits = name === 'MultiEdit' && Array.isArray(record.edits) ? (record.edits as Record<string, unknown>[]) : [record];
  const out: DiffLine[] = [];
  for (const edit of edits) {
    const removed = name === 'Write' ? [] : lines(edit.old_string);
    const added = lines(name === 'Write' ? edit.content : edit.new_string);
    for (const text of removed) out.push({ kind: 'del', text });
    for (const text of added) out.push({ kind: 'add', text });
  }
  return out.length ? out.slice(0, MAX_LINES) : null;
}
